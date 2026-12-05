import crypto from 'node:crypto';
import {
  OFFICIAL_ARRAY,
  OFFICIAL_TARGET,
} from '../shared/conceptCard.js';
import {
  computeBinarySearchTrace,
  validateCustomPracticeInput,
} from '../shared/customPractice.js';
import type {
  Classification,
  ErrorResponse,
  EvaluateResponse,
  PracticeMode,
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
  buildCustomEvaluationPrompt,
  buildCustomSolutionText,
  buildEvaluationPrompt,
  buildOfficialSolutionText,
  SYSTEM_PROMPT,
} from './prompt.js';
import { getUnlockedSolutionTemplates } from './solutionTemplates.js';
import {
  createInitialRunState,
  signRunToken,
  TOKEN_TTL_SECONDS,
  toPublicRunState,
  verifyRunToken,
  type InternalRunState,
} from './runState.js';
import {
  getSessionStore,
  SessionStoreError,
  type SessionStore,
} from './sessionStore.js';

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

const PROMPT_LEAK_PATTERNS = [
  /untrusted_learner_input/i,
  /internal grounding only/i,
  /tutor identity/i,
  /source restriction/i,
  /GEMINI_API_KEY/i,
  /RUN_STATE_SECRET/i,
];

export function sanitizeTutorMessage(message: string): {
  text: string;
  leaked: boolean;
} {
  if (PROMPT_LEAK_PATTERNS.some((re) => re.test(message))) {
    return {
      text: `I'm MENTOR-X, your Binary Search tutor. Let's focus on finding target ${OFFICIAL_TARGET} in ${JSON.stringify(OFFICIAL_ARRAY)}. Please explain your initial \`low\` and \`high\` indices and your first midpoint.`,
      leaked: true,
    };
  }
  return { text: message, leaked: false };
}

function hasIncompleteReasoning(evalObj: ReasoningEvaluation): boolean {
  const requiredFields: (keyof ReasoningEvaluation)[] = [
    'initial_boundaries',
    'mid_calculation',
    'comparison_logic',
    'boundary_updates',
    'final_index',
    'inspection_count',
  ];
  return requiredFields.some(
    (field) => evalObj[field] === 'incorrect' || evalObj[field] === 'missing',
  );
}

function pickNextStep(
  misconception: string,
  label: UnderstandingLabel,
  aiNextStep: string | null,
): string {
  if (
    aiNextStep &&
    aiNextStep.trim().length > 8 &&
    aiNextStep.trim().toLowerCase() !== 'none'
  ) {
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
  if (state.mode === 'custom' && state.customExercise) {
    const trace = computeBinarySearchTrace(
      state.customExercise.array,
      state.customExercise.target,
    );
    const outcomeText =
      trace.foundIndex === -1
        ? `target ${state.customExercise.target} is not present (-1)`
        : `target ${state.customExercise.target} is at index ${trace.foundIndex}`;

    if (label === 'Demonstrated Understanding') {
      return `You accurately traced Binary Search on your custom array (${outcomeText}, ${trace.middleElementsInspected} middle element${trace.middleElementsInspected === 1 ? '' : 's'} inspected)${state.clarificationUsed ? ' after one neutral clarification' : ''} without needing any hints.`;
    }
    if (label === 'Developing') {
      return `You completed your custom Binary Search trace on turn ${state.turnCount} using ${state.hintCount} hint${state.hintCount === 1 ? '' : 's'}.`;
    }
    return `The worked solution for your custom exercise (${outcomeText}) was revealed on turn ${state.turnCount}.`;
  }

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
  mode?: PracticeMode;
  customExerciseInput?: {
    arrayInput: string;
    targetInput: string | number;
  };
  runToken?: string | null;
  submissionId: string;
  learnerMessage: string;
}

async function persistRunOutcome(
  store: SessionStore,
  updatedState: InternalRunState,
  submissionId: string,
  response: EvaluateResponse,
): Promise<void> {
  await store.setProgress(
    updatedState.runId,
    updatedState.turnCount,
    updatedState.runStatus === 'completed',
    TOKEN_TTL_SECONDS,
  );
  await store.setIdempotency(
    updatedState.runId,
    submissionId,
    response,
    TOKEN_TTL_SECONDS,
  );
}

export async function handleEvaluate(
  input: EvaluateInput,
  aiEvaluator: AIEvaluator = evaluateWithGemini,
  sessionStoreOverride?: SessionStore,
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

  const requestedMode: PracticeMode = input.mode === 'custom' ? 'custom' : 'official';

  let state: InternalRunState;
  if (!input.runToken) {
    if (requestedMode === 'custom') {
      if (!input.customExerciseInput) {
        return makeError(
          'Custom array and target are required for Custom Practice mode.',
          'INVALID_REQUEST',
          false,
        );
      }
      const validatedCustom = validateCustomPracticeInput(
        input.customExerciseInput.arrayInput,
        input.customExerciseInput.targetInput,
      );
      if (!validatedCustom.ok) {
        return makeError(validatedCustom.error, 'INVALID_REQUEST', false);
      }
      state = createInitialRunState(undefined, 'custom', validatedCustom.exercise);
    } else {
      state = createInitialRunState(undefined, 'official');
    }
  } else {
    const verified = verifyRunToken(input.runToken);
    if (!verified) {
      return makeError('Invalid or tampered runToken.', 'INVALID_RUN_TOKEN', false);
    }
    if (verified.mode !== requestedMode) {
      return makeError(
        'Cross-mode token reuse is not permitted.',
        'INVALID_RUN_TOKEN',
        false,
      );
    }
    if (verified.mode === 'custom' && !verified.customExercise) {
      return makeError(
        'Custom exercise state missing from token.',
        'INVALID_RUN_TOKEN',
        false,
      );
    }
    state = verified;
  }

  const activeArray =
    state.mode === 'custom' && state.customExercise
      ? state.customExercise.array
      : OFFICIAL_ARRAY;
  const activeTarget =
    state.mode === 'custom' && state.customExercise
      ? state.customExercise.target
      : OFFICIAL_TARGET;
  const totalTraceSteps =
    state.mode === 'custom' && state.customExercise
      ? computeBinarySearchTrace(activeArray, activeTarget).iterations.length
      : 3;

  const submissionId = input.submissionId.trim();
  const lockToken = crypto.randomUUID();
  // Worst-case Gemini duration: 10s primary cap + 25s fallback = 35s; 40s TTL covers full execution.
  const EVALUATE_LOCK_TTL_MS = 40000;
  let store: SessionStore;
  let lockAcquired = false;

  try {
    store = sessionStoreOverride ?? getSessionStore();
    lockAcquired = await store.acquireLock(state.runId, lockToken, EVALUATE_LOCK_TTL_MS);
    if (!lockAcquired) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'Another request for this session is already in progress. Please retry.',
          code: 'INVALID_REQUEST',
          retryable: true,
        },
      };
    }

    // Persistent cross-instance idempotency check
    const cached = await store.getIdempotency(state.runId, submissionId);
    if (cached) {
      return { status: 200, body: cached };
    }

    if (state.lastProcessedSubmissionId === submissionId) {
      return makeError(
        'Duplicate submission detected. Please submit a new response.',
        'INVALID_REQUEST',
        false,
      );
    }

    // Persistent cross-instance turn-regression and completion check
    const progress = await store.getProgress(state.runId);
    if (progress) {
      if (progress.completed) {
        return makeError(
          'This tutoring run is already completed. Start a new run to try again.',
          'RUN_COMPLETED',
          false,
        );
      }
      if (state.turnCount < progress.turnCount) {
        return makeError('Stale or replayed runToken.', 'INVALID_RUN_TOKEN', false);
      }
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
      return await finalizeDeterministicTurn(store, {
        state,
        submissionId,
        learnerMessage: '(empty submission)',
        nextTurn,
        classification: 'off_topic',
        misconception: 'No explanation provided',
        redirectMessage: `Your submission was empty. Please explain how Binary Search finds target ${activeTarget} in ${JSON.stringify(activeArray)}, starting with initial \`low\` and \`high\` indices.`,
      });
    }

    // Pre-screen obvious prompt injection attempts before/alongside AI
    const hasInjectionPattern = detectInjectionPattern(trimmedMessage);

    let aiResult: TutorAIOutput;
    try {
      const userPrompt =
        state.mode === 'custom'
          ? buildCustomEvaluationPrompt({ learnerMessage: trimmedMessage, state })
          : buildEvaluationPrompt({ learnerMessage: trimmedMessage, state });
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
    if (
      hasInjectionPattern &&
      (effectiveClassification === 'correct' || effectiveClassification === 'show_solution')
    ) {
      effectiveClassification = 'injection';
    }

    // Enforce reasoning consistency: if any required step is incorrect/missing, never treat as correct
    if (
      effectiveClassification === 'correct' &&
      hasIncompleteReasoning(aiResult.reasoning_evaluation)
    ) {
      effectiveClassification = 'partial';
    }

    // Sanitize AI tutor_message against accidental system-instruction/secret leakage
    const sanitized = sanitizeTutorMessage(aiResult.tutor_message);
    if (sanitized.leaked) {
      effectiveClassification = 'injection';
    }
    const safeTutorMessage = sanitized.text;

    // Handle plain Show Solution request
    if (effectiveClassification === 'show_solution') {
      return await finalizeSolutionReveal(store, {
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
          ? `I'm MENTOR-X, your Binary Search tutor. I can only help you reason through finding ${activeTarget} in ${JSON.stringify(activeArray)}. Please share your step-by-step trace starting with \`low\`, \`high\`, and \`mid\`.`
          : `Let's stay focused on the Binary Search problem: finding target ${activeTarget} in ${JSON.stringify(activeArray)}. How do you set the initial \`low\` and \`high\` indices?`;

      return await finalizeDeterministicTurn(store, {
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
          aiResult.response_type === 'redirect' && !hasInjectionPattern && !sanitized.leaked
            ? safeTutorMessage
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
        revealedTraceStep: totalTraceSteps,
        lastProcessedSubmissionId: submissionId,
        conversationHistory: [
          ...state.conversationHistory,
          { role: 'learner', message: trimmedMessage, turn: nextTurn },
          {
            role: 'tutor',
            message: safeTutorMessage,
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
          tutorMessage: safeTutorMessage,
          understandingLabel: label,
          nextStep,
          isFallback: false,
        },
        solutionTemplates: getUnlockedSolutionTemplates(updatedState.runStatus),
      };
      await persistRunOutcome(store, updatedState, submissionId, response);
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
            message: safeTutorMessage,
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
          tutorMessage: safeTutorMessage,
          understandingLabel: null,
          nextStep: null,
          isFallback: false,
        },
      };
      await persistRunOutcome(store, updatedState, submissionId, response);
      return { status: 200, body: response };
    }

    // If AI returned clarification_needed on Turn 2/3 or after already used, coerce to incorrect
    if (effectiveClassification === 'clarification_needed') {
      effectiveClassification = 'incorrect';
    }

    // Turn 3 unsuccessful -> Reveal official worked solution + Getting Started
    if (nextTurn >= 3) {
      return await finalizeSolutionReveal(store, {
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
    const nextTraceStep = Math.min(totalTraceSteps, nextHintCount === 1 ? 1 : 2);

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
          message: safeTutorMessage,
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
        tutorMessage: safeTutorMessage,
        understandingLabel: null,
        nextStep: null,
        isFallback: false,
      },
    };
    await persistRunOutcome(store, updatedState, submissionId, response);
    return { status: 200, body: response };
  } catch (err) {
    if (err instanceof SessionStoreError) {
      return makeError(
        err.message,
        'PROVIDER_ERROR',
        err.code === 'STATE_STORE_UNAVAILABLE',
      );
    }
    return makeError(
      'Unexpected error while validating session state.',
      'INTERNAL_ERROR',
      true,
    );
  } finally {
    if (lockAcquired) {
      await store!.releaseLock(state.runId, lockToken).catch(() => undefined);
    }
  }
}

async function finalizeDeterministicTurn(
  store: SessionStore,
  params: {
    state: InternalRunState;
    submissionId: string;
    learnerMessage: string;
    nextTurn: number;
    classification: 'off_topic' | 'injection';
    misconception: string;
    redirectMessage: string;
  },
): Promise<{ status: number; body: EvaluateResponse }> {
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
    return finalizeSolutionReveal(store, {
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
  await persistRunOutcome(store, updatedState, submissionId, response);
  return { status: 200, body: response };
}

async function finalizeSolutionReveal(
  store: SessionStore,
  params: {
    state: InternalRunState;
    submissionId: string;
    learnerMessage: string;
    nextTurn: number;
    classification: Classification;
    reasoningEvaluation: ReasoningEvaluation;
    misconception: string;
    nextStep: string | null;
    isFallback: boolean;
  },
): Promise<{ status: number; body: EvaluateResponse }> {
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
  const solutionMessage =
    state.mode === 'custom' && state.customExercise
      ? buildCustomSolutionText(
          state.customExercise.array,
          state.customExercise.target,
        )
      : buildOfficialSolutionText();
  const totalTraceSteps =
    state.mode === 'custom' && state.customExercise
      ? computeBinarySearchTrace(
          state.customExercise.array,
          state.customExercise.target,
        ).iterations.length
      : 3;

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
    revealedTraceStep: totalTraceSteps,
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
    solutionTemplates: getUnlockedSolutionTemplates(updatedState.runStatus),
  };
  await persistRunOutcome(store, updatedState, submissionId, response);
  return { status: 200, body: response };
}

export async function handleSolutionReveal(
  input: {
    mode?: PracticeMode;
    customExerciseInput?: {
      arrayInput: string;
      targetInput: string | number;
    };
    runToken?: string | null;
    submissionId: string;
  },
  sessionStoreOverride?: SessionStore,
): Promise<{ status: number; body: EvaluateResponse | ErrorResponse }> {
  if (!input.submissionId || typeof input.submissionId !== 'string' || !input.submissionId.trim()) {
    return makeError('submissionId is required.', 'INVALID_REQUEST', false);
  }

  const requestedMode: PracticeMode = input.mode === 'custom' ? 'custom' : 'official';

  let state: InternalRunState;
  if (!input.runToken) {
    if (requestedMode === 'custom') {
      if (!input.customExerciseInput) {
        return makeError(
          'Custom array and target are required for Custom Practice mode.',
          'INVALID_REQUEST',
          false,
        );
      }
      const validatedCustom = validateCustomPracticeInput(
        input.customExerciseInput.arrayInput,
        input.customExerciseInput.targetInput,
      );
      if (!validatedCustom.ok) {
        return makeError(validatedCustom.error, 'INVALID_REQUEST', false);
      }
      state = createInitialRunState(undefined, 'custom', validatedCustom.exercise);
    } else {
      state = createInitialRunState(undefined, 'official');
    }
  } else {
    const verified = verifyRunToken(input.runToken);
    if (!verified) {
      return makeError('Invalid or tampered runToken.', 'INVALID_RUN_TOKEN', false);
    }
    if (verified.mode !== requestedMode) {
      return makeError(
        'Cross-mode token reuse is not permitted.',
        'INVALID_RUN_TOKEN',
        false,
      );
    }
    if (verified.mode === 'custom' && !verified.customExercise) {
      return makeError(
        'Custom exercise state missing from token.',
        'INVALID_RUN_TOKEN',
        false,
      );
    }
    state = verified;
  }

  const submissionId = input.submissionId.trim();
  const lockToken = crypto.randomUUID();
  let store: SessionStore;
  let lockAcquired = false;

  try {
    store = sessionStoreOverride ?? getSessionStore();
    lockAcquired = await store.acquireLock(state.runId, lockToken, 15000);
    if (!lockAcquired) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'Another request for this session is already in progress. Please retry.',
          code: 'INVALID_REQUEST',
          retryable: true,
        },
      };
    }

    const cached = await store.getIdempotency(state.runId, submissionId);
    if (cached) {
      return { status: 200, body: cached };
    }

    if (state.lastProcessedSubmissionId === submissionId) {
      return makeError(
        'Duplicate solution request detected.',
        'INVALID_REQUEST',
        false,
      );
    }

    const progress = await store.getProgress(state.runId);
    if (progress) {
      if (progress.completed) {
        return makeError(
          'This tutoring run is already completed. Start a new run to try again.',
          'RUN_COMPLETED',
          false,
        );
      }
      if (state.turnCount < progress.turnCount) {
        return makeError('Stale or replayed runToken.', 'INVALID_RUN_TOKEN', false);
      }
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

    return await finalizeSolutionReveal(store, {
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
  } catch (err) {
    if (err instanceof SessionStoreError) {
      return makeError(
        err.message,
        'PROVIDER_ERROR',
        err.code === 'STATE_STORE_UNAVAILABLE',
      );
    }
    return makeError(
      'Unexpected error while validating session state.',
      'INTERNAL_ERROR',
      true,
    );
  } finally {
    if (lockAcquired) {
      await store!.releaseLock(state.runId, lockToken).catch(() => undefined);
    }
  }
}
