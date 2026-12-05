import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { OFFICIAL_ARRAY, OFFICIAL_TARGET } from '../shared/conceptCard.js';
import type { EvaluateResponse, TutorAIOutput } from '../shared/types.js';
import type { AIEvaluator } from './geminiClient.js';
import {
  BINARY_SEARCH_TEMPLATES,
  getUnlockedSolutionTemplates,
} from './solutionTemplates.js';
import { handleEvaluate, handleSolutionReveal } from './tutorEngine.js';

function makeAI(overrides: Partial<TutorAIOutput>): TutorAIOutput {
  return {
    classification: 'incorrect',
    reasoning_evaluation: {
      initial_boundaries: 'correct',
      mid_calculation: 'incorrect',
      comparison_logic: 'missing',
      boundary_updates: 'missing',
      final_index: 'missing',
      inspection_count: 'missing',
    },
    misconception: 'Incorrect midpoint calculation',
    response_type: 'hint',
    tutor_message: 'Check your midpoint formula.',
    understanding_label: null,
    next_step: null,
    ...overrides,
  };
}

describe('Multi-Language Solution Viewer Templates & Unlock Enforcement', () => {
  it('provides all 5 predefined iterative Binary Search templates with safe midpoint', () => {
    const langs = BINARY_SEARCH_TEMPLATES.map((t) => t.language);
    expect(langs).toEqual(['python', 'java', 'cpp', 'c', 'javascript']);

    for (const tpl of BINARY_SEARCH_TEMPLATES) {
      expect(tpl.code).toContain('while');
      expect(tpl.code).toContain('high - low');
      expect(tpl.timeComplexity).toBe('O(log n)');
      expect(tpl.spaceComplexity).toBe('O(1)');
      expect(tpl.explanation.length).toBeGreaterThan(15);
    }
  });

  it('JavaScript template returns index 5 for target 31, -1 when absent, and -1 for empty array', () => {
    const jsTpl = BINARY_SEARCH_TEMPLATES.find((t) => t.language === 'javascript')!;
    const fn = new Function(`${jsTpl.code}; return binarySearch;`)() as (
      arr: number[],
      target: number,
    ) => number;

    expect(fn([...OFFICIAL_ARRAY], OFFICIAL_TARGET)).toBe(5);
    expect(fn([...OFFICIAL_ARRAY], 25)).toBe(-1);
    expect(fn([], OFFICIAL_TARGET)).toBe(-1);
  });

  it('Python template returns index 5 for target 31, -1 when absent, and -1 for empty array', () => {
    const pyTpl = BINARY_SEARCH_TEMPLATES.find((t) => t.language === 'python')!;
    const script = `${pyTpl.code}
import json
assert binary_search([3, 8, 12, 17, 23, 31, 38, 42, 56], 31) == 5
assert binary_search([3, 8, 12, 17, 23, 31, 38, 42, 56], 25) == -1
assert binary_search([], 31) == -1
print("OK")
`;
    const out = execFileSync('python3', ['-c', script], { encoding: 'utf8' }).trim();
    expect(out).toBe('OK');
  });

  it('remains locked during active session and unlocks only on completion or Show Solution', async () => {
    expect(getUnlockedSolutionTemplates('active')).toBeUndefined();
    expect(getUnlockedSolutionTemplates('completed')).toHaveLength(5);

    const mockHintAI: AIEvaluator = async () => makeAI({ classification: 'incorrect' });
    const activeTurn = (await handleEvaluate(
      { runToken: null, submissionId: 'lock-1', learnerMessage: 'Wrong guess' },
      mockHintAI,
    )).body as EvaluateResponse;

    expect(activeTurn.runState.runStatus).toBe('active');
    expect(activeTurn.solutionTemplates).toBeUndefined();

    // Completing on Turn 2 unlocks templates
    const mockCorrectAI: AIEvaluator = async () =>
      makeAI({
        classification: 'correct',
        reasoning_evaluation: {
          initial_boundaries: 'correct',
          mid_calculation: 'correct',
          comparison_logic: 'correct',
          boundary_updates: 'correct',
          final_index: 'correct',
          inspection_count: 'correct',
        },
        misconception: 'none',
        response_type: 'summary',
        tutor_message: 'Great work!',
      });

    const completedTurn = (await handleEvaluate(
      {
        runToken: activeTurn.runToken,
        submissionId: 'lock-2',
        learnerMessage: 'Complete trace',
      },
      mockCorrectAI,
    )).body as EvaluateResponse;

    expect(completedTurn.runState.runStatus).toBe('completed');
    expect(completedTurn.solutionTemplates).toHaveLength(5);

    // Show Solution also unlocks templates
    const solTurn = (await handleSolutionReveal({
      runToken: null,
      submissionId: 'lock-sol-1',
    })).body as EvaluateResponse;

    expect(solTurn.runState.runStatus).toBe('completed');
    expect(solTurn.solutionTemplates).toHaveLength(5);
  });
});
