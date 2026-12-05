import { describe, expect, it } from 'vitest';
import { OFFICIAL_ARRAY, OFFICIAL_TARGET } from '../shared/conceptCard.js';
import type { EvaluateResponse, TutorAIOutput } from '../shared/types.js';
import type { AIEvaluator } from './geminiClient.js';
import {
  getPublicAssessmentQuestions,
  handleAssessmentEvaluate,
} from './learningEvaluation.js';
import {
  InMemorySessionStore,
  UpstashRedisSessionStore,
} from './sessionStore.js';
import { handleEvaluate } from './tutorEngine.js';

function makeTutorAI(overrides: Partial<TutorAIOutput>): AIEvaluator {
  const isCorrect = overrides.classification === 'correct';
  return async () => ({
    classification: 'incorrect',
    reasoning_evaluation: isCorrect
      ? {
          initial_boundaries: 'correct',
          mid_calculation: 'correct',
          comparison_logic: 'correct',
          boundary_updates: 'correct',
          final_index: 'correct',
          inspection_count: 'correct',
        }
      : {
          initial_boundaries: 'correct',
          mid_calculation: 'incorrect',
          comparison_logic: 'missing',
          boundary_updates: 'missing',
          final_index: 'missing',
          inspection_count: 'missing',
        },
    misconception: isCorrect ? 'none' : 'Incorrect midpoint calculation',
    response_type: isCorrect ? 'summary' : 'hint',
    tutor_message: isCorrect ? 'Great trace!' : 'Check your midpoint.',
    understanding_label: null,
    next_step: null,
    ...overrides,
  });
}

describe('Phase 4 Trusted Learning Evaluation (Synthetic Learner Cases)', () => {
  it('rejects forged preScore and forged session metrics from the browser', async () => {
    const store = new InMemorySessionStore();

    const forgedPre = await handleAssessmentEvaluate(
      {
        phase: 'pre',
        answers: { initial_boundaries: 'a' },
        preScore: 6,
      },
      store,
    );
    expect(forgedPre.status).toBe(400);
    expect(forgedPre.body.ok).toBe(false);

    const forgedMetrics = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: { initial_boundaries: 'b' },
        sessionContext: {
          hintsUsed: 0,
          misconceptionsDetected: 0,
          misconceptionsCorrected: 0,
          sessionCompleted: true,
        },
      },
      store,
    );
    expect(forgedMetrics.status).toBe(400);
    expect(forgedMetrics.body.ok).toBe(false);
  });

  it('rejects post-assessment without a matching pre-assessment', async () => {
    const store = new InMemorySessionStore();
    const completedRun = (await handleEvaluate(
      {
        mode: 'official',
        runToken: null,
        submissionId: 'eval-no-pre-1',
        learnerMessage: 'Complete valid trace',
      },
      makeTutorAI({ classification: 'correct' }),
      store,
    )).body as EvaluateResponse;

    const post = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: { initial_boundaries: 'b' },
        runToken: completedRun.runToken,
      },
      store,
    );
    expect(post.status).toBe(400);
    expect(post.body.ok).toBe(false);
    if (!post.body.ok) {
      expect(post.body.code).toBe('PRE_ASSESSMENT_REQUIRED');
    }
  });

  it('rejects post-assessment before the official tutoring session is completed', async () => {
    const store = new InMemorySessionStore();

    const pre = await handleAssessmentEvaluate(
      {
        phase: 'pre',
        answers: { initial_boundaries: 'a' },
      },
      store,
    );
    expect(pre.status).toBe(200);
    if (!pre.body.ok) return;

    const activeRun = (await handleEvaluate(
      {
        mode: 'official',
        runToken: null,
        submissionId: 'eval-inc-1',
        learnerMessage: 'Incomplete guess',
      },
      makeTutorAI({ classification: 'incorrect' }),
      store,
    )).body as EvaluateResponse;

    const post = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: { initial_boundaries: 'b' },
        evaluationToken: pre.body.evaluationToken,
        runToken: activeRun.runToken,
      },
      store,
    );
    expect(post.status).toBe(409);
    expect(post.body.ok).toBe(false);
    if (!post.body.ok) {
      expect(post.body.code).toBe('TUTORING_NOT_COMPLETED');
    }
  });

  it('computes learningGain and derives tutoring metrics from verified server state for a synthetic learner', async () => {
    const store = new InMemorySessionStore();

    // Synthetic learner scores 2/6 on pre-assessment
    const pre = await handleAssessmentEvaluate(
      {
        phase: 'pre',
        answers: {
          initial_boundaries: 'a', // correct
          mid_calculation: 'a', // correct
          comparison_logic: 'b',
          boundary_updates: 'b',
          final_index: 'a',
          sorted_rationale: 'b',
        },
        durationSeconds: 55,
      },
      store,
    );
    expect(pre.status).toBe(200);
    if (!pre.body.ok) return;
    expect(pre.body.evaluation.score).toBe(2);

    // Synthetic learner gets 1 hint in Official Learning Mode, then succeeds on Turn 2
    const t1 = (await handleEvaluate(
      {
        mode: 'official',
        runToken: null,
        submissionId: 'synth-t1',
        learnerMessage: 'mid=3',
      },
      makeTutorAI({ classification: 'incorrect', misconception: 'Wrong midpoint' }),
      store,
    )).body as EvaluateResponse;

    const t2 = (await handleEvaluate(
      {
        mode: 'official',
        runToken: t1.runToken,
        submissionId: 'synth-t2',
        learnerMessage: 'Complete valid trace',
      },
      makeTutorAI({ classification: 'correct' }),
      store,
    )).body as EvaluateResponse;

    // Synthetic learner scores 6/6 on post-assessment
    const post = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: {
          initial_boundaries: 'b',
          mid_calculation: 'b',
          comparison_logic: 'b',
          boundary_updates: 'b',
          final_index: 'a',
          sorted_rationale: 'a',
        },
        durationSeconds: 42,
        evaluationToken: pre.body.evaluationToken,
        runToken: t2.runToken,
      },
      store,
    );

    expect(post.status).toBe(200);
    expect(post.body.ok).toBe(true);
    if (!post.body.ok) return;
    expect(post.body.evaluation.preScore).toBe(2);
    expect(post.body.evaluation.postScore).toBe(6);
    expect(post.body.evaluation.learningGain).toBe(4);
    expect(post.body.evaluation.normalizedGain).toBe(1);
    expect(post.body.evaluation.hintsUsed).toBe(1);
    expect(post.body.evaluation.misconceptionsDetected).toBe(1);
    expect(post.body.evaluation.completedWithoutSolution).toBe(true);
    expect(post.body.evaluation.sessionCompleted).toBe(true);
    expect(post.body.evaluation.completionTimeSeconds).toBe(42);
  });

  it('prevents duplicate pre/post assessment submissions and cross-session run reuse', async () => {
    const store = new InMemorySessionStore();

    const pre1 = await handleAssessmentEvaluate(
      { phase: 'pre', answers: { initial_boundaries: 'a' } },
      store,
    );
    if (!pre1.body.ok) throw new Error('Expected pre1 ok');

    // Duplicate pre on same evaluationToken
    const dupPre = await handleAssessmentEvaluate(
      {
        phase: 'pre',
        answers: { initial_boundaries: 'a' },
        evaluationToken: pre1.body.evaluationToken,
      },
      store,
    );
    expect(dupPre.status).toBe(409);

    const completedRun = (await handleEvaluate(
      {
        mode: 'official',
        runToken: null,
        submissionId: 'reuse-run-1',
        learnerMessage: 'Full trace',
      },
      makeTutorAI({ classification: 'correct' }),
      store,
    )).body as EvaluateResponse;

    const post1 = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: { initial_boundaries: 'b' },
        evaluationToken: pre1.body.evaluationToken,
        runToken: completedRun.runToken,
      },
      store,
    );
    expect(post1.status).toBe(200);
    if (!post1.body.ok) return;

    // Duplicate post on same evaluationToken
    const dupPost = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: { initial_boundaries: 'b' },
        evaluationToken: post1.body.evaluationToken,
        runToken: completedRun.runToken,
      },
      store,
    );
    expect(dupPost.status).toBe(409);

    // Cross-session reuse: new pre-assessment cannot reuse the same completedRun
    const pre2 = await handleAssessmentEvaluate(
      { phase: 'pre', answers: { initial_boundaries: 'a' } },
      store,
    );
    if (!pre2.body.ok) throw new Error('Expected pre2 ok');

    const crossPost = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: { initial_boundaries: 'b' },
        evaluationToken: pre2.body.evaluationToken,
        runToken: completedRun.runToken,
      },
      store,
    );
    expect(crossPost.status).toBe(409);
    if (!crossPost.body.ok) {
      expect(crossPost.body.code).toBe('CROSS_SESSION_REUSE');
    }
  });

  it('rejects expired evaluationToken after 2-hour TTL', async () => {
    const store = new InMemorySessionStore();
    const realNow = Date.now;
    let preToken = '';
    try {
      Date.now = () => realNow() - 3 * 60 * 60 * 1000; // 3 hours ago
      const pre = await handleAssessmentEvaluate(
        { phase: 'pre', answers: { initial_boundaries: 'a' } },
        store,
      );
      if (!pre.body.ok) throw new Error('Expected pre ok');
      preToken = pre.body.evaluationToken;
    } finally {
      Date.now = realNow;
    }

    const completedRun = (await handleEvaluate(
      {
        mode: 'official',
        runToken: null,
        submissionId: 'exp-eval-run',
        learnerMessage: 'Full trace',
      },
      makeTutorAI({ classification: 'correct' }),
      store,
    )).body as EvaluateResponse;

    const expiredPost = await handleAssessmentEvaluate(
      {
        phase: 'post',
        answers: { initial_boundaries: 'b' },
        evaluationToken: preToken,
        runToken: completedRun.runToken,
      },
      store,
    );
    expect(expiredPost.status).toBe(400);
    expect(expiredPost.body.ok).toBe(false);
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

  it('prevents concurrent simultaneous post-assessment requests from both succeeding', async () => {
    const store = new InMemorySessionStore();

    const pre = await handleAssessmentEvaluate(
      { phase: 'pre', answers: { initial_boundaries: 'a' } },
      store,
    );
    if (!pre.body.ok) throw new Error('Expected pre ok');

    const completedRun = (await handleEvaluate(
      {
        mode: 'official',
        runToken: null,
        submissionId: 'conc-post-run',
        learnerMessage: 'Full trace',
      },
      makeTutorAI({ classification: 'correct' }),
      store,
    )).body as EvaluateResponse;

    const [resA, resB] = await Promise.all([
      handleAssessmentEvaluate(
        {
          phase: 'post',
          answers: { initial_boundaries: 'b' },
          evaluationToken: pre.body.evaluationToken,
          runToken: completedRun.runToken,
        },
        store,
      ),
      handleAssessmentEvaluate(
        {
          phase: 'post',
          answers: { initial_boundaries: 'b' },
          evaluationToken: pre.body.evaluationToken,
          runToken: completedRun.runToken,
        },
        store,
      ),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
  });

  it('UpstashRedisSessionStore.claimPostAssessment executes atomic Lua EVAL with 2-hour TTL', async () => {
    const originalFetch = globalThis.fetch;
    const calls: unknown[] = [];
    globalThis.fetch = (async (_url, init) => {
      calls.push(JSON.parse(String(init?.body)));
      return new Response(
        JSON.stringify({
          result: JSON.stringify({
            evalSessionId: 'eval_1',
            preScore: 3,
            preSubmitted: true,
            postSubmitted: true,
            linkedRunId: 'run_1',
            expiresAt: Date.now() + 7200_000,
          }),
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    try {
      const store = new UpstashRedisSessionStore('https://example.upstash.io', 'test-token');
      const updated = await store.claimPostAssessment('eval_1', 'run_1', 7200);
      expect(updated?.postSubmitted).toBe(true);
      expect(calls).toHaveLength(1);
      const cmd = calls[0] as unknown[];
      expect(cmd[0]).toBe('EVAL');
      expect(String(cmd[1])).toContain('rec.postSubmitted = true');
      expect(cmd[2]).toBe(1);
      expect(cmd[3]).toBe('mx:eval:eval_1');
      expect(cmd[4]).toBe('run_1');
      expect(cmd[6]).toBe(7200);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
