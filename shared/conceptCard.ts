export const OFFICIAL_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56] as const;
export const OFFICIAL_TARGET = 31;

export interface TraceIteration {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  arrayMid: number;
  decision: string;
}

export const OFFICIAL_REFERENCE_TRACE: readonly TraceIteration[] = [
  {
    iteration: 1,
    low: 0,
    high: 8,
    mid: 4,
    arrayMid: 23,
    decision: 'Target greater; low = 5',
  },
  {
    iteration: 2,
    low: 5,
    high: 8,
    mid: 6,
    arrayMid: 38,
    decision: 'Target smaller; high = 5',
  },
  {
    iteration: 3,
    low: 5,
    high: 5,
    mid: 5,
    arrayMid: 31,
    decision: 'Target found',
  },
] as const;

export const OFFICIAL_FINAL_SUMMARY = {
  target: 31,
  index: 5,
  middleElementsInspected: 3,
  searchSuccessful: 'Yes',
} as const;

export const OFFICIAL_CONCEPT_CARD = {
  title: 'Concept Card: Binary Search',
  learningObjectives: [
    'Explain Binary Search on a sorted array.',
    'Trace changes to search boundaries.',
    'Calculate the middle index.',
    "Identify the target element's position.",
  ],
  whatIsBinarySearch: [
    'Binary Search is an efficient searching algorithm used to find an element in a sorted collection.',
    'Instead of checking every element individually, it repeatedly divides the search range into two halves.',
  ],
  howItWorksIntro: 'For an ascending sorted array:',
  howItWorksSteps: [
    'Initialize `low` to the first index and `high` to the last index.',
    'Calculate: `mid = floor((low + high) / 2)`',
    'Compare the middle element with the target.',
    'Repeat while `low <= high`.',
    'If `low > high`, the target is not present.',
  ],
  comparisonRules: [
    'If equal, the target is found.',
    'If the middle element is smaller, update `low = mid + 1`.',
    'If the middle element is greater, update `high = mid - 1`.',
  ],
  importantPoints: [
    'Input must be sorted in ascending order.',
    'Array indexing starts at zero.',
    'Each iteration eliminates approximately half the remaining search range.',
    'Time complexity: `O(log n)`.',
    'Auxiliary space for iterative Binary Search: `O(1)`.',
    'The official exercise assumes distinct array elements.',
  ],
  learnerMustExplain: [
    'Initial `low` and `high`.',
    'Middle index and corresponding array element in every iteration.',
    'Boundary updates after each comparison.',
    'Final target index.',
    'Number of middle elements inspected.',
  ],
} as const;
