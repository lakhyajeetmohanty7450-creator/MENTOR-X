import { describe, expect, it } from 'vitest';
import { OFFICIAL_ARRAY, OFFICIAL_TARGET } from '../shared/conceptCard.js';
import {
  EvaluateAssessmentRequestSchema,
  evaluateAssessmentSubmission,
  getPublicAssessmentQuestions,
} from './learningEvaluation.js';

describe('Phase 4 Learning Evaluation (Synthetic Learner Cases)', () => {
  it('scores a synthetic learner with all 6 objectives correct on pre-assessment', () => {
    const result = evaluateAssessmentSubmission({
      phase: 'pre',
      answers: {
        initial_boundaries: 'a',
        mid_calculation: 'a',
        comparison_logic: 'a',
        boundary_updates: 'a',
        final_index: 'b',
        sorted_rationale: 'a',
      },
      durationSeconds: 45,
    });

    expect(result.score).toBe(6);
    expect(result.totalObjectives).toBe(6);
    expect(result.complete).toBe(true);
    expect(result.completionTimeSeconds).toBe(45);
    expect(Object.values(result.objectiveResults).every(Boolean)).toBe(true);
  });

  it('scores a synthetic learner with incorrect and missing steps on incomplete assessment', () => {
    const result = evaluateAssessmentSubmission({
      phase: 'pre',
      answers: {
        initial_boundaries: 'a', // correct
        mid_calculation: 'b', // incorrect
        boundary_updates: 'b', // incorrect
        // missing comparison_logic, final_index, sorted_rationale
      },
      durationSeconds: 30,
    });

    expect(result.score).toBe(1);
    expect(result.answeredCount).toBe(3);
    expect(result.complete).toBe(false);
    expect(result.objectiveResults.initial_boundaries).toBe(true);
    expect(result.objectiveResults.mid_calculation).toBe(false);
    expect(result.objectiveResults.final_index).toBe(false);
  });

  it('computes pre/post learning gain and normalized gain for a synthetic learner', () => {
    const pre = evaluateAssessmentSubmission({
      phase: 'pre',
      answers: {
        initial_boundaries: 'a',
        mid_calculation: 'a',
        comparison_logic: 'b',
        boundary_updates: 'b',
        final_index: 'a',
        sorted_rationale: 'b',
      },
      durationSeconds: 60,
    });
    expect(pre.score).toBe(2);

    const post = evaluateAssessmentSubmission({
      phase: 'post',
      answers: {
        initial_boundaries: 'b',
        mid_calculation: 'b',
        comparison_logic: 'b',
        boundary_updates: 'b',
        final_index: 'b',
        sorted_rationale: 'a',
      },
      preScore: pre.score,
      durationSeconds: 50,
      sessionContext: {
        hintsUsed: 1,
        misconceptionsDetected: 1,
        misconceptionsCorrected: 1,
        sessionCompleted: true,
      },
    });

    expect(post.score).toBe(6);
    expect(post.preScore).toBe(2);
    expect(post.postScore).toBe(6);
    expect(post.learningGain).toBe(4);
    expect(post.normalizedGain).toBe(1);
    expect(post.hintsUsed).toBe(1);
    expect(post.misconceptionsCorrected).toBe(1);
    expect(post.sessionCompleted).toBe(true);
  });

  it('rejects invalid assessment inputs and unknown PII fields via Zod schema', () => {
    expect(
      EvaluateAssessmentRequestSchema.safeParse({
        phase: 'invalid',
        answers: {},
      }).success,
    ).toBe(false);

    expect(
      EvaluateAssessmentRequestSchema.safeParse({
        phase: 'pre',
        answers: { initial_boundaries: 'z' },
      }).success,
    ).toBe(false);

    expect(
      EvaluateAssessmentRequestSchema.safeParse({
        phase: 'pre',
        answers: { initial_boundaries: 'a', email: 'student@example.com' },
      }).success,
    ).toBe(false);

    expect(
      EvaluateAssessmentRequestSchema.safeParse({
        phase: 'pre',
        answers: {},
        durationSeconds: -5,
      }).success,
    ).toBe(false);
  });

  it('never exposes answer keys or repeats the exact official exercise in public questions', () => {
    const preQs = getPublicAssessmentQuestions('pre');
    const postQs = getPublicAssessmentQuestions('post');

    expect(preQs).toHaveLength(6);
    expect(postQs).toHaveLength(6);

    for (const q of [...preQs, ...postQs]) {
      expect('correctOptionId' in q).toBe(false);
      expect(q.prompt).not.toContain(OFFICIAL_ARRAY.join(', '));
      expect(q.prompt).not.toContain(`target = ${OFFICIAL_TARGET}`);
    }
  });
});
