import { CheckCircle2, ClipboardCheck, ShieldCheck, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AssessmentPhase,
  AssessmentQuestionPublic,
  LearningEvaluationResult,
  LearningObjectiveId,
  PublicRunState,
} from '../../shared/types';

interface LearningEvaluationPanelProps {
  officialRunState: PublicRunState;
  preResult: LearningEvaluationResult | null;
  postResult: LearningEvaluationResult | null;
  onSaveResult: (phase: AssessmentPhase, result: LearningEvaluationResult) => void;
  onBackToLearn: () => void;
}

export function LearningEvaluationPanel({
  officialRunState,
  preResult,
  postResult,
  onSaveResult,
  onBackToLearn,
}: LearningEvaluationPanelProps) {
  const [phase, setPhase] = useState<AssessmentPhase>(
    preResult && officialRunState.runStatus === 'completed' ? 'post' : 'pre',
  );
  const [questions, setQuestions] = useState<AssessmentQuestionPublic[]>([]);
  const [answers, setAnswers] = useState<Partial<Record<LearningObjectiveId, string>>>({});
  const [startedAt, setStartedAt] = useState<number>(() => Date.now());
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingQuestions(true);
    setError(null);
    setAnswers({});
    setStartedAt(Date.now());

    fetch(`/api/assessment/evaluate?phase=${phase}`)
      .then((res) => res.json())
      .then((data: { ok: boolean; questions?: AssessmentQuestionPublic[] }) => {
        if (!active) return;
        if (data.ok && data.questions) {
          setQuestions(data.questions);
        } else {
          setError('Unable to load assessment questions.');
        }
      })
      .catch(() => {
        if (active) setError('Network error while loading assessment questions.');
      })
      .finally(() => {
        if (active) setLoadingQuestions(false);
      });

    return () => {
      active = false;
    };
  }, [phase]);

  const misconceptionsDetected = officialRunState.previousMisconceptions.length;
  const misconceptionsCorrected =
    officialRunState.runStatus === 'completed' && !officialRunState.solutionRevealed
      ? misconceptionsDetected
      : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const durationSeconds = Math.max(0, Math.round((Date.now() - startedAt) / 1000));

    try {
      const res = await fetch('/api/assessment/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phase,
          answers,
          durationSeconds,
          ...(phase === 'post' && preResult ? { preScore: preResult.score } : {}),
          sessionContext: {
            hintsUsed: officialRunState.hintCount,
            misconceptionsDetected,
            misconceptionsCorrected,
            sessionCompleted: officialRunState.runStatus === 'completed',
          },
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        evaluation?: LearningEvaluationResult;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.evaluation) {
        setError(data.error || 'Failed to evaluate assessment.');
        return;
      }
      onSaveResult(phase, data.evaluation);
    } catch {
      setError('Network error while submitting assessment.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeResult = phase === 'pre' ? preResult : postResult;

  return (
    <div className="mx-auto max-w-[920px] space-y-5 px-4 py-6 sm:px-6">
      <div className="rounded-[11px] border border-[#1e2235]/12 bg-white p-6 shadow-[0_8px_28px_rgba(30,34,53,0.05)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#5046e5]/22 bg-[#f4f4fb] text-[#5046e5]">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#5046e5]">
                LEARNING EVALUATION
              </div>
              <h1 className="text-[18px] font-semibold text-[#1e2235]">
                Pre &amp; Post Binary Search Assessment
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToLearn}
            className="rounded-[7px] border border-[#1e2235]/18 bg-white px-3 py-1.5 text-[12px] font-medium text-[#1e2235] hover:bg-[#f4f4fb]"
          >
            Back to Learn
          </button>
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.6] text-[#4b5169]">
          Measures understanding across all 6 Binary Search objectives using distinct
          practice arrays (not the official exercise) so reasoning transfer can be
          compared before and after tutoring.
        </p>

        {/* Privacy Notice */}
        <div className="mt-3 flex items-center gap-2 rounded-[8px] border border-[#1e2235]/12 bg-[#f4f4fb] px-3 py-2 text-[12px] text-[#4b5169]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#5046e5]" aria-hidden="true" />
          <span>
            Privacy-first: No names, emails, or raw assessment answers are stored on the
            server.
          </span>
        </div>

        {/* Phase Switcher */}
        <div
          role="tablist"
          aria-label="Assessment phase"
          className="mt-4 inline-flex rounded-[8px] border border-[#1e2235]/15 bg-[#f4f4fb] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={phase === 'pre'}
            onClick={() => setPhase('pre')}
            className={`rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition ${
              phase === 'pre'
                ? 'bg-[#5046e5] text-white'
                : 'text-[#4b5169] hover:text-[#1e2235]'
            }`}
          >
            Pre-Assessment {preResult ? `(${preResult.score}/6)` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={phase === 'post'}
            onClick={() => setPhase('post')}
            className={`rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition ${
              phase === 'post'
                ? 'bg-[#5046e5] text-white'
                : 'text-[#4b5169] hover:text-[#1e2235]'
            }`}
          >
            Post-Assessment {postResult ? `(${postResult.score}/6)` : ''}
          </button>
        </div>

        {/* Pre vs Post Summary Strip */}
        {(preResult || postResult) && (
          <div className="mt-4 grid gap-3 rounded-[9px] border border-[#1e2235]/12 bg-[#f4f4fb] p-4 sm:grid-cols-4">
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                PRE-ASSESSMENT
              </div>
              <div className="mt-0.5 font-mono text-[15px] font-medium text-[#1e2235]">
                {preResult ? `${preResult.score} / 6` : 'Not taken'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                POST-ASSESSMENT
              </div>
              <div className="mt-0.5 font-mono text-[15px] font-medium text-[#1e2235]">
                {postResult ? `${postResult.score} / 6` : 'Not taken'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                LEARNING GAIN
              </div>
              <div className="mt-0.5 font-mono text-[15px] font-medium text-[#5046e5]">
                {postResult && typeof postResult.learningGain === 'number'
                  ? `${postResult.learningGain >= 0 ? '+' : ''}${postResult.learningGain} / 6`
                  : 'Pending'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                OFFICIAL SESSION
              </div>
              <div className="mt-0.5 text-[12.5px] font-medium text-[#1e2235]">
                {officialRunState.runStatus === 'completed'
                  ? `Completed (${officialRunState.hintCount} hints)`
                  : `In progress (${officialRunState.turnCount}/3 turns)`}
              </div>
            </div>
          </div>
        )}

        {/* Questions Form */}
        {loadingQuestions ? (
          <p className="mt-5 text-[13px] text-[#4b5169]">Loading questions...</p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {questions.map((q, idx) => (
              <fieldset
                key={q.id}
                className="rounded-[9px] border border-[#1e2235]/12 bg-[#f4f4fb]/60 p-4"
              >
                <legend className="px-1 text-[10px] font-medium tracking-[0.08em] text-[#5046e5]">
                  OBJECTIVE {idx + 1}: {q.objectiveLabel.toUpperCase()}
                </legend>
                <p className="mt-1 text-[13px] font-medium text-[#1e2235]">{q.prompt}</p>
                <div className="mt-2.5 space-y-1.5">
                  {q.options.map((opt) => (
                    <label
                      key={opt.id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-[7px] border border-[#1e2235]/12 bg-white px-3 py-2 text-[12.5px] font-normal text-[#1e2235] hover:border-[#5046e5]/40"
                    >
                      <input
                        type="radio"
                        name={`${phase}-${q.id}`}
                        value={opt.id}
                        checked={answers[q.id] === opt.id}
                        onChange={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                        }
                        className="mt-0.5 accent-[#5046e5]"
                      />
                      <span>{opt.text}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}

            {error && (
              <div
                role="alert"
                className="rounded-[7px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12px] text-[#4b5169]">
                Answered {Object.keys(answers).length} of {questions.length}
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-[8px] bg-[#5046e5] px-4 py-2 text-[12.5px] font-medium text-white transition hover:bg-[#4338ca] disabled:opacity-50"
              >
                {submitting
                  ? 'Scoring...'
                  : phase === 'pre'
                    ? 'Submit Pre-Assessment'
                    : 'Submit Post-Assessment'}
              </button>
            </div>
          </form>
        )}

        {/* Result Breakdown */}
        {activeResult && (
          <div
            aria-live="polite"
            className="mt-5 rounded-[9px] border border-[#5046e5]/25 bg-[#f4f4fb] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[#1e2235]">
                {activeResult.phase === 'pre' ? 'Pre-Assessment' : 'Post-Assessment'} Result:{' '}
                <span className="font-mono text-[#5046e5]">
                  {activeResult.score} / {activeResult.totalObjectives}
                </span>
              </h2>
              {activeResult.completionTimeSeconds !== null && (
                <span className="font-mono text-[11px] text-[#4b5169]">
                  Completed in {activeResult.completionTimeSeconds}s
                </span>
              )}
            </div>

            {!activeResult.complete && (
              <p className="mt-1 text-[12px] text-[#4b5169]">
                Partial submission: {activeResult.answeredCount} of 6 questions answered
                (unanswered objectives scored as 0).
              </p>
            )}

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {questions.map((q) => {
                const ok = activeResult.objectiveResults[q.id];
                return (
                  <div
                    key={q.id}
                    className="flex items-center gap-2 rounded-[6px] border border-[#1e2235]/10 bg-white px-3 py-1.5 text-[12px]"
                  >
                    {ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0f766e]" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                    )}
                    <span className="text-[#1e2235]">{q.objectiveLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
