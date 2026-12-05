# MENTOR-X Learning Evaluation Design

## 1. Purpose

This document describes the trusted, privacy-conscious pre/post learning evaluation implemented in Phase 4 to measure whether learners understand Binary Search better after using MENTOR-X.

---

## 2. Trusted Evaluation Session Architecture

To prevent client-side tampering or metric forgery, the complete learning journey is linked and verified server-side:

1. **Pre-Assessment (`POST /api/assessment/evaluate`, `phase: "pre"`)**:
   - Scored deterministically on the server.
   - Generates a unique `evalSessionId` and stores `{ evalSessionId, preScore, preSubmitted: true, postSubmitted: false, linkedRunId: null, expiresAt }` in the shared `SessionStore` (Upstash Redis in production, `InMemorySessionStore` in local dev/tests) with a **2-hour TTL**.
   - Returns an HMAC-SHA256 signed `evaluationToken` to the browser.
2. **Official Learning Mode Session**:
   - Remains strictly 3 turns, 2 hints, and 1 Turn-1 neutral clarification with the immutable official Binary Search exercise (`[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`).
3. **Post-Assessment (`POST /api/assessment/evaluate`, `phase: "post"`)**:
   - Requires both a valid, unexpired `evaluationToken` and a valid, completed Official `runToken`.
   - Rejects forged `preScore` or client-supplied session metrics via strict Zod schema (`.strict()`).
   - Verifies server-side `SessionStore` progress (`runStatus === 'completed'`), claims `runId` atomically (`claimRunForEval`), and atomically claims/updates the evaluation session (`claimPostAssessment` via Redis Lua `EVAL`) so concurrent or duplicate post-assessment submissions cannot both succeed.
   - Derives `hintsUsed`, `misconceptionsDetected`, `completedWithoutSolution`, and `sessionCompleted` exclusively from the verified `runState` (never assuming detected misconceptions were corrected), and computes `learningGain = postScore - storedPreScore`.
   - `completionTimeSeconds` is **approximate client-reported timing** (bounded `0..3600`s) and is not a trusted server measurement.

---

## 3. Assessment Design & Six Learning Objectives

- **Pre-Assessment** (`[4, 9, 15, 22, 30, 41, 53]`, target `41`) and **Post-Assessment** (`[5, 11, 16, 24, 33, 45, 58, 70]`, target `16`) use distinct arrays and reasoning-oriented distractors to test transfer rather than memorization of the official exercise:
  1. `initial_boundaries` — Zero-based `low = 0` and `high = n - 1`.
  2. `mid_calculation` — `mid = floor((low + high) / 2)` on sub-ranges.
  3. `comparison_logic` — Why half-elimination is valid based on `Array[mid]` vs `target`.
  4. `boundary_updates` — Updating `low = mid + 1` or `high = mid - 1`.
  5. `final_index` — Multi-step trace to the final 0-based index.
  6. `sorted_rationale` — Why monotonic ascending order guarantees correctness.

---

## 4. Privacy & Data Retention Policy

- **No PII**: No names, emails, or user accounts are collected.
- **No raw answer storage**: Individual multiple-choice selections are scored in memory and discarded immediately.
- **Retention**: Only anonymous evaluation session records (`evalSessionId`, `preScore`, `preSubmitted`, `postSubmitted`, `linkedRunId`, `expiresAt`) and run progress are retained in `SessionStore` for **2 hours** (7,200 seconds) for replay/tamper protection, then expire automatically.
- **Answer keys stay server-side**: `GET /api/assessment/evaluate` strips `correctOptionId`.

---

## 5. Limitations & Evidence Still Needed

- **Multiple-choice scope**: A multiple-choice score measures objective trace reasoning and does **not** by itself prove full conceptual mastery (free-form Socratic explanation in Official Learning Mode complements it).
- **Synthetic tests only**: Automated tests in `server/learningEvaluation.test.ts` use **synthetic learner cases**; real-world educational efficacy requires testing with consenting real learners across pre-assessment, tutoring, and post-assessment.
