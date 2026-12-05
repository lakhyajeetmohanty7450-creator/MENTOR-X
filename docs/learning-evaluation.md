# MENTOR-X Learning Evaluation Design

## 1. Purpose

This document describes the privacy-conscious pre/post learning evaluation implemented in Phase 4 to measure whether learners understand Binary Search better after using MENTOR-X.

---

## 2. Assessment Design

- **Pre-Assessment** (`[4, 9, 15, 22, 30, 41, 53]`, target `41`): Establishes baseline reasoning before Socratic tutoring.
- **Post-Assessment** (`[5, 11, 16, 24, 33, 45, 58, 70]`, target `16`): Uses a distinct even-length array and leftward boundary update (`high = mid - 1`) to measure transfer of reasoning rather than memorization of the official exercise (`[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`).
- **Official Concept Card**: Kept completely immutable and separate.

---

## 3. Six Evaluated Learning Objectives

1. **Initial boundaries** (`initial_boundaries`): Zero-based `low = 0` and `high = n - 1`.
2. **Midpoint calculation** (`mid_calculation`): `mid = floor((low + high) / 2)`.
3. **Comparison logic** (`comparison_logic`): Half-elimination based on `Array[mid]` vs `target`.
4. **Boundary updates** (`boundary_updates`): `low = mid + 1` vs `high = mid - 1`.
5. **Final target index** (`final_index`): Identifying the exact 0-based index of the target.
6. **Sorted-array rationale** (`sorted_rationale`): Explaining why monotonic ascending order makes half-elimination valid.

---

## 4. Scoring Methodology & Metrics Collected

- **Server-side deterministic scoring** in `server/learningEvaluation.ts` via `POST /api/assessment/evaluate`:
  - `preScore` (`0–6`), `postScore` (`0–6`)
  - `learningGain = postScore - preScore`
  - `normalizedGain = (postScore - preScore) / (6 - preScore)` (when `preScore < 6`)
  - Per-objective boolean breakdown (`objectiveResults`)
  - Official session context (`hintsUsed`, `misconceptionsDetected`, `misconceptionsCorrected`, `sessionCompleted`)
  - `completionTimeSeconds` (client-timed, validated `0..3600` seconds on server)
- **No arbitrary mastery percentages** are invented.

---

## 5. Privacy & Security Approach

- **No database & no PII**: No names, emails, or student IDs are collected.
- **No raw answer storage**: Responses are scored in memory and discarded immediately; only non-PII summary counts are returned.
- **Answer keys stay server-side**: `GET /api/assessment/evaluate` returns only prompts and option labels; `correctOptionId` never leaves the server.
- **Strict Zod validation**: `EvaluateAssessmentRequestSchema` rejects unknown fields, invalid option IDs, and out-of-range durations.

---

## 6. Synthetic Test Cases

Automated tests in `server/learningEvaluation.test.ts` use **synthetic learner cases** (not real student data) to verify:
- Full 6/6 mastery scoring.
- Incomplete / missing-step scoring.
- Pre/post `learningGain` and `normalizedGain` calculation.
- Rejection of invalid/PII inputs.
- Absence of `correctOptionId` and official exercise repetition in public questions.

---

## 7. Limitations & Real-Learner Evidence Needed

- **No real-learner data yet**: Automated tests verify scoring logic on synthetic inputs only; they do **not** prove educational efficacy.
- **Evidence still needed**: To claim real-world learning gains, MENTOR-X must be evaluated with consenting real learners completing both the pre-assessment, the 3-turn Socratic Official session, and the post-assessment, comparing pre-to-post scores and misconception resolution rates across a cohort.
