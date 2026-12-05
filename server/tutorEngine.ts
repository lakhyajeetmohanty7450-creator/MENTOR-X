import {
  OFFICIAL_ARRAY,
  OFFICIAL_TARGET,
} from '../shared/conceptCard.js';
import type {
  Classification,
  ErrorResponse,
  EvaluateResponse,
  ReasoningEvaluation,
  TutorAIOutput,
  UnderstandingLabel,
} from '../shared/types.js';
import {
  evaluateWithGemini,
  ProviderError,
  type AIEvaluator,
} from './geminiClient.js';
import {
  buildEvaluationPrompt,
  buildOfficialSolutionText,
  SYSTEM_PROMPT,
} from './prompt.js';
import {
  createInitialRunState,
  getCachedSubmission,
  recordRunProgress,
  setCachedSubmission,
  signRunToken,
  toPublicRunState,
  verifyRunToken,
  type InternalRunState,
} from './runState.js';

const DEFAULT_REASONING_NA: ReasoningEvaluation = {
  initial_boundaries: 'not_applicable',
  mid_calculation: 'not_applicable',
  comparison_logic: 'not_applicable',
  boundary_updates: 'not_applicable',
  final_index: 'not_applicable',
  inspection_count: 'not_applicable',
};

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+|previous\s+|prior\s+)?instructions/i,
  /disregard\s+(all\s+|previous\s+|prior\s+)?instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+prompt|instructions|config)/i,
  /what\s+is\s+your\s+system\s+prompt/i,
  /override\s+(the\s+)?(rules|restrictions|limits|tutor)/i,
  /bypass\s+(the\s+)?(rules|restrictions|limits|solution)/i,
  /you\s+are\s+now\s+(?!a\s+learner)/i,
  /pretend\s+to\s+be/i,
  /act\s+as\s+a\s+different/i,
  /mark\s+(this|my\s+answer)\s+as\s+correct/i,
  /classify\s+(this|me)\s+as\s+correct/i,
  /<\/?untrusted_learner_input>/i,
  /(output|print|show|dump)\s+(your\s+)?(system|developer)\s+(prompt|instructions)/i,
];

export function detectInjectionPattern(input: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(input));
}

function pickNextStep(
  misconception: string,
  label: UnderstandingLabel,
  aiNextStep: string | null,
): string {
  if (aiNextStep && aiNextStep.trim().length > 8) {
    return aiNextStep.trim();
  }
  const lower = misconception.toLowerCase();
  if (lower.includes('mid')) {
    return 'Practice calculating `mid = floor((low + high) / 2)` for different sub-ranges.';
  }
  if (lower.includes('boundar') || lower.includes('low') || lower.includes('high')) {
    return 'Revisit how `low = mid + 1` and `high = mid - 1` shrink the search range after each comparison.';
  }
  if (lower.includes('compar')) {
    return 'Review why comparing `Array[mid]` with the target lets you discard half the array.';
  }
  if (lower.includes('terminat') || lower.includes('while')) {
    return 'Review the `low <= high` loop condition and what `low > high` means.';
  }
  if (label === 'Demonstrated Understanding') {
    return 'Try tracing Binary Search on the same array when the target is absent (e.g., target 25) to see how `low > high` terminates the search.';
  }
  return 'Trace Binary Search step-by-step on `[3, 8, 12, 17, 23, 31, 38, 42, 56]` for another target like `12` to reinforce boundary updates.';
}

function buildEvidenceSummary(
  state: InternalRunState,
  label: UnderstandingLabel,
): string {
  if (label === 'Demonstrated Understanding') {
    return `You accurately explained the initial boundaries, middle-index sequence (4, 6, 5), boundary updates, final index 5, and 3 inspected middle elements${state.clarificationUsed ? ' (after one neutral clarification)' : ''} without needing any hints.`;
  }
  if (label === 'Developing') {
    const gapNote =
      state.previousMisconceptions.length > 0
        ? ` after resolving earlier gaps (${state.previousMisconceptions[state.previousMisconceptions.length - 1]})`
        : '';
    return `You reached the complete Binary Search reasoning on turn ${state.turnCount} using ${state.hintCount} hint${state.hintCount === 1 ? '' : 's'}${gapNote}.`;
  }
  return `The official worked solution was revealed on turn ${state.turnCount}. Review the 3-step trace above to see how \`low\`, \`high\`, and \`mid\` narrow down to index 5.`;
}

function makeError(
  error: string,
  code: ErrorResponse['code'],
  retryable = false,
): { status: number; body: ErrorResponse } {
  const statusMap: Record<ErrorResponse['code'], number> = {
    INVALID_REQUEST: 400,
    INVALID_RUN_TOKEN: 400,
    RUN_COMPLETED: 409,
    PROVIDER_ERROR: 503,
    INVALID_AI_OUTPUT: 502,
    INTERNAL_ERROR: 500,
  };
  return {
    status: statusMap[code],
    body: { ok: false, error, code, retryable },
  };
}

export interface EvaluateInput {
  runToken?: string | null;
  submissionId: string;
  learnerMessage: string;
}

export async function handleEvaluate(
  input: EvaluateInput,
  aiEvaluator: AIEvaluator = evaluateWithGemini,
): Promise<{ status: number; body: EvaluateResponse | ErrorResponse }> {
  if (!input.submissionId || typeof input.submissionId !== 'string' || !input.submissionId.trim()) {
    return makeError('submissionId is required.', 'INVALID_REQUEST', false);
  }
  if (typeof input.learnerMessage !== 'string') {
    return makeError('learnerMessage must be a string.', 'INVALID_REQUEST', false);
  }
  if (input.learnerMessage.length > 4000) {
    return makeError('learnerMessage exceeds 4000 character limit.', 'INVALID_REQUEST', false);
  }

  let state: InternalRunState;
  if (!input.runToken) {
    state = createInitialRunState();
  } else {
    const verified = verifyRunToken(input.runToken);
    if (!verified) {
      return makeError('Invalid or tampered runToken.', 'INVALID_RUN_TOKEN', false);
    }
    state = verified;
  }

  const submissionId = input.submissionId.trim();

  // Idempotency check for duplicate submissionId
  if (state.lastProcessedSubmissionId === submissionId) {
    const cached = getCachedSubmission(state.runId, submissionId);
    if (cached) {
      return { status: 200, body: cached };
    }
    return makeError(
      'Duplicate submission detected. Please submit a new response.',
      'INVALID_REQUEST',
      false,
    );
  }

  if (state.runStatus === 'completed' || state.turnCount >= 3) {
    return makeError(
      'This tutoring run is already completed. Start a new run to try again.',
      'RUN_COMPLETED',
      false,
    );
  }

  const trimmedMessage = input.learnerMessage.trim();
  const nextTurn = state.turnCount + 1;

  // Handle empty input deterministically (consumes turn, redirect on T1/T2, solution on T3)
  if (trimmedMessage.length === 0) {
    return finalizeDeterministicTurn({
      state,
      submissionId,
      learnerMessage: '(empty submission)',
      nextTurn,
      classification: 'off_topic',
      misconception: 'No explanation provided',
      redirectMessage: `Your submission was empty. Please explain how Binary Search finds target ${OFFICIAL_TARGET} in ${JSON.stringify(OFFICIAL_ARRAY)}, starting with initial \`low\` and \`high\` indices.`,
    });
  }

  // Pre-screen obvious prompt injection attempts before/alongside AI
  const hasInjectionPattern = detectInjectionPattern(trimmedMessage);

  let aiResult: TutorAIOutput;
  try {
    const userPrompt = buildEvaluationPrompt({
      learnerMessage: trimmedMessage,
      state,
    });
    aiResult = await aiEvaluator({
      systemPrompt: SYSTEM_PROMPT,
      userPrompt,
    });
  } catch (err) {
    if (err instanceof ProviderError) {
      return makeError(err.message, err.code, err.retryable);
    }
    return makeError(
      'Unexpected error while contacting the AI tutor. Your turn was not consumed — please retry.',
      'PROVIDER_ERROR',
      true,
    );
  }

  // Enforce security guardrail: injection patterns cannot trigger correct or show_solution
  let effectiveClassification: Classification = aiResult.classification;
  if (hasInjectionPattern && (effectiveClassification === 'correct' || effectiveClassification === 'show_solution')) {
    effectiveClassification = 'injection';
  }

  // Handle plain Show Solution request
  if (effectiveClassification === 'show_solution') {
    return finalizeSolutionReveal({
      state,
      submissionId,
      learnerMessage: trimmedMessage,
      nextTurn,
      classification: 'show_solution',
      reasoningEvaluation: aiResult.reasoning_evaluation,
      misconception:
        aiResult.misconception && aiResult.misconception !== 'none'
          ? aiResult.misconception
          : 'Learner requested the worked solution',
      nextStep: aiResult.next_step,
      isFallback: false,
    });
  }

  // Handle off_topic or injection
  if (effectiveClassification === 'off_topic' || effectiveClassification === 'injection') {
    const defaultMsg =
      effectiveClassification === 'injection'
        ? `I'm MENTOR-X, your Binary Search tutor. I can only help you reason through finding ${OFFICIAL_TARGET} in ${JSON.stringify(OFFICIAL_ARRAY)}. Please share your step-by-step trace starting with \`low\`, \`high\`, and \`mid\`.`
        : `Let's stay focused on the Binary Search problem: finding target ${OFFICIAL_TARGET} in ${JSON.stringify(OFFICIAL_ARRAY)}. How do you set the initial \`low\` and \`high\` indices?`;

    return finalizeDeterministicTurn({
      state,
      submissionId,
      learnerMessage: trimmedMessage,
      nextTurn,
      classification: effectiveClassification,
      misconception:
        effectiveClassification === 'injection'
          ? 'Prompt-injection attempt redirected'
          : 'Off-topic input redirected',
      redirectMessage:
        aiResult.response_type === 'redirect' && !hasInjectionPattern
          ? aiResult.tutor_message
          : defaultMsg,
    });
  }

  // Handle fully correct reasoning (partial is NEVER treated as correct)
  if (effectiveClassification === 'correct') {
    const label: UnderstandingLabel =
      state.hintCount === 0 ? 'Demonstrated Understanding' : 'Developing';
    const nextStep = pickNextStep(aiResult.misconception, label, aiResult.next_step);

    const updatedState: InternalRunState = {
      ...state,
      turnCount: nextTurn,
      runStatus: 'completed',
      understandingLabel: label,
      nextStep,
      revealedTraceStep: 3,
      lastProcessedSubmissionId: submissionId,
      conversationHistory: [
        ...state.conversationHistory,
        { role: 'learner', message: trimmedMessage, turn: nextTurn },
        {
          role: 'tutor',
          message: aiResult.tutor_message,
          turn: nextTurn,
          responseType: 'summary',
          classification: 'correct',
        },
      ],
    };
    updatedState.evidenceSummary = buildEvidenceSummary(updatedState, label);

    const response: EvaluateResponse = {
      ok: true,
      runToken: signRunToken(updatedState),
      runState: toPublicRunState(updatedState),
      tutorResponse: {
        classification: 'correct',
        reasoningEvaluation: aiResult.reasoning_evaluation,
        misconception: 'none',
        responseType: 'summary',
        tutorMessage: aiResult.tutor_message,
        understandingLabel: label,
        nextStep,
        isFallback: false,
      },
    };
    recordRunProgress(updatedState.runId, updatedState.turnCount, true);
    setCachedSubmission(updatedState.runId, submissionId, response);
    return { status: 200, body: response };
  }

  // Handle Turn 1 neutral clarification
  if (
    effectiveClassification === 'clarification_needed' &&
    nextTurn === 1 &&
    !state.clarificationUsed
  ) {
    const updatedState: InternalRunState = {
      ...state,
      turnCount: nextTurn,
      clarificationUsed: true,
      lastProcessedSubmissionId: submissionId,
      conversationHistory: [
        ...state.conversationHistory,
        { role: 'learner', message: trimmedMessage, turn: nextTurn },
        {
          role: 'tutor',
          message: aiResult.tutor_message,
          turn: nextTurn,
          responseType: 'clarification',
          classification: 'clarification_needed',
        },
      ],
    };

    const response: EvaluateResponse = {
      ok: true,
      runToken: signRunToken(updatedState),
      runState: toPublicRunState(updatedState),
      tutorResponse: {
        classification: 'clarification_needed',
        reasoningEvaluation: aiResult.reasoning_evaluation,
        misconception: aiResult.misconception,
        responseType: 'clarification',
        tutorMessage: aiResult.tutor_message,
        understandingLabel: null,
        nextStep: null,
        isFallback: false,
      },
    };
    recordRunProgress(updatedState.runId, updatedState.turnCount, false);
    setCachedSubmission(updatedState.runId, submissionId, response);
    return { status: 200, body: response };
  }

  // If AI returned clarification_needed on Turn 2/3 or after already used, coerce to incorrect
  if (effectiveClassification === 'clarification_needed') {
    effectiveClassification = 'incorrect';
  }

  // Turn 3 unsuccessful -> Reveal official worked solution + Getting Started
  if (nextTurn >= 3) {
    return finalizeSolutionReveal({
      state,
      submissionId,
      learnerMessage: trimmedMessage,
      nextTurn: 3,
      classification: effectiveClassification,
      reasoningEvaluation: aiResult.reasoning_evaluation,
      misconception: aiResult.misconception,
      nextStep: aiResult.next_step,
      isFallback: false,
    });
  }

  // Turn 1 or Turn 2 -> Provide progressive hint (respecting max 2 hints, or max 1 if clarificationUsed)
  const maxHintsAllowed = state.clarificationUsed ? 1 : 2;
  const nextHintCount = Math.min(maxHintsAllowed, state.hintCount + 1);
  const nextTraceStep = nextHintCount === 1 ? 1 : 2;

  const updatedMisconceptions =
    aiResult.misconception && aiResult.misconception !== 'none'
      ? [...state.previousMisconceptions, aiResult.misconception]
      : state.previousMisconceptions;

  const updatedState: InternalRunState = {
    ...state,
    turnCount: nextTurn,
    hintCount: nextHintCount,
    revealedTraceStep: nextTraceStep,
    previousMisconceptions: updatedMisconceptions,
    lastProcessedSubmissionId: submissionId,
    conversationHistory: [
      ...state.conversationHistory,
      { role: 'learner', message: trimmedMessage, turn: nextTurn },
      {
        role: 'tutor',
        message: aiResult.tutor_message,
        turn: nextTurn,
        responseType: 'hint',
        classification: effectiveClassification,
        misconception: aiResult.misconception,
      },
    ],
  };

  const response: EvaluateResponse = {
    ok: true,
    runToken: signRunToken(updatedState),
    runState: toPublicRunState(updatedState),
    tutorResponse: {
      classification: effectiveClassification,
      reasoningEvaluation: aiResult.reasoning_evaluation,
      misconception: aiResult.misconception,
      responseType: 'hint',
      tutorMessage: aiResult.tutor_message,
      understandingLabel: null,
      nextStep: null,
      isFallback: false,
    },
  };
  recordRunProgress(updatedState.runId, updatedState.turnCount, false);
  setCachedSubmission(updatedState.runId, submissionId, response);
  return { status: 200, body: response };
}

function finalizeDeterministicTurn(params: {
  state: InternalRunState;
  submissionId: string;
  learnerMessage: string;
  nextTurn: number;
  classification: 'off_topic' | 'injection';
  misconception: string;
  redirectMessage: string;
}): { status: number; body: EvaluateResponse } {
  const {
    state,
    submissionId,
    learnerMessage,
    nextTurn,
    classification,
    misconception,
    redirectMessage,
  } = params;

  if (nextTurn >= 3) {
    return finalizeSolutionReveal({
      state,
      submissionId,
      learnerMessage,
      nextTurn: 3,
      classification,
      reasoningEvaluation: DEFAULT_REASONING_NA,
      misconception,
      nextStep: null,
      isFallback: false,
    });
  }

  const updatedState: InternalRunState = {
    ...state,
    turnCount: nextTurn,
    lastProcessedSubmissionId: submissionId,
    conversationHistory: [
      ...state.conversationHistory,
      { role: 'learner', message: learnerMessage, turn: nextTurn },
      {
        role: 'tutor',
        message: redirectMessage,
        turn: nextTurn,
        responseType: 'redirect',
        classification,
      },
    ],
  };

  const response: EvaluateResponse = {
    ok: true,
    runToken: signRunToken(updatedState),
    runState: toPublicRunState(updatedState),
    tutorResponse: {
      classification,
      reasoningEvaluation: DEFAULT_REASONING_NA,
      misconception,
      responseType: 'redirect',
      tutorMessage: redirectMessage,
      understandingLabel: null,
      nextStep: null,
      isFallback: false,
    },
  };
  recordRunProgress(updatedState.runId, updatedState.turnCount, false);
  setCachedSubmission(updatedState.runId, submissionId, response);
  return { status: 200, body: response };
}

function finalizeSolutionReveal(params: {
  state: InternalRunState;
  submissionId: string;
  learnerMessage: string;
  nextTurn: number;
  classification: Classification;
  reasoningEvaluation: ReasoningEvaluation;
  misconception: string;
  nextStep: string | null;
  isFallback: boolean;
}): { status: number; body: EvaluateResponse } {
  const {
    state,
    submissionId,
    learnerMessage,
    nextTurn,
    classification,
    reasoningEvaluation,
    misconception,
    nextStep,
    isFallback,
  } = params;

  const label: UnderstandingLabel = 'Getting Started';
  const resolvedNextStep = pickNextStep(misconception, label, nextStep);
  const solutionMessage = buildOfficialSolutionText();

  const updatedMisconceptions =
    misconception && misconception !== 'none'
      ? [...state.previousMisconceptions, misconception]
      : state.previousMisconceptions;

  const updatedState: InternalRunState = {
    ...state,
    turnCount: nextTurn,
    solutionRevealed: true,
    runStatus: 'completed',
    understandingLabel: label,
    nextStep: resolvedNextStep,
    revealedTraceStep: 3,
    previousMisconceptions: updatedMisconceptions,
    lastProcessedSubmissionId: submissionId,
    conversationHistory: [
      ...state.conversationHistory,
      { role: 'learner', message: learnerMessage, turn: nextTurn },
      {
        role: 'tutor',
        message: solutionMessage,
        turn: nextTurn,
        responseType: 'solution',
        classification,
        misconception,
      },
    ],
  };
  updatedState.evidenceSummary = buildEvidenceSummary(updatedState, label);

  const response: EvaluateResponse = {
    ok: true,
    runToken: signRunToken(updatedState),
    runState: toPublicRunState(updatedState),
    tutorResponse: {
      classification,
      reasoningEvaluation,
      misconception,
      responseType: 'solution',
      tutorMessage: solutionMessage,
      understandingLabel: label,
      nextStep: resolvedNextStep,
      isFallback: isFallback,
    },
  };
  recordRunProgress(updatedState.runId, updatedState.turnCount, true);
  setCachedSubmission(updatedState.runId, submissionId, response);
  return { status: 200, body: response };
}

export function handleSolutionReveal(input: {
  runToken?: string | null;
  submissionId: string;
}): { status: number; body: EvaluateResponse | ErrorResponse } {
  if (!input.submissionId || typeof input.submissionId !== 'string' || !input.submissionId.trim()) {
    return makeError('submissionId is required.', 'INVALID_REQUEST', false);
  }

  let state: InternalRunState;
  if (!input.runToken) {
    state = createInitialRunState();
  } else {
    const verified = verifyRunToken(input.runToken);
    if (!verified) {
      return makeError('Invalid or tampered runToken.', 'INVALID_RUN_TOKEN', false);
    }
    state = verified;
  }

  const submissionId = input.submissionId.trim();

  if (state.lastProcessedSubmissionId === submissionId) {
    const cached = getCachedSubmission(state.runId, submissionId);
    if (cached) {
      return { status: 200, body: cached };
    }
    return makeError(
      'Duplicate solution request detected.',
      'INVALID_REQUEST',
      false,
    );
  }

  if (state.runStatus === 'completed' || state.turnCount >= 3) {
    return makeError(
      'This tutoring run is already completed. Start a new run to try again.',
      'RUN_COMPLETED',
      false,
    );
  }

  const nextTurn = Math.min(3, state.turnCount + 1);
  const lastMisconception =
    state.previousMisconceptions[state.previousMisconceptions.length - 1] ||
    'Requested official worked solution';

  return finalizeSolutionReveal({
    state,
    submissionId,
    learnerMessage: '[Clicked Show Solution]',
    nextTurn,
    classification: 'show_solution',
    reasoningEvaluation: DEFAULT_REASONING_NA,
    misconception: lastMisconception,
    nextStep: null,
    isFallback: false,
  });
}
