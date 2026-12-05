import type { SolutionTemplate } from '../shared/types.js';

export const BINARY_SEARCH_TEMPLATES: readonly SolutionTemplate[] = [
  {
    language: 'python',
    label: 'Python',
    code: `def binary_search(arr, target):
    if not arr:
        return -1

    low = 0
    high = len(arr) - 1

    while low <= high:
        mid = low + (high - low) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid + 1
        else:
            high = mid - 1

    return -1`,
    explanation:
      'Uses integer division (`//`) with `low + (high - low) // 2` and narrows `[low, high]` until `target` is found or the range is empty.',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
  },
  {
    language: 'java',
    label: 'Java',
    code: `public class BinarySearch {
    public static int binarySearch(int[] arr, int target) {
        if (arr == null || arr.length == 0) {
            return -1;
        }

        int low = 0;
        int high = arr.length - 1;

        while (low <= high) {
            int mid = low + (high - low) / 2;
            if (arr[mid] == target) {
                return mid;
            } else if (arr[mid] < target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }

        return -1;
    }
}`,
    explanation:
      'Uses `low + (high - low) / 2` to prevent 32-bit integer overflow and handles `null` or empty arrays before entering the `low <= high` loop.',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
  },
  {
    language: 'cpp',
    label: 'C++',
    code: `#include <vector>

int binarySearch(const std::vector<int>& arr, int target) {
    if (arr.empty()) {
        return -1;
    }

    int low = 0;
    int high = static_cast<int>(arr.size()) - 1;

    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (arr[mid] == target) {
            return mid;
        } else if (arr[mid] < target) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    return -1;
}`,
    explanation:
      'Checks `arr.empty()`, safely casts `arr.size()` to signed `int` for `high`, and computes `low + (high - low) / 2` to avoid overflow.',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
  },
  {
    language: 'c',
    label: 'C',
    code: `int binarySearch(const int arr[], int n, int target) {
    if (arr == 0 || n <= 0) {
        return -1;
    }

    int low = 0;
    int high = n - 1;

    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (arr[mid] == target) {
            return mid;
        } else if (arr[mid] < target) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    return -1;
}`,
    explanation:
      'Guards against `NULL` pointers and `n <= 0`, then iteratively halves `[low, high]` using overflow-safe midpoint arithmetic.',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
  },
  {
    language: 'javascript',
    label: 'JavaScript',
    code: `function binarySearch(arr, target) {
  if (!Array.isArray(arr) || arr.length === 0) {
    return -1;
  }

  let low = 0;
  let high = arr.length - 1;

  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    if (arr[mid] === target) {
      return mid;
    } else if (arr[mid] < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return -1;
}`,
    explanation:
      'Validates non-empty array input and uses `low + Math.floor((high - low) / 2)` for exact integer midpoint indexing.',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
  },
] as const;

export function getUnlockedSolutionTemplates(runStatus: 'active' | 'completed') {
  if (runStatus !== 'completed') {
    return undefined;
  }
  return BINARY_SEARCH_TEMPLATES.map((t) => ({ ...t }));
}
