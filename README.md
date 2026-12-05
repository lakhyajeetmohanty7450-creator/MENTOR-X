# MENTOR-X

### The AI Learning Companion --- Teach, Don't Tell.

MENTOR-X is an AI-powered Socratic learning companion designed to help
students understand concepts through guided reasoning instead of simply
receiving answers. It combines a structured learning reference, an AI
tutor, and a step-by-step visualizer in one focused learning experience.

> **Core idea:** Teach the learner how to think through a problem. Don't
> just tell them the answer.

------------------------------------------------------------------------

## Product Preview

MENTOR-X brings together three connected learning areas:

  -----------------------------------------------------------------------
  Concept Card            Socratic Tutor          Search Visualizer
  ----------------------- ----------------------- -----------------------
  Keeps the official      Guides the learner with Makes each Binary
  learning material and   progressive hints,      Search iteration
  exercise visible.       feedback, and           visible, including
                          misconception           boundaries, midpoint,
                          detection.              comparison, and update.

  -----------------------------------------------------------------------

### Concept Card

The learner sees the supplied exercise, target value, response
requirements, and learning objectives.

![MENTOR-X Concept Card](docs/screenshots/concept-card.jpg)

### Socratic Tutor

The tutor evaluates the learner's reasoning, identifies gaps, and guides
the learner within a limited number of turns and hints.

![MENTOR-X Socratic Tutor](docs/screenshots/socratic-tutor.jpg)

### Step-by-step Search Visualizer

The visualizer displays the array, current midpoint, comparison, search
trace, inspected elements, and final target position.

![MENTOR-X Search Visualizer](docs/screenshots/search-visualizer.jpg)

### Understanding Summary

At the end of a run, the learner receives an understanding label,
evidence from the session, and one recommended next step.

![MENTOR-X Understanding
Summary](docs/screenshots/understanding-summary.jpg)

------------------------------------------------------------------------

## The Learning Flow

1.  **Review the concept.** The learner reads the Binary Search
    reference and the official exercise.
2.  **Explain the reasoning.** The learner submits an explanation of the
    search boundaries, midpoint calculations, comparisons, and final
    result.
3.  **Receive Socratic guidance.** The AI evaluates the response,
    detects misconceptions, and provides progressive hints within the
    session limits.
4.  **Inspect the trace.** The visualizer shows the algorithm's state at
    each iteration.
5.  **Review the outcome.** The learner receives evidence, an
    understanding label, and a recommended next step.

The current challenge flow is intentionally constrained to the supplied
Binary Search exercise rather than generating unrelated questions.

## Example Exercise

**Array:** `[3, 8, 12, 17, 23, 31, 38, 42, 56]`\
**Target:** `31`

Expected Binary Search trace:

    Iteration   Low   High   Mid   Value Correct update
  ----------- ----- ------ ----- ------- -----------------------------------
            1     0      8     4      23 Target is greater; set `low = 5`
            2     5      8     6      38 Target is smaller; set `high = 5`
            3     5      5     5      31 Target found

**Result:** Target `31` is at index `5`, after inspecting 3 middle
elements.

## Key Features

-   **Socratic AI tutoring:** Encourages reasoning instead of
    immediately giving away the answer.
-   **Progressive hints:** Provides limited, staged guidance.
-   **Misconception detection:** Identifies incorrect reasoning, such as
    updating the wrong search boundary.
-   **Interactive trace visualization:** Shows low, high, mid, compared
    value, and the update at every step.
-   **Structured learning summary:** Reports the outcome with evidence
    and a next-step recommendation.
-   **Controlled learning session:** Enforces a maximum of 3 learner
    turns and 2 progressive hints.
-   **Show Solution path:** Provides the worked solution when requested
    or when the allowed attempts are exhausted.

## Understanding Labels

  -----------------------------------------------------------------------
  Label                               Meaning
  ----------------------------------- -----------------------------------
  **Demonstrated Understanding**      The learner reaches the correct
                                      answer before using hints.

  **Developing**                      The learner reaches the correct
                                      answer after receiving hints.

  **Getting Started**                 The worked solution is needed to
                                      complete the learning run.
  -----------------------------------------------------------------------

## Technology

The project uses a client--server architecture with a serverless
backend.

  Layer               Technology / Responsibility
  ------------------- ----------------------------------
  Frontend            React, TypeScript, Vite
  Backend             Node.js serverless API endpoints
  AI                  Google Gemini API
  Input validation    Zod
  Session integrity   HMAC-signed run tokens
  Deployment target   Vercel

### High-level architecture

``` text
Learner
  |
  v
React + TypeScript Frontend
  |  Concept Card / Tutor / Visualizer
  v
Serverless API (Node.js)
  |  Request handling / session rules
  v
Validation & Security
  |  Zod / HMAC / server-side secrets
  v
Google Gemini API
  |
  v
Structured tutoring response
  |
  v
Tutor UI + Search Visualizer + Summary
```

## Security and Reliability

-   The Gemini API key is kept on the server and must not be exposed in
    frontend code.
-   Request data is validated before it is used by the tutoring flow.
-   Run state uses signed tokens to help protect session integrity.
-   Environment files containing secrets should remain excluded from
    version control.
-   The application includes automated tests, type checking, and a
    production build step.

**Deployment note:** Configure the required environment variables in the
deployment platform. Never commit `.env` or publish API keys.

## Getting Started

These instructions assume the repository contains the frontend,
serverless API, and package scripts described by the project.

### 1. Clone the repository

``` bash
git clone <YOUR_PUBLIC_GITHUB_REPOSITORY_URL>
cd <YOUR_REPOSITORY_DIRECTORY>
```

### 2. Install dependencies

``` bash
npm install
```

### 3. Configure environment variables

Create a local `.env` file in the location expected by the application.
Use the project's `.env.example` as the source of truth.

Typical variables used by the application:

``` env
GEMINI_API_KEY=your_gemini_api_key
RUN_STATE_SECRET=your_random_secret_of_at_least_32_bytes
GEMINI_MODEL=gemini-3.5-flash-lite
```

Do not paste real credentials into this README, commit them to Git, or
expose them in screenshots.

### 4. Run locally

``` bash
npm run dev
```

Open the local URL printed by Vite in your terminal.

### 5. Verify before deployment

Run the scripts available in `package.json`. In the current development
workflow, the checks include:

``` bash
npm test
npm run typecheck
npm run build
```

If a script name differs in the repository, use the exact script listed
in `package.json`.

## Deployment

The project is designed for deployment on Vercel.

1.  Push the project to a public GitHub repository.
2.  Import the repository into Vercel.
3.  Add the required environment variables in Vercel Project Settings.
4.  Set `GEMINI_MODEL` to the model configured and tested for the
    deployment.
5.  Deploy and verify the live application, including a complete
    tutoring run.

Do not mark the project as deployed until the public URL has been
tested.

## Project Scope

The current hackathon MVP focuses on the official Binary Search concept
and exercise. It is deliberately scoped to demonstrate the learning
experience end to end: concept reference, learner explanation, AI
feedback, trace visualization, and outcome summary.

The screenshots in this README show the current interface. Features and
deployment status should be updated as the implementation changes.

## Testing

The development report recorded 17 automated tests passing, along with
successful type checking and production build checks. Re-run these
checks against the latest commit before submitting or releasing the
project.

## Roadmap

-   [x] Concept Card and fixed Binary Search exercise
-   [x] Socratic tutoring flow with bounded turns and hints
-   [x] Search trace visualization
-   [x] Understanding summary and next-step recommendation
-   [x] Server-side AI integration and request validation
-   [x] Complete final cross-device and accessibility review
-   [x] Verify production deployment and public demo URL
-   [x] Finalize hackathon demo script and submission details

## Contributing

Contributions should preserve the project's central learning principle:
guide the learner's reasoning rather than replacing it with an answer.
Before proposing changes, review the challenge scope and existing
session rules.

## License

No license has been specified yet. Unless a license is added to this
repository, all rights remain with the project owner and reuse is not
automatically permitted.

------------------------------------------------------------------------

**MENTOR-X --- Teach, Don't Tell.**
