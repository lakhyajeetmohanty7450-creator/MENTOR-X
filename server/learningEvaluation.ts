import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  AssessmentPhase,
  AssessmentQuestionPublic,
  LearningEvaluationResult,
  LearningObjectiveId,
} from '../shared/types.js';
import {
  signHmacPayload,
  TOKEN_TTL_SECONDS,
  verifyHmacPayload,
  verifyRunToken,
} from './runState.js';
import {
  getSessionStore,
  SessionStoreError,
  type EvalSessionRecord,
  type SessionStore,
} from './sessionStore.js';

interface InternalAssessmentQuestion extends AssessmentQuestionPublic {
  correctOptionId: string;
}

const PRE_QUESTIONS: readonly InternalAssessmentQuestion[] = [
  {
    id: 'initial_boundaries',
    objectiveLabel: 'Initial boundaries',
    prompt:
      'For the 7-element sorted array [4, 9, 15, 22, 30, 41, 53], what are the initial low and high indices?',
    options: [
      { id: 'a', text: 'low = 0, high = 6' },
      { id: 'b', text: 'low = 1, high = 7' },
      { id: 'c', text: 'low = 0, high = 7' },
      { id: 'd', text: 'low = 1, high = 6' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'mid_calculation',
    objectiveLabel: 'Midpoint calculation',
    prompt:
      'Suppose a trace reaches low = 4 and high = 5 on [4, 9, 15, 22, 30, 41, 53]. Using mid = floor((low + high) / 2), what are mid and Array[mid]?',
    options: [
      { id: 'a', text: 'mid = 4, Array[4] = 30' },
      { id: 'b', text: 'mid = 5, Array[5] = 41' },
      { id: 'c', text: 'mid = 4, Array[4] = 22' },
      { id: 'd', text: 'mid = 3, Array[3] = 22' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'comparison_logic',
    objectiveLabel: 'Comparison logic',
    prompt:
      'At low = 0, high = 6 (mid = 3, Array[3] = 22) when searching for 41, why can indices 0 through 3 be discarded?',
    options: [
      { id: 'a', text: 'Because the array is ascending and 22 < 41, every element at index <= 3 is <= 22 and cannot equal 41.' },
      { id: 'b', text: 'Because mid = 3 is odd, so only even indices remain valid.' },
      { id: 'c', text: 'Because Binary Search always discards the smaller half by element count.' },
      { id: 'd', text: 'Indices 0 through 2 are discarded, but index 3 must stay in range.' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'boundary_updates',
    objectiveLabel: 'Boundary updates',
    prompt:
      'Starting from low = 0, high = 6 on [4, 9, 15, 22, 30, 41, 53] with target 41, what is the updated [low, high] range after inspecting mid = 3 (22)?',
    options: [
      { id: 'a', text: 'low = 4, high = 6' },
      { id: 'b', text: 'low = 3, high = 6' },
      { id: 'c', text: 'low = 0, high = 2' },
      { id: 'd', text: 'low = 4, high = 5' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'final_index',
    objectiveLabel: 'Final target index',
    prompt:
      'Continuing from low = 4, high = 6 on [4, 9, 15, 22, 30, 41, 53], what is the next mid and at which index is 41 found?',
    options: [
      { id: 'a', text: 'mid = 4 (30), then mid = 5 -> found at index 5' },
      { id: 'b', text: 'mid = 5 (41) -> found immediately at index 5' },
      { id: 'c', text: 'mid = 5 (41) -> found at index 6' },
      { id: 'd', text: 'mid = 4 (30), then high = 3 -> returns -1' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'sorted_rationale',
    objectiveLabel: 'Why sorted order is required',
    prompt:
      'Why does Binary Search fail to guarantee correctness on an unsorted array?',
    options: [
      { id: 'a', text: 'Discarding one half relies on all elements on that side being strictly <= or >= Array[mid], which only holds when sorted.' },
      { id: 'b', text: 'The midpoint formula floor((low + high) / 2) produces fractions on unsorted arrays.' },
      { id: 'c', text: 'Unsorted arrays cannot be indexed starting at zero.' },
      { id: 'd', text: 'Unsorted arrays force the loop condition low <= high to run infinitely.' },
    ],
    correctOptionId: 'a',
  },
] as const;

const POST_QUESTIONS: readonly InternalAssessmentQuestion[] = [
  {
    id: 'initial_boundaries',
    objectiveLabel: 'Initial boundaries',
    prompt:
      'For the 8-element sorted array [5, 11, 16, 24, 33, 45, 58, 70], what are the initial low and high indices?',
    options: [
      { id: 'a', text: 'low = 1, high = 8' },
      { id: 'b', text: 'low = 0, high = 7' },
      { id: 'c', text: 'low = 0, high = 8' },
      { id: 'd', text: 'low = 1, high = 7' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'mid_calculation',
    objectiveLabel: 'Midpoint calculation',
    prompt:
      'Given low = 0 and high = 7 on [5, 11, 16, 24, 33, 45, 58, 70], using mid = floor((low + high) / 2), what are mid and Array[mid]?',
    options: [
      { id: 'a', text: 'mid = 4, Array[4] = 33' },
      { id: 'b', text: 'mid = 3, Array[3] = 24' },
      { id: 'c', text: 'mid = 3, Array[3] = 16' },
      { id: 'd', text: 'mid = 4, Array[4] = 24' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'comparison_logic',
    objectiveLabel: 'Comparison logic',
    prompt:
      'When Array[3] = 24 and target = 16, why can indices 3 through 7 be discarded?',
    options: [
      { id: 'a', text: 'Only indices 4 through 7 can be discarded; index 3 must stay.' },
      { id: 'b', text: 'Because the array is ascending and 24 > 16, every element at index >= 3 is >= 24 and cannot equal 16.' },
      { id: 'c', text: 'Because 16 is even and indices 3 through 7 hold mostly odd numbers.' },
      { id: 'd', text: 'Because Binary Search always eliminates the right half on even-length arrays.' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'boundary_updates',
    objectiveLabel: 'Boundary updates',
    prompt:
      'Starting from low = 0, high = 7 on [5, 11, 16, 24, 33, 45, 58, 70] with target 16, what is the updated [low, high] range after inspecting mid = 3 (24)?',
    options: [
      { id: 'a', text: 'low = 4, high = 7' },
      { id: 'b', text: 'low = 0, high = 2' },
      { id: 'c', text: 'low = 0, high = 3' },
      { id: 'd', text: 'low = 1, high = 2' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'final_index',
    objectiveLabel: 'Final target index',
    prompt:
      'Continuing from low = 0, high = 2 on [5, 11, 16, 24, 33, 45, 58, 70], what is the next mid sequence and final index for target 16?',
    options: [
      { id: 'a', text: 'mid = 1 (11), then low = 2 -> mid = 2 (16) -> index 2' },
      { id: 'b', text: 'mid = 2 (16) -> found immediately at index 2' },
      { id: 'c', text: 'mid = 1 (11), then high = 0 -> returns -1' },
      { id: 'd', text: 'mid = 1 (11), then low = 2 -> mid = 2 (16) -> index 3' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'sorted_rationale',
    objectiveLabel: 'Why sorted order is required',
    prompt:
      'What property of a sorted array ensures Binary Search never misses a target when updating low = mid + 1 or high = mid - 1?',
    options: [
      { id: 'a', text: 'Monotonic order guarantees all values before mid are <= Array[mid] and all values after mid are >= Array[mid].' },
      { id: 'b', text: 'Zero-based indexing guarantees the target is always at an even index.' },
      { id: 'c', text: 'The condition low <= high automatically re-sorts the remaining range.' },
      { id: 'd', text: 'Every subarray of a sorted array has the same length.' },
    ],
    correctOptionId: 'a',
  },
] as const;

export function getPublicAssessmentQuestions(
  phase: AssessmentPhase,
): AssessmentQuestionPublic[] {
  const source = phase === 'pre' ? PRE_QUESTIONS : POST_QUESTIONS;
  return source.map(({ id, objectiveLabel, prompt, options }) => ({
    id,
    objectiveLabel,
    prompt,
    options: options.map((o) => ({ ...o })),
  }));
}

const OBJECTIVE_IDS = [
  'initial_boundaries',
  'mid_calculation',
  'comparison_logic',
  'boundary_updates',
  'final_index',
  'sorted_rationale',
] as const;

const EvalTokenPayloadSchema = z.object({
  evalSessionId: z.string().min(1),
  preScore: z.number().int().min(0).max(6),
  preSubmitted: z.boolean(),
  postSubmitted: z.boolean(),
  linkedRunId: z.string().nullable(),
  expiresAt: z.number().int().positive(),
});

// Strict schema: rejects forged preScore or client-supplied session metrics!
export const EvaluateAssessmentRequestSchema = z
  .object({
    phase: z.enum(['pre', 'post']),
    answers: z
      .object({
        initial_boundaries: z.enum(['a', 'b', 'c', 'd']).optional(),
        mid_calculation: z.enum(['a', 'b', 'c', 'd']).optional(),
        comparison_logic: z.enum(['a', 'b', 'c', 'd']).optional(),
        boundary_updates: z.enum(['a', 'b', 'c', 'd']).optional(),
        final_index: z.enum(['a', 'b', 'c', 'd']).optional(),
        sorted_rationale: z.enum(['a', 'b', 'c', 'd']).optional(),
      })
      .strict(),
    durationSeconds: z.number().finite().min(0).max(3600).nullable().optional(),
    evaluationToken: z.string().min(1).nullable().optional(),
    runToken: z.string().min(1).nullable().optional(),
  })
  .strict();

function scoreAnswers(
  phase: AssessmentPhase,
  answers: Partial<Record<LearningObjectiveId, string>>,
) {
  const questions = phase === 'pre' ? PRE_QUESTIONS : POST_QUESTIONS;
  const objectiveResults = {} as Record<LearningObjectiveId, boolean>;
  let score = 0;
  let answeredCount = 0;

  for (const q of questions) {
    const selected = answers[q.id];
    if (selected) {
      answeredCount += 1;
    }
    const isCorrect = selected === q.correctOptionId;
    objectiveResults[q.id] = isCorrect;
    if (isCorrect) {
      score += 1;
    }
  }

  return {
    score,
    answeredCount,
    complete: answeredCount === OBJECTIVE_IDS.length,
    objectiveResults,
  };
}

export interface AssessmentResponse {
  status: number;
  body:
    | {
        ok: true;
        evaluationToken: string;
        evaluation: LearningEvaluationResult;
      }
    | {
        ok: false;
        error: string;
        code: string;
      };
}

export async function handleAssessmentEvaluate(
  rawBody: unknown,
  sessionStoreOverride?: SessionStore,
): Promise<AssessmentResponse> {
  const parsed = EvaluateAssessmentRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        ok: false,
        error: 'Invalid assessment submission or unexpected fields.',
        code: 'INVALID_REQUEST',
      },
    };
  }

  const { phase, answers, durationSeconds, evaluationToken, runToken } = parsed.data;
  const completionTimeSeconds =
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds >= 0 &&
    durationSeconds <= 3600
      ? Math.round(durationSeconds)
      : null;

  let store: SessionStore;
  try {
    store = sessionStoreOverride ?? getSessionStore();
  } catch (err) {
    if (err instanceof SessionStoreError) {
      return {
        status: 503,
        body: { ok: false, error: err.message, code: err.code },
      };
    }
    return {
      status: 500,
      body: { ok: false, error: 'Unable to access session store.', code: 'INTERNAL_ERROR' },
    };
  }

  try {
    if (phase === 'pre') {
      // Prevent duplicate pre-assessment on an existing evaluationToken
      if (evaluationToken) {
        const decoded = verifyHmacPayload(evaluationToken);
        const tokenCheck = EvalTokenPayloadSchema.safeParse(decoded);
        if (!tokenCheck.success || Date.now() > tokenCheck.data.expiresAt) {
          return {
            status: 400,
            body: {
              ok: false,
              error: 'Invalid or expired evaluation token.',
              code: 'INVALID_EVALUATION_TOKEN',
            },
          };
        }
        const existing = await store.getEvalSession(tokenCheck.data.evalSessionId);
        if (existing?.preSubmitted) {
          return {
            status: 409,
            body: {
              ok: false,
              error: 'Pre-assessment has already been submitted for this evaluation session.',
              code: 'DUPLICATE_ASSESSMENT',
            },
          };
        }
      }

      const scored = scoreAnswers('pre', answers);
      const evalSessionId = `eval_${crypto.randomUUID()}`;
      const record: EvalSessionRecord = {
        evalSessionId,
        preScore: scored.score,
        preSubmitted: true,
        postSubmitted: false,
        linkedRunId: null,
        expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000,
      };

      await store.setEvalSession(record, TOKEN_TTL_SECONDS);
      const nextToken = signHmacPayload(record);

      return {
        status: 200,
        body: {
          ok: true,
          evaluationToken: nextToken,
          evaluation: {
            evalSessionId,
            phase: 'pre',
            score: scored.score,
            totalObjectives: 6,
            answeredCount: scored.answeredCount,
            complete: scored.complete,
            objectiveResults: scored.objectiveResults,
            preScore: scored.score,
            learningGain: null,
            normalizedGain: null,
            hintsUsed: 0,
            misconceptionsDetected: 0,
            completedWithoutSolution: false,
            sessionCompleted: false,
            completionTimeSeconds,
            privacyNotice:
              'Scored server-side. No personal identifiers or raw assessment answers are retained; only anonymous summary scores are held for up to 2 hours. Multiple-choice scores reflect objective trace reasoning, not full conceptual mastery.',
          },
        },
      };
    }

    // POST-ASSESSMENT: Requires valid evaluationToken + completed official runToken
    if (!evaluationToken) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'Pre-assessment must be completed before submitting post-assessment.',
          code: 'PRE_ASSESSMENT_REQUIRED',
        },
      };
    }

    const decodedEval = verifyHmacPayload(evaluationToken);
    const parsedEvalToken = EvalTokenPayloadSchema.safeParse(decodedEval);
    if (!parsedEvalToken.success || Date.now() > parsedEvalToken.data.expiresAt) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'Evaluation session is invalid or expired.',
          code: 'INVALID_EVALUATION_TOKEN',
        },
      };
    }

    const storedEval = await store.getEvalSession(parsedEvalToken.data.evalSessionId);
    if (!storedEval || !storedEval.preSubmitted || Date.now() > storedEval.expiresAt) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'Matching pre-assessment session was not found or has expired.',
          code: 'PRE_ASSESSMENT_REQUIRED',
        },
      };
    }

    if (storedEval.postSubmitted) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'Post-assessment has already been submitted for this evaluation session.',
          code: 'DUPLICATE_ASSESSMENT',
        },
      };
    }

    if (!runToken) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'Complete the Official Learning Mode tutoring session before submitting post-assessment.',
          code: 'TUTORING_NOT_COMPLETED',
        },
      };
    }

    const verifiedRun = verifyRunToken(runToken);
    if (!verifiedRun) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'Invalid or expired tutoring session token.',
          code: 'INVALID_RUN_TOKEN',
        },
      };
    }

    if (verifiedRun.mode !== 'official') {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'Post-assessment can only be linked to an Official Learning Mode session.',
          code: 'INVALID_RUN_TOKEN',
        },
      };
    }

    const runProgress = await store.getProgress(verifiedRun.runId);
    if (
      verifiedRun.runStatus !== 'completed' ||
      !runProgress ||
      !runProgress.completed
    ) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'Official tutoring session must be completed before submitting post-assessment.',
          code: 'TUTORING_NOT_COMPLETED',
        },
      };
    }

    if (storedEval.linkedRunId && storedEval.linkedRunId !== verifiedRun.runId) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'Evaluation session is already linked to a different tutoring run.',
          code: 'CROSS_SESSION_REUSE',
        },
      };
    }

    const claimed = await store.claimRunForEval(
      verifiedRun.runId,
      storedEval.evalSessionId,
      TOKEN_TTL_SECONDS,
    );
    if (!claimed) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'This tutoring run has already been used for another evaluation session.',
          code: 'CROSS_SESSION_REUSE',
        },
      };
    }

    const claimedEval = await store.claimPostAssessment(
      storedEval.evalSessionId,
      verifiedRun.runId,
      TOKEN_TTL_SECONDS,
    );
    if (!claimedEval) {
      return {
        status: 409,
        body: {
          ok: false,
          error: 'Post-assessment has already been submitted or claimed for this evaluation session.',
          code: 'DUPLICATE_ASSESSMENT',
        },
      };
    }

    const scored = scoreAnswers('post', answers);
    const preScore = claimedEval.preScore;
    const learningGain = scored.score - preScore;
    const normalizedGain =
      preScore < 6
        ? Number(((scored.score - preScore) / (6 - preScore)).toFixed(2))
        : null;

    // Derive tutoring metrics strictly from verified server-side runState
    const hintsUsed = verifiedRun.hintCount;
    const misconceptionsDetected = verifiedRun.previousMisconceptions.length;
    const completedWithoutSolution = !verifiedRun.solutionRevealed;

    const updatedToken = signHmacPayload(claimedEval);

    return {
      status: 200,
      body: {
        ok: true,
        evaluationToken: updatedToken,
        evaluation: {
          evalSessionId: claimedEval.evalSessionId,
          phase: 'post',
          score: scored.score,
          totalObjectives: 6,
          answeredCount: scored.answeredCount,
          complete: scored.complete,
          objectiveResults: scored.objectiveResults,
          preScore,
          postScore: scored.score,
          learningGain,
          normalizedGain,
          hintsUsed,
          misconceptionsDetected,
          completedWithoutSolution,
          sessionCompleted: true,
          completionTimeSeconds,
          privacyNotice:
            'Scored server-side using verified tutoring state. No personal identifiers or raw assessment answers are retained; summary state expires in 2 hours. Multiple-choice scores reflect objective trace reasoning, not full conceptual mastery.',
        },
      },
    };
  } catch (err) {
    if (err instanceof SessionStoreError) {
      return {
        status: 503,
        body: { ok: false, error: err.message, code: err.code },
      };
    }
    return {
      status: 500,
      body: { ok: false, error: 'Unexpected error evaluating assessment.', code: 'INTERNAL_ERROR' },
    };
  }
}
