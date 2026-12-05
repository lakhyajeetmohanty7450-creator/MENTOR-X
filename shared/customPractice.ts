import type { TraceIteration } from './conceptCard.js';

export interface CustomExercise {
  array: number[];
  target: number;
}

export interface CustomValidationResult {
  ok: true;
  exercise: CustomExercise;
}

export interface CustomValidationError {
  ok: false;
  error: string;
}

const STRICT_INT_REGEX = /^-?\d+$/;

export function validateCustomPracticeInput(
  arrayInput: string,
  targetInput: string | number,
): CustomValidationResult | CustomValidationError {
  if (typeof arrayInput !== 'string' || arrayInput.trim().length === 0) {
    return { ok: false, error: 'Please enter a comma-separated list of 1 to 30 integers.' };
  }

  const rawParts = arrayInput.split(',');
  if (rawParts.length < 1 || rawParts.length > 30) {
    return { ok: false, error: 'Array must contain between 1 and 30 integers.' };
  }

  const parsedArray: number[] = [];
  for (let i = 0; i < rawParts.length; i++) {
    const token = rawParts[i].trim();
    if (!token || !STRICT_INT_REGEX.test(token)) {
      return {
        ok: false,
        error: `Invalid integer at position ${i + 1}: "${rawParts[i].trim() || '(empty)'}".`,
      };
    }
    const num = Number(token);
    if (!Number.isSafeInteger(num)) {
      return { ok: false, error: `Integer at position ${i + 1} is out of safe range.` };
    }
    if (i > 0 && num < parsedArray[i - 1]) {
      return {
        ok: false,
        error: `Array must be sorted in ascending order (${num} appears after ${parsedArray[i - 1]}).`,
      };
    }
    parsedArray.push(num);
  }

  let parsedTarget: number;
  if (typeof targetInput === 'number') {
    if (!Number.isSafeInteger(targetInput)) {
      return { ok: false, error: 'Target must be a valid integer.' };
    }
    parsedTarget = targetInput;
  } else if (typeof targetInput === 'string') {
    const trimmedTarget = targetInput.trim();
    if (!trimmedTarget || !STRICT_INT_REGEX.test(trimmedTarget)) {
      return { ok: false, error: 'Target must be a valid integer.' };
    }
    parsedTarget = Number(trimmedTarget);
    if (!Number.isSafeInteger(parsedTarget)) {
      return { ok: false, error: 'Target integer is out of safe range.' };
    }
  } else {
    return { ok: false, error: 'Target must be a valid integer.' };
  }

  return {
    ok: true,
    exercise: {
      array: parsedArray,
      target: parsedTarget,
    },
  };
}

export interface ComputedBinarySearchTrace {
  iterations: TraceIteration[];
  foundIndex: number;
  middleElementsInspected: number;
}

export function computeBinarySearchTrace(
  array: readonly number[],
  target: number,
): ComputedBinarySearchTrace {
  if (array.length === 0) {
    return { iterations: [], foundIndex: -1, middleElementsInspected: 0 };
  }

  const iterations: TraceIteration[] = [];
  let low = 0;
  let high = array.length - 1;
  let step = 1;

  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    const val = array[mid];

    if (val === target) {
      iterations.push({
        iteration: step,
        low,
        high,
        mid,
        arrayMid: val,
        decision: 'Target found',
      });
      return {
        iterations,
        foundIndex: mid,
        middleElementsInspected: iterations.length,
      };
    }

    if (val < target) {
      const nextLow = mid + 1;
      iterations.push({
        iteration: step,
        low,
        high,
        mid,
        arrayMid: val,
        decision: `Target greater; low = ${nextLow}`,
      });
      low = nextLow;
    } else {
      const nextHigh = mid - 1;
      iterations.push({
        iteration: step,
        low,
        high,
        mid,
        arrayMid: val,
        decision: `Target smaller; high = ${nextHigh}`,
      });
      high = nextHigh;
    }
    step += 1;
  }

  return {
    iterations,
    foundIndex: -1,
    middleElementsInspected: iterations.length,
  };
}
