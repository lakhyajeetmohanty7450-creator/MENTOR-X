import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  computeBinarySearchTrace,
  validateCustomPracticeInput,
} from '../shared/customPractice.js';
import type { EvaluateResponse, TutorAIOutput } from '../shared/types.js';
import { AdaptiveTraceVisualizer } from '../src/components/AdaptiveTraceVisualizer.js';
import type { AIEvaluator } from './geminiClient.js';
import { handleEvaluate, handleSolutionReveal } from './tutorEngine.js';

function makeAI(overrides: Partial<TutorAIOutput>): TutorAIOutput {
  const isCorrect = overrides.classification === 'correct';
  return {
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
    misconception: isCorrect ? 'none' : 'Incorrect boundary update',
    response_type: isCorrect ? 'summary' : 'hint',
    tutor_message: isCorrect ? 'Well done!' : 'Check your boundary update.',
    understanding_label: null,
    next_step: null,
    ...overrides,
  };
}

const mockIncorrectAI: AIEvaluator = async () => makeAI({ classification: 'incorrect' });
const mockCorrectAI: AIEvaluator = async () => makeAI({ classification: 'correct' });

describe('Separate Custom Binary Search Practice Mode', () => {
  it('validates valid custom arrays, duplicates, and rejects empty, unsorted, oversized, or malformed inputs', () => {
    const valid = validateCustomPracticeInput('2, 5, 9, 14, 18, 21, 27', '21');
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.exercise.array).toEqual([2, 5, 9, 14, 18, 21, 27]);
      expect(valid.exercise.target).toBe(21);
    }

    const dup = validateCustomPracticeInput('2, 5, 5, 9', '5');
    expect(dup.ok).toBe(true);

    expect(validateCustomPracticeInput('', '5').ok).toBe(false);
    expect(validateCustomPracticeInput('10, 3, 20', '3').ok).toBe(false);
    expect(validateCustomPracticeInput('1, abc, 3', '3').ok).toBe(false);
    expect(validateCustomPracticeInput('1, 2.5, 3', '2').ok).toBe(false);
    expect(validateCustomPracticeInput('1, 2, 3', 'xyz').ok).toBe(false);
    expect(
      validateCustomPracticeInput(
        Array.from({ length: 31 }, (_, i) => i + 1).join(','),
        '5',
      ).ok,
    ).toBe(false);
  });

  it('rejects invalid custom input on the backend', async () => {
    const res = await handleEvaluate(
      {
        mode: 'custom',
        customExerciseInput: { arrayInput: '10, 2, 5', targetInput: '5' },
        runToken: null,
        submissionId: 'cust-bad-1',
        learnerMessage: 'Hello',
      },
      mockCorrectAI,
    );
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it('handles target not found (-1) and unlocks 5-language templates only after completion', async () => {
    const active = (await handleEvaluate(
      {
        mode: 'custom',
        customExerciseInput: { arrayInput: '1, 4, 7, 10, 13', targetInput: '6' },
        runToken: null,
        submissionId: 'cust-nf-1',
        learnerMessage: 'mid=2 (7), update low=3',
      },
      mockIncorrectAI,
    )).body as EvaluateResponse;

    expect(active.runState.mode).toBe('custom');
    expect(active.runState.runStatus).toBe('active');
    expect(active.solutionTemplates).toBeUndefined();

    const sol = (await handleSolutionReveal({
      mode: 'custom',
      runToken: active.runToken,
      submissionId: 'cust-nf-sol',
    })).body as EvaluateResponse;

    expect(sol.runState.runStatus).toBe('completed');
    expect(sol.tutorResponse.tutorMessage).toContain('returns -1');
    expect(sol.solutionTemplates).toHaveLength(5);
  });

  it('rejects cross-mode token reuse (official token in custom mode and vice versa)', async () => {
    const officialTurn = (await handleEvaluate(
      {
        mode: 'official',
        runToken: null,
        submissionId: 'off-1',
        learnerMessage: 'Wrong',
      },
      mockIncorrectAI,
    )).body as EvaluateResponse;

    const crossToCustom = await handleEvaluate(
      {
        mode: 'custom',
        runToken: officialTurn.runToken,
        submissionId: 'cross-1',
        learnerMessage: 'Try custom',
      },
      mockCorrectAI,
    );
    expect(crossToCustom.status).toBe(400);
    expect(crossToCustom.body.ok).toBe(false);
    if (!crossToCustom.body.ok) {
      expect(crossToCustom.body.code).toBe('INVALID_RUN_TOKEN');
    }

    const customTurn = (await handleEvaluate(
      {
        mode: 'custom',
        customExerciseInput: { arrayInput: '2, 5, 9', targetInput: '9' },
        runToken: null,
        submissionId: 'cust-1',
        learnerMessage: 'Wrong',
      },
      mockIncorrectAI,
    )).body as EvaluateResponse;

    const crossToOfficial = await handleEvaluate(
      {
        mode: 'official',
        runToken: customTurn.runToken,
        submissionId: 'cross-2',
        learnerMessage: 'Try official',
      },
      mockCorrectAI,
    );
    expect(crossToOfficial.status).toBe(400);
    expect(crossToOfficial.body.ok).toBe(false);
    if (!crossToOfficial.body.ok) {
      expect(crossToOfficial.body.code).toBe('INVALID_RUN_TOKEN');
    }
  });

  it('renders AdaptiveTraceVisualizer dynamically for custom array and target without premature reveal', () => {
    const trace = computeBinarySearchTrace([2, 5, 9, 14, 18, 21, 27], 27);
    expect(trace.foundIndex).toBe(6);

    const htmlStep1 = renderToStaticMarkup(
      createElement(AdaptiveTraceVisualizer, {
        revealedTraceStep: 1,
        runStatus: 'active',
        array: [2, 5, 9, 14, 18, 21, 27],
        target: 27,
      }),
    );
    expect(htmlStep1).toContain('27');
    expect(htmlStep1).toContain('Index 3, value 14, mid, in search range');
    expect(htmlStep1).not.toContain('Index 6<');
  });
});
