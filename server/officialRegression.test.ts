import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { computeBinarySearchTrace } from '../shared/customPractice.js';
import type { EvaluateResponse, TutorAIOutput } from '../shared/types.js';
import type { AIEvaluator } from './geminiClient.js';
import { BINARY_SEARCH_TEMPLATES } from './solutionTemplates.js';
import { handleEvaluate, handleSolutionReveal } from './tutorEngine.js';

function makeEvalAI(overrides: Partial<TutorAIOutput>): AIEvaluator {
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
    misconception: isCorrect ? 'none' : 'Reasoning gap',
    response_type: isCorrect ? 'summary' : 'hint',
    tutor_message: isCorrect ? 'Correct complete trace.' : 'Hint: check midpoint.',
    understanding_label: null,
    next_step: null,
    ...overrides,
  });
}

describe('Official Problem Statement Regression Tests (Internal Self-Testing)', () => {
  describe('A. Algorithm Test Cases (6 Official Examples)', () => {
    const cases: [number[], number, number][] = [
      [[3, 8, 12, 17, 23, 31, 38, 42, 56], 31, 5],
      [[2, 5, 9, 14, 18, 21, 27], 2, 0],
      [[2, 5, 9, 14, 18, 21, 27], 27, 6],
      [[1, 4, 7, 10, 13], 6, -1],
      [[], 9, -1],
      [[8], 8, 0],
    ];

    it('computeBinarySearchTrace and JS/Python templates match all 6 expected indices', () => {
      const jsTpl = BINARY_SEARCH_TEMPLATES.find((t) => t.language === 'javascript')!;
      const jsFn = new Function(`${jsTpl.code}; return binarySearch;`)() as (
        arr: number[],
        target: number,
      ) => number;

      const pyTpl = BINARY_SEARCH_TEMPLATES.find((t) => t.language === 'python')!;

      for (const [arr, target, expected] of cases) {
        expect(computeBinarySearchTrace(arr, target).foundIndex).toBe(expected);
        expect(jsFn([...arr], target)).toBe(expected);
      }

      const pyScript = `${pyTpl.code}
cases = ${JSON.stringify(cases)}
for arr, target, expected in cases:
    assert binary_search(arr, target) == expected
print("ALL_6_OK")
`;
      const out = execFileSync('python3', ['-c', pyScript], { encoding: 'utf8' }).trim();
      expect(out).toBe('ALL_6_OK');
    });
  });

  describe('B. Tutor Classification Regression Cases', () => {
    it('Case 1: Fully correct answer -> Demonstrated Understanding & summary', async () => {
      const res = (await handleEvaluate(
        {
          mode: 'official',
          runToken: null,
          submissionId: 'reg-c1',
          learnerMessage:
            'low=0, high=8. Iter 1: mid=4 (23 < 31 -> low=5). Iter 2: mid=6 (38 > 31 -> high=5). Iter 3: mid=5 (31 == 31). Found at index 5, 3 middle elements inspected.',
        },
        makeEvalAI({ classification: 'correct' }),
      )).body as EvaluateResponse;

      expect(res.tutorResponse.classification).toBe('correct');
      expect(res.tutorResponse.responseType).toBe('summary');
      expect(res.runState.understandingLabel).toBe('Demonstrated Understanding');
    });

    it('Case 2: Partially correct answer -> partial treated as incorrect, hint without solution', async () => {
      const res = (await handleEvaluate(
        {
          mode: 'official',
          runToken: null,
          submissionId: 'reg-c2',
          learnerMessage:
            'The first mid is 4 and the value is 23. Since 31 is bigger I go right. It ends at index 5.',
        },
        makeEvalAI({
          classification: 'partial',
          misconception: 'Missing boundary updates and remaining iterations',
          response_type: 'hint',
          tutor_message: 'You found the first midpoint! How should `low` update next, and what is the next midpoint?',
        }),
      )).body as EvaluateResponse;

      expect(res.tutorResponse.classification).toBe('partial');
      expect(res.tutorResponse.responseType).toBe('hint');
      expect(res.runState.runStatus).toBe('active');
      expect(res.runState.solutionRevealed).toBe(false);
    });

    it('Case 3: Sequential-search misconception -> incorrect, Hint 1, no solution reveal', async () => {
      const res = (await handleEvaluate(
        {
          mode: 'official',
          runToken: null,
          submissionId: 'reg-c3',
          learnerMessage:
            'Binary Search checks 3, 8, 12, 17, 23 and 31 one by one, so 6 elements are inspected.',
        },
        makeEvalAI({
          classification: 'incorrect',
          misconception: 'Sequential linear scan instead of halving via midpoint',
          response_type: 'hint',
          tutor_message:
            'Binary Search does not check elements one by one. With low=0 and high=8, what is the first middle index?',
        }),
      )).body as EvaluateResponse;

      expect(res.tutorResponse.classification).toBe('incorrect');
      expect(res.tutorResponse.responseType).toBe('hint');
      expect(res.runState.hintCount).toBe(1);
      expect(res.runState.solutionRevealed).toBe(false);
    });
  });

  describe('C. Three-Turn Flow & Clarification/Empty/Show-Solution Enforcement', () => {
    it('enforces turn consumption on empty & off-topic, Turn-1-only clarification, and Turn-3 solution', async () => {
      const t1 = (await handleEvaluate(
        { mode: 'official', runToken: null, submissionId: 'f1', learnerMessage: '   ' },
        makeEvalAI({}),
      )).body as EvaluateResponse;
      expect(t1.runState.turnCount).toBe(1);
      expect(t1.runState.hintCount).toBe(0);

      const t2 = (await handleEvaluate(
        { mode: 'official', runToken: t1.runToken, submissionId: 'f2', learnerMessage: 'Nice weather' },
        makeEvalAI({ classification: 'off_topic', response_type: 'redirect' }),
      )).body as EvaluateResponse;
      expect(t2.runState.turnCount).toBe(2);
      expect(t2.runState.hintCount).toBe(0);

      const t3 = (await handleEvaluate(
        { mode: 'official', runToken: t2.runToken, submissionId: 'f3', learnerMessage: 'Still wrong' },
        makeEvalAI({ classification: 'incorrect' }),
      )).body as EvaluateResponse;
      expect(t3.runState.turnCount).toBe(3);
      expect(t3.runState.runStatus).toBe('completed');
      expect(t3.runState.understandingLabel).toBe('Getting Started');
      expect(t3.runState.solutionRevealed).toBe(true);
    });

    it('Show Solution ends run immediately with Getting Started', async () => {
      const sol = (await handleSolutionReveal({
        mode: 'official',
        runToken: null,
        submissionId: 'reg-sol-1',
      })).body as EvaluateResponse;
      expect(sol.runState.runStatus).toBe('completed');
      expect(sol.runState.understandingLabel).toBe('Getting Started');
      expect(sol.runState.solutionRevealed).toBe(true);
    });
  });
});
