import { z } from 'zod';
import type {
  AssessmentPhase,
  AssessmentQuestionPublic,
  LearningEvaluationResult,
  LearningObjectiveId,
  SessionEvaluationContext,
} from '../shared/types.js';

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
      { id: 'c', text: 'low = 4, high = 53' },
      { id: 'd', text: 'low = 0, high = 7' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'mid_calculation',
    objectiveLabel: 'Midpoint calculation',
    prompt:
      'Given low = 0 and high = 6 on [4, 9, 15, 22, 30, 41, 53], what is mid = floor((low + high) / 2) and Array[mid]?',
    options: [
      { id: 'a', text: 'mid = 3, Array[3] = 22' },
      { id: 'b', text: 'mid = 4, Array[4] = 30' },
      { id: 'c', text: 'mid = 2, Array[2] = 15' },
      { id: 'd', text: 'mid = 3, Array[3] = 15' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'comparison_logic',
    objectiveLabel: 'Comparison logic',
    prompt:
      'When Array[mid] = 22 and target = 41, what does Binary Search conclude?',
    options: [
      { id: 'a', text: 'Target is greater than Array[mid], so 41 can only be in the right half.' },
      { id: 'b', text: 'Target is smaller than Array[mid], so 41 can only be in the left half.' },
      { id: 'c', text: 'Every element must still be checked sequentially.' },
      { id: 'd', text: 'The target is not in the array.' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'boundary_updates',
    objectiveLabel: 'Boundary updates',
    prompt:
      'Since Array[3] = 22 < 41, how should the search boundaries update?',
    options: [
      { id: 'a', text: 'low = mid + 1 (low = 4)' },
      { id: 'b', text: 'high = mid - 1 (high = 2)' },
      { id: 'c', text: 'low = mid (low = 3)' },
      { id: 'd', text: 'high = mid (high = 3)' },
    ],
    correctOptionId: 'a',
  },
  {
    id: 'final_index',
    objectiveLabel: 'Final target index',
    prompt:
      'Continuing from low = 4, high = 6 on [4, 9, 15, 22, 30, 41, 53], at which index is 41 found?',
    options: [
      { id: 'a', text: 'Index 4' },
      { id: 'b', text: 'Index 5' },
      { id: 'c', text: 'Index 6' },
      { id: 'd', text: 'Not found (-1)' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'sorted_rationale',
    objectiveLabel: 'Why sorted order is required',
    prompt:
      'Why must the input array be sorted in ascending order for Binary Search to work?',
    options: [
      { id: 'a', text: 'Ascending order guarantees all smaller elements are to the left and larger ones to the right of mid, making half-elimination valid.' },
      { id: 'b', text: 'Sorting is only needed to calculate floor((low + high) / 2).' },
      { id: 'c', text: 'Binary Search works identically on unsorted arrays.' },
      { id: 'd', text: 'Sorting ensures the array always has an odd number of elements.' },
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
      { id: 'd', text: 'low = 5, high = 70' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'mid_calculation',
    objectiveLabel: 'Midpoint calculation',
    prompt:
      'Given low = 0 and high = 7 on [5, 11, 16, 24, 33, 45, 58, 70], what is mid = floor((low + high) / 2)?',
    options: [
      { id: 'a', text: 'mid = 4 (Array[4] = 33)' },
      { id: 'b', text: 'mid = 3 (Array[3] = 24)' },
      { id: 'c', text: 'mid = 3.5' },
      { id: 'd', text: 'mid = 2 (Array[2] = 16)' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'comparison_logic',
    objectiveLabel: 'Comparison logic',
    prompt:
      'When Array[3] = 24 and target = 16, which range can be safely discarded?',
    options: [
      { id: 'a', text: 'Indices 0 through 3 (the left half including mid).' },
      { id: 'b', text: 'Indices 3 through 7 (mid and everything to its right).' },
      { id: 'c', text: 'Only index 3.' },
      { id: 'd', text: 'No indices can be discarded.' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'boundary_updates',
    objectiveLabel: 'Boundary updates',
    prompt:
      'Since Array[3] = 24 > 16, how should the search boundaries update?',
    options: [
      { id: 'a', text: 'low = mid + 1 (low = 4)' },
      { id: 'b', text: 'high = mid - 1 (high = 2)' },
      { id: 'c', text: 'high = mid (high = 3)' },
      { id: 'd', text: 'low = mid - 1' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'final_index',
    objectiveLabel: 'Final target index',
    prompt:
      'Continuing on [5, 11, 16, 24, 33, 45, 58, 70] with low = 0, high = 2, at which index is 16 found?',
    options: [
      { id: 'a', text: 'Index 1' },
      { id: 'b', text: 'Index 2' },
      { id: 'c', text: 'Index 3' },
      { id: 'd', text: 'Not found (-1)' },
    ],
    correctOptionId: 'b',
  },
  {
    id: 'sorted_rationale',
    objectiveLabel: 'Why sorted order is required',
    prompt:
      'What guarantees that discarding one half after comparing Array[mid] with target never skips the target?',
    options: [
      { id: 'a', text: 'Monotonic ascending order ensures all values on the discarded side are strictly less than (or greater than) the target.' },
      { id: 'b', text: 'Zero-based indexing automatically places the target near the middle.' },
      { id: 'c', text: 'The loop condition low <= high sorts the array during execution.' },
      { id: 'd', text: 'Array elements are always spaced evenly.' },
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

export const EvaluateAssessmentRequestSchema = z.object({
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
  preScore: z.number().int().min(0).max(6).optional(),
  sessionContext: z
    .object({
      hintsUsed: z.number().int().min(0).max(2),
      misconceptionsDetected: z.number().int().min(0).max(10),
      misconceptionsCorrected: z.number().int().min(0).max(10),
      sessionCompleted: z.boolean(),
    })
    .optional(),
});

export function evaluateAssessmentSubmission(input: {
  phase: AssessmentPhase;
  answers: Partial<Record<LearningObjectiveId, string>>;
  durationSeconds?: number | null;
  preScore?: number;
  sessionContext?: SessionEvaluationContext;
}): LearningEvaluationResult {
  const questions = input.phase === 'pre' ? PRE_QUESTIONS : POST_QUESTIONS;
  const objectiveResults = {} as Record<LearningObjectiveId, boolean>;

  let score = 0;
  let answeredCount = 0;

  for (const q of questions) {
    const selected = input.answers[q.id];
    if (selected) {
      answeredCount += 1;
    }
    const isCorrect = selected === q.correctOptionId;
    objectiveResults[q.id] = isCorrect;
    if (isCorrect) {
      score += 1;
    }
  }

  const complete = answeredCount === OBJECTIVE_IDS.length;
  const ctx: SessionEvaluationContext = input.sessionContext ?? {
    hintsUsed: 0,
    misconceptionsDetected: 0,
    misconceptionsCorrected: 0,
    sessionCompleted: false,
  };

  let learningGain: number | null = null;
  let normalizedGain: number | null = null;

  if (input.phase === 'post' && typeof input.preScore === 'number') {
    learningGain = score - input.preScore;
    if (input.preScore < 6) {
      normalizedGain = Number(
        ((score - input.preScore) / (6 - input.preScore)).toFixed(2),
      );
    }
  }

  const completionTimeSeconds =
    typeof input.durationSeconds === 'number' &&
    Number.isFinite(input.durationSeconds) &&
    input.durationSeconds >= 0 &&
    input.durationSeconds <= 3600
      ? Math.round(input.durationSeconds)
      : null;

  return {
    phase: input.phase,
    score,
    totalObjectives: 6,
    answeredCount,
    complete,
    objectiveResults,
    ...(input.phase === 'pre' ? { preScore: score } : { postScore: score }),
    ...(typeof input.preScore === 'number' && input.phase === 'post'
      ? { preScore: input.preScore }
      : {}),
    learningGain,
    normalizedGain,
    hintsUsed: ctx.hintsUsed,
    misconceptionsDetected: ctx.misconceptionsDetected,
    misconceptionsCorrected: ctx.misconceptionsCorrected,
    sessionCompleted: ctx.sessionCompleted,
    completionTimeSeconds,
    privacyNotice:
      'No personal identifiers or raw assessment responses are stored on the server.',
  };
}
