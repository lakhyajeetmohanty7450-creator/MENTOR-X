import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Clock,
  CornerDownLeft,
  Eye,
  GraduationCap,
  HelpCircle,
  Info,
  Lightbulb,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { validateCustomPracticeInput } from '../shared/customPractice';
import type {
  AssessmentPhase,
  CustomExerciseState,
  ErrorResponse,
  EvaluateResponse,
  LearningEvaluationResult,
  PracticeMode,
  PublicRunState,
  SolutionTemplate,
  UnderstandingLabel,
} from '../shared/types';
import { AdaptiveTraceVisualizer } from './components/AdaptiveTraceVisualizer';
import { ConceptCardPanel } from './components/ConceptCardPanel';
import { LearningEvaluationPanel } from './components/LearningEvaluationPanel';
import { SummaryPanel } from './components/SummaryPanel';

type SidebarSection = 'learn' | 'evaluation' | 'history' | 'how-it-works' | 'about';
type MobileTab = 'concept' | 'tutor' | 'visualizer';

interface SessionHistoryEntry {
  runId: string;
  turns: number;
  hintsUsed: number;
  label: UnderstandingLabel | null;
  completedAt: string;
}

function createInitialPublicState(
  mode: PracticeMode = 'official',
  customExercise?: CustomExerciseState,
): PublicRunState {
  return {
    mode,
    ...(customExercise ? { customExercise } : {}),
    runId: '',
    turnCount: 0,
    maxTurns: 3,
    hintCount: 0,
    maxHints: 2,
    clarificationUsed: false,
    solutionRevealed: false,
    runStatus: 'active',
    understandingLabel: null,
    nextStep: null,
    evidenceSummary: null,
    revealedTraceStep: 0,
    conversationHistory: [],
    previousMisconceptions: [],
  };
}

function makeSubmissionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function App() {
  const [activeNav, setActiveNav] = useState<SidebarSection>('learn');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('official');

  // Official Learning Mode state (completely isolated)
  const [runToken, setRunToken] = useState<string | null>(null);
  const [runState, setRunState] = useState<PublicRunState>(() =>
    createInitialPublicState('official'),
  );
  const [solutionTemplates, setSolutionTemplates] = useState<SolutionTemplate[] | undefined>(
    undefined,
  );
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryEntry[]>([]);
  const [learnerInput, setLearnerInput] = useState('');
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(null);

  // Custom Practice Mode state (completely isolated from Official Mode)
  const [customArrayInput, setCustomArrayInput] = useState('2, 5, 9, 14, 18, 21, 27');
  const [customTargetInput, setCustomTargetInput] = useState('21');
  const [customValidationError, setCustomValidationError] = useState<string | null>(null);
  const [customExercise, setCustomExercise] = useState<CustomExerciseState | null>(null);
  const [customRunToken, setCustomRunToken] = useState<string | null>(null);
  const [customRunState, setCustomRunState] = useState<PublicRunState>(() =>
    createInitialPublicState('custom'),
  );
  const [customTemplates, setCustomTemplates] = useState<SolutionTemplate[] | undefined>(
    undefined,
  );
  const [customInput, setCustomInput] = useState('');
  const [customPendingSubmissionId, setCustomPendingSubmissionId] = useState<string | null>(
    null,
  );
  const [evaluationToken, setEvaluationToken] = useState<string | null>(null);
  const [preEvalResult, setPreEvalResult] = useState<LearningEvaluationResult | null>(null);
  const [postEvalResult, setPostEvalResult] = useState<LearningEvaluationResult | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('tutor');
  const [errorState, setErrorState] = useState<{
    message: string;
    retryable: boolean;
  } | null>(null);

  const isCustom = practiceMode === 'custom';
  const activeRunState = isCustom ? customRunState : runState;
  const activeRunToken = isCustom ? customRunToken : runToken;
  const activeTemplates = isCustom ? customTemplates : solutionTemplates;
  const activeLearnerInput = isCustom ? customInput : learnerInput;
  const activePendingSubId = isCustom ? customPendingSubmissionId : pendingSubmissionId;

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeRunState.conversationHistory.length, activeRunState.runStatus]);

  function recordCompletedRunIfNeeded(nextState: PublicRunState) {
    // Never include custom practice sessions in official evaluation results/history
    if (nextState.mode !== 'official') return;
    if (nextState.runStatus !== 'completed' || !nextState.runId) return;
    setSessionHistory((prev) => {
      if (prev.some((entry) => entry.runId === nextState.runId)) return prev;
      return [
        {
          runId: nextState.runId,
          turns: nextState.turnCount,
          hintsUsed: nextState.hintCount,
          label: nextState.understandingLabel,
          completedAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
        ...prev,
      ];
    });
  }

  function handleStartNewRun() {
    if (isCustom) {
      setCustomExercise(null);
      setCustomRunToken(null);
      setCustomRunState(createInitialPublicState('custom'));
      setCustomTemplates(undefined);
      setCustomInput('');
      setCustomPendingSubmissionId(null);
      setCustomValidationError(null);
    } else {
      setRunToken(null);
      setRunState(createInitialPublicState('official'));
      setSolutionTemplates(undefined);
      setLearnerInput('');
      setPendingSubmissionId(null);
    }
    setErrorState(null);
    setIsLoading(false);
    setActiveNav('learn');
  }

  function handleStartCustomSetup(e: React.FormEvent) {
    e.preventDefault();
    const result = validateCustomPracticeInput(customArrayInput, customTargetInput);
    if (!result.ok) {
      setCustomValidationError(result.error);
      return;
    }
    setCustomValidationError(null);
    setCustomExercise(result.exercise);
    setCustomRunToken(null);
    setCustomRunState(createInitialPublicState('custom', result.exercise));
    setCustomTemplates(undefined);
    setCustomInput('');
    setCustomPendingSubmissionId(null);
    setErrorState(null);
  }

  async function submitExplanation(overrideSubmissionId?: string) {
    if (isLoading || activeRunState.runStatus === 'completed') return;
    if (isCustom && !customExercise) return;

    const submissionId =
      overrideSubmissionId ?? activePendingSubId ?? makeSubmissionId();
    if (isCustom) {
      setCustomPendingSubmissionId(submissionId);
    } else {
      setPendingSubmissionId(submissionId);
    }
    setIsLoading(true);
    setErrorState(null);

    try {
      const res = await fetch('/api/tutor/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: practiceMode,
          ...(isCustom && !activeRunToken && customExercise
            ? {
                customExerciseInput: {
                  arrayInput: customExercise.array.join(','),
                  targetInput: customExercise.target,
                },
              }
            : {}),
          runToken: activeRunToken,
          submissionId,
          learnerMessage: activeLearnerInput,
        }),
      });

      const data = (await res.json()) as EvaluateResponse | ErrorResponse;
      if (!res.ok || !data.ok) {
        const err = data as ErrorResponse;
        setErrorState({
          message: err.error || 'Failed to evaluate your explanation.',
          retryable: Boolean(err.retryable),
        });
        return;
      }

      if (isCustom) {
        setCustomRunToken(data.runToken);
        setCustomRunState(data.runState);
        setCustomTemplates(data.solutionTemplates);
        setCustomInput('');
        setCustomPendingSubmissionId(null);
      } else {
        setRunToken(data.runToken);
        setRunState(data.runState);
        setSolutionTemplates(data.solutionTemplates);
        recordCompletedRunIfNeeded(data.runState);
        setLearnerInput('');
        setPendingSubmissionId(null);
      }
    } catch {
      setErrorState({
        message:
          'Network error while contacting MENTOR-X. Your turn was not consumed — please retry.',
        retryable: true,
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleShowSolution() {
    if (isLoading || activeRunState.runStatus === 'completed') return;
    if (isCustom && !customExercise) return;

    const submissionId = makeSubmissionId();
    setIsLoading(true);
    setErrorState(null);

    try {
      const res = await fetch('/api/tutor/solution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: practiceMode,
          ...(isCustom && !activeRunToken && customExercise
            ? {
                customExerciseInput: {
                  arrayInput: customExercise.array.join(','),
                  targetInput: customExercise.target,
                },
              }
            : {}),
          runToken: activeRunToken,
          submissionId,
        }),
      });

      const data = (await res.json()) as EvaluateResponse | ErrorResponse;
      if (!res.ok || !data.ok) {
        const err = data as ErrorResponse;
        setErrorState({
          message: err.error || 'Unable to reveal the solution right now.',
          retryable: Boolean(err.retryable),
        });
        return;
      }

      if (isCustom) {
        setCustomRunToken(data.runToken);
        setCustomRunState(data.runState);
        setCustomTemplates(data.solutionTemplates);
        setCustomPendingSubmissionId(null);
      } else {
        setRunToken(data.runToken);
        setRunState(data.runState);
        setSolutionTemplates(data.solutionTemplates);
        recordCompletedRunIfNeeded(data.runState);
        setPendingSubmissionId(null);
      }
    } catch {
      setErrorState({
        message: 'Network error while requesting the solution. Please retry.',
        retryable: true,
      });
    } finally {
      setIsLoading(false);
    }
  }

  const sessionProgressPct =
    activeRunState.runStatus === 'completed'
      ? 100
      : Math.round((activeRunState.turnCount / activeRunState.maxTurns) * 100);
  const hintsLeft = Math.max(0, activeRunState.maxHints - activeRunState.hintCount);

  const navItems: { id: SidebarSection; label: string; icon: typeof GraduationCap }[] = [
    { id: 'learn', label: 'Learn', icon: GraduationCap },
    { id: 'evaluation', label: 'Evaluation', icon: Target },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'how-it-works', label: 'How it Works', icon: HelpCircle },
    { id: 'about', label: 'About', icon: Info },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f4fb] text-[#1e2235]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#5046e5] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Dark Navy Top Header */}
      <header className="sticky top-0 z-30 flex h-[58px] items-center justify-between border-b border-white/10 bg-[#12172a] px-4 text-white sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-[28px] w-[28px] items-end justify-center gap-[2px] rounded-[7px] border border-white/15 bg-[#1b2240] p-[6px]">
            <span className="h-[7px] w-[3px] rounded bg-[#8f88ff] opacity-70" />
            <span className="h-[12px] w-[3px] rounded bg-[#635bff]" />
            <span className="h-[9px] w-[3px] rounded bg-[#8f88ff] opacity-85" />
          </div>
          <div className="text-[14px] font-semibold tracking-[0.04em] text-white">
            MENTOR<span className="px-0.5 text-[#8f88ff]">·</span>X
          </div>
          <div className="hidden h-[16px] w-px bg-white/15 sm:block" />
          <span className="hidden text-[12px] font-normal text-slate-300/80 sm:inline">
            Teach, Don&apos;t Tell.
          </span>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <div className="hidden items-center gap-2 rounded-md border border-white/10 bg-[#1a213b] px-2.5 py-1 text-[11px] text-slate-200 sm:flex">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#8f88ff]" />
            <span>Learning session</span>
            <span className="font-mono text-[11px] font-medium text-white">
              {activeRunState.turnCount}/{activeRunState.maxTurns}
            </span>
          </div>

          <button
            type="button"
            onClick={handleStartNewRun}
            className="inline-flex items-center gap-1.5 rounded-[7px] border border-white/15 bg-[#1a213b] px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:border-[#8f88ff]/60 hover:bg-[#232c4f] focus:outline-none focus:ring-2 focus:ring-[#635bff]/50"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#8f88ff]" />
            <span>Start new run</span>
          </button>

          <div
            aria-label="Learner badge"
            className="grid h-[28px] w-[28px] place-items-center rounded-full border border-white/15 bg-[#1b2240] text-[11px] font-medium text-[#b5b0ff]"
          >
            A
          </div>
        </div>
      </header>

      {/* Body: Dark Navy Left Sidebar + Light Lavender Main Area */}
      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Dark Navy Left Sidebar */}
        <aside
          aria-label="Primary Navigation"
          className="border-b border-white/10 bg-[#12172a] text-slate-200 lg:w-[216px] lg:shrink-0 lg:border-r lg:border-b-0"
        >
          <nav className="flex gap-1 overflow-x-auto px-3 py-2.5 lg:flex-col lg:gap-1 lg:px-3 lg:py-5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.id === 'learn'
                  ? activeNav === 'learn' && practiceMode === 'official'
                  : activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveNav(item.id);
                    if (item.id === 'learn') {
                      setPracticeMode('official');
                      setErrorState(null);
                    }
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-2.5 rounded-[8px] px-3 py-2 text-[13px] font-medium transition ${
                    isActive
                      ? 'bg-[#5046e5] text-white shadow-sm'
                      : 'text-slate-300/90 hover:bg-[#1a213b] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setActiveNav('learn');
                setPracticeMode('custom');
                setErrorState(null);
              }}
              aria-current={
                activeNav === 'learn' && practiceMode === 'custom' ? 'page' : undefined
              }
              className={`flex shrink-0 items-center gap-2.5 rounded-[8px] px-3 py-2 text-[13px] font-medium transition ${
                activeNav === 'learn' && practiceMode === 'custom'
                  ? 'bg-[#5046e5] text-white shadow-sm'
                  : 'text-slate-300/90 hover:bg-[#1a213b] hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Custom Practice</span>
            </button>
          </nav>

          <div className="hidden px-4 pt-4 pb-5 lg:block">
            <div className="rounded-[9px] border border-white/10 bg-[#1a213b]/80 p-3 text-[11px] leading-relaxed text-slate-300/80">
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#b5b0ff]">
                {isCustom ? 'CUSTOM PRACTICE MODE' : 'OFFICIAL LEARNING MODE'}
              </div>
              <div className="mt-1 font-medium text-white">Binary Search</div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {isCustom
                  ? customExercise
                    ? `Target ${customExercise.target} • ${customExercise.array.length} items`
                    : 'Enter custom array & target'
                  : 'Target 31 • 3-turn Socratic flow'}
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 bg-[#f4f4fb] focus:outline-none">
          {activeNav === 'learn' && (
            <>
              {/* Workspace Title Bar */}
              <div className="mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-4 px-4 pt-5 pb-4 sm:px-6">
                <div>
                  <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                    <span>LEARNING PATH</span>
                    <ChevronRight className="h-3 w-3" aria-hidden="true" />
                    <span>ALGORITHMS</span>
                  </div>
                  <h1 className="mt-1 text-[19px] font-semibold tracking-[-0.025em] text-[#1e2235] sm:text-[20px]">
                    Binary search <span className="mx-0.5 text-[#5046e5]" aria-hidden="true">·</span>{' '}
                    <small className="text-[13px] font-normal tracking-[-0.01em] text-[#4b5169] sm:text-[14px]">
                      {isCustom ? 'Custom Practice Mode' : 'Official Learning Mode'}
                    </small>
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div
                    role="group"
                    aria-label="Practice mode switcher"
                    className="inline-flex rounded-[8px] border border-[#1e2235]/15 bg-white p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeMode('official');
                        setErrorState(null);
                      }}
                      className={`rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition ${
                        !isCustom
                          ? 'bg-[#5046e5] text-white'
                          : 'text-[#4b5169] hover:text-[#1e2235]'
                      }`}
                    >
                      Official Learning Mode
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeMode('custom');
                        setErrorState(null);
                      }}
                      className={`rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition ${
                        isCustom
                          ? 'bg-[#5046e5] text-white'
                          : 'text-[#4b5169] hover:text-[#1e2235]'
                      }`}
                    >
                      Custom Practice Mode
                    </button>
                  </div>

                <div className="hidden w-[195px] items-center gap-2.5 text-[10px] font-medium tracking-[0.06em] text-[#4b5169] sm:flex">
                  <span>SESSION PROGRESS</span>
                  <div
                    role="progressbar"
                    aria-label="Session progress"
                    aria-valuenow={sessionProgressPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-[#1e2235]/12"
                  >
                    <span
                      className="block h-full rounded-full bg-gradient-to-r from-[#5046e5] to-[#355f9e] transition-all duration-300"
                      style={{ width: `${sessionProgressPct}%` }}
                    />
                  </div>
                  <strong className="font-mono text-[11px] font-medium tracking-normal text-[#1e2235]">
                    {sessionProgressPct}%
                  </strong>
                </div>
                </div>
              </div>

              {/* Custom Practice Setup Screen (when Custom Mode has no active exercise yet) */}
              {isCustom && !customExercise ? (
                <div className="mx-auto max-w-[680px] px-4 pb-8 sm:px-6">
                  <section
                    aria-label="Custom Practice Setup"
                    className="rounded-[11px] border border-[#1e2235]/12 bg-white p-6 shadow-[0_8px_28px_rgba(30,34,53,0.05)]"
                  >
                    <div className="text-[10px] font-medium tracking-[0.08em] text-[#5046e5]">
                      CUSTOM PRACTICE MODE
                    </div>
                    <h2 className="mt-1 text-[16px] font-semibold text-[#1e2235]">
                      Create Your Own Binary Search Exercise
                    </h2>
                    <p className="mt-1 text-[12.5px] font-normal text-[#4b5169]">
                      Practice with any sorted integer array (1–30 integers) and target value.
                      Official Learning Mode remains separate and unchanged.
                    </p>

                    <form onSubmit={handleStartCustomSetup} className="mt-4 space-y-4">
                      <div>
                        <label
                          htmlFor="custom-array-input"
                          className="block text-[12px] font-medium text-[#1e2235]"
                        >
                          Sorted Integer Array (comma-separated, ascending)
                        </label>
                        <input
                          id="custom-array-input"
                          type="text"
                          value={customArrayInput}
                          onChange={(e) => {
                            setCustomArrayInput(e.target.value);
                            if (customValidationError) setCustomValidationError(null);
                          }}
                          placeholder="e.g. 2, 5, 9, 14, 18, 21, 27"
                          className="mt-1.5 w-full rounded-[8px] border border-[#1e2235]/20 bg-white px-3 py-2 font-mono text-[12.5px] text-[#1e2235] placeholder:text-[#555b73]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="custom-target-input"
                          className="block text-[12px] font-medium text-[#1e2235]"
                        >
                          Target Integer
                        </label>
                        <input
                          id="custom-target-input"
                          type="text"
                          value={customTargetInput}
                          onChange={(e) => {
                            setCustomTargetInput(e.target.value);
                            if (customValidationError) setCustomValidationError(null);
                          }}
                          placeholder="e.g. 21"
                          className="mt-1.5 w-full rounded-[8px] border border-[#1e2235]/20 bg-white px-3 py-2 font-mono text-[12.5px] text-[#1e2235] placeholder:text-[#555b73]"
                        />
                      </div>

                      {customValidationError && (
                        <div
                          role="alert"
                          className="rounded-[7px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                        >
                          {customValidationError}
                        </div>
                      )}

                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 rounded-[8px] bg-[#5046e5] px-4 py-2 text-[12.5px] font-medium text-white transition hover:bg-[#4338ca]"
                      >
                        Start Custom Practice
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  </section>
                </div>
              ) : (
              <>
              {/* Mobile Tabs (< 768px) */}
              <div
                role="tablist"
                aria-label="Learning workspace sections"
                onKeyDown={(e) => {
                  const order: MobileTab[] = ['concept', 'tutor', 'visualizer'];
                  const idx = order.indexOf(mobileTab);
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    setMobileTab(order[(idx + 1) % order.length]);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setMobileTab(order[(idx - 1 + order.length) % order.length]);
                  }
                }}
                className="mb-3 flex gap-1.5 px-4 md:hidden"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'concept'}
                  onClick={() => setMobileTab('concept')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-[7px] border py-2 text-[11px] font-medium transition ${
                    mobileTab === 'concept'
                      ? 'border-[#5046e5]/45 bg-white text-[#5046e5] shadow-sm'
                      : 'border-[#1e2235]/15 bg-white/80 text-[#4b5169]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Concept
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'tutor'}
                  onClick={() => setMobileTab('tutor')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-[7px] border py-2 text-[11px] font-medium transition ${
                    mobileTab === 'tutor'
                      ? 'border-[#5046e5]/45 bg-white text-[#5046e5] shadow-sm'
                      : 'border-[#1e2235]/15 bg-white/80 text-[#4b5169]'
                  }`}
                >
                  <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                  Tutor
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'visualizer'}
                  onClick={() => setMobileTab('visualizer')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-[7px] border py-2 text-[11px] font-medium transition ${
                    mobileTab === 'visualizer'
                      ? 'border-[#5046e5]/45 bg-white text-[#5046e5] shadow-sm'
                      : 'border-[#1e2235]/15 bg-white/80 text-[#4b5169]'
                  }`}
                >
                  <Target className="h-3.5 w-3.5" aria-hidden="true" />
                  Visualizer
                </button>
              </div>

              {/* Three-Column Workspace Grid */}
              <div className="mx-workspace-grid mx-auto max-w-[1440px] px-4 pb-6 sm:px-6">
                {/* LEFT COLUMN: Concept Card */}
                <div
                  className={`min-w-0 ${
                    mobileTab === 'concept' ? 'block' : 'hidden md:block'
                  }`}
                >
                  <ConceptCardPanel
                    mode={practiceMode}
                    customExercise={isCustom ? customExercise : null}
                  />
                </div>

                {/* CENTER COLUMN: Socratic Tutor */}
                <div
                  className={`min-w-0 ${
                    mobileTab === 'tutor' ? 'block' : 'hidden md:block'
                  }`}
                >
                  <section
                    aria-label="Socratic Tutor"
                    className="flex h-full min-h-[540px] flex-col overflow-hidden rounded-[11px] border border-[#1e2235]/12 bg-white shadow-[0_8px_28px_rgba(30,34,53,0.05)]"
                  >
                    {/* Tutor Header */}
                    <div className="flex min-h-[64px] items-center gap-2.5 border-b border-[#1e2235]/12 px-[17px]">
                      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] border border-[#635bff]/22 bg-[#f4f4fb] text-[#635bff]">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <div className="flex flex-1 flex-col gap-0.5">
                        <span className="text-[10px] font-medium tracking-[0.08em] text-[#1e2235]/58">
                          YOUR LEARNING SESSION
                        </span>
                        <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#1e2235]">
                          Socratic tutor
                        </h2>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#635bff]/22 bg-[#f4f4fb] px-2.5 py-1 text-[11px] font-medium text-[#635bff]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#635bff]" />
                        {activeRunState.runStatus === 'completed' ? 'Completed' : 'In progress'}
                      </span>
                    </div>

                    {/* Chat Meta Bar */}
                    <div className="flex flex-wrap items-center gap-3 border-b border-[#1e2235]/12 px-[17px] py-2.5 text-[11px] text-[#1e2235]/60">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquareText className="h-3.5 w-3.5 text-[#635bff]" />
                        {activeRunState.turnCount} of {activeRunState.maxTurns} turns
                      </span>
                      <span className="h-3 w-px bg-[#1e2235]/15" />
                      <span className="inline-flex items-center gap-1.5">
                        <Lightbulb className="h-3.5 w-3.5 text-[#635bff]" />
                        {activeRunState.hintCount} of {activeRunState.maxHints} hints
                      </span>
                      <span className="h-3 w-px bg-[#1e2235]/15" />
                      <span className="inline-flex items-center gap-1.5">
                        <HelpCircle className="h-3.5 w-3.5 text-[#4f7fc4]" />
                        {activeRunState.clarificationUsed ? 'Clarified (1/1)' : 'Clarify ready'}
                      </span>
                    </div>

                    {/* Conversation Area */}
                    <div
                      aria-live="polite"
                      className="max-h-[460px] min-h-[300px] flex-1 space-y-4 overflow-y-auto px-[18px] py-4"
                    >
                      <div className="flex items-center justify-center gap-2.5 text-[10px] font-medium tracking-[0.08em] text-[#1e2235]/50">
                        <span className="h-px flex-1 bg-[#1e2235]/12" />
                        SESSION STARTED
                        <span className="h-px flex-1 bg-[#1e2235]/12" />
                      </div>

                      {/* Initial Socratic Prompt */}
                      <div className="flex items-start gap-2.5">
                        <div className="grid h-[25px] w-[25px] shrink-0 place-items-center rounded-[8px] border border-[#635bff]/22 bg-[#f4f4fb] text-[#635bff]">
                          <Sparkles className="h-3.5 w-3.5" />
                        </div>
                        <div className="max-w-[calc(100%-34px)]">
                          <div className="mb-1 text-[10px] font-medium tracking-[0.06em] text-[#635bff]">
                            MENTOR-X
                          </div>
                          <div className="rounded-[2px_8px_8px_8px] border border-[#1e2235]/12 bg-[#f4f4fb] px-3.5 py-2.5 text-[13px] font-normal leading-[1.6] text-[#1e2235]/85">
                            Let&apos;s trace how Binary Search finds{' '}
                            <code className="rounded bg-white px-1 py-0.5 font-mono text-[12px] font-medium text-[#5046e5]">
                              {isCustom && customExercise ? customExercise.target : 31}
                            </code>{' '}
                            in{' '}
                            <code className="rounded bg-white px-1 py-0.5 font-mono text-[12px] font-normal text-[#355f9e]">
                              [
                              {isCustom && customExercise
                                ? customExercise.array.join(', ')
                                : '3, 8, 12, 17, 23, 31, 38, 42, 56'}
                              ]
                            </code>
                            . Walk me through your initial{' '}
                            <code className="font-mono text-[12px]">low</code> and{' '}
                            <code className="font-mono text-[12px]">high</code>, each midpoint,
                            boundary updates, final index, and how many middle elements you
                            inspect.
                          </div>
                        </div>
                      </div>

                      {/* Turn-by-turn History */}
                      {activeRunState.conversationHistory.map((item, idx) => {
                        const isLearner = item.role === 'learner';
                        if (isLearner) {
                          return (
                            <div key={idx} className="flex items-start justify-end gap-2.5">
                              <div className="max-w-[85%] text-right">
                                <div className="mb-1 flex items-center justify-end gap-1.5 text-[10px] font-medium tracking-[0.06em] text-[#4f7fc4]">
                                  YOU • TURN {item.turn}
                                </div>
                                <div className="inline-block whitespace-pre-wrap rounded-[8px_2px_8px_8px] border border-[#1e2235]/12 bg-[#f4f4fb] px-3.5 py-2.5 text-left text-[13px] font-normal leading-[1.6] text-[#1e2235]">
                                  {item.message}
                                </div>
                              </div>
                              <div className="grid h-[25px] w-[25px] shrink-0 place-items-center rounded-full border border-[#1e2235]/12 bg-[#f4f4fb] text-[10px] font-medium text-[#4f7fc4]">
                                A
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div key={idx} className="flex items-start gap-2.5">
                            <div className="grid h-[25px] w-[25px] shrink-0 place-items-center rounded-[8px] border border-[#635bff]/22 bg-[#f4f4fb] text-[#635bff]">
                              <Sparkles className="h-3.5 w-3.5" />
                            </div>
                            <div className="max-w-[calc(100%-34px)]">
                              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-medium tracking-[0.06em] text-[#635bff]">
                                <span>MENTOR-X • TURN {item.turn}</span>
                                {item.responseType && (
                                  <span className="inline-flex items-center gap-1 rounded border border-[#1e2235]/12 bg-white px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase text-[#635bff]">
                                    {item.responseType === 'hint' && (
                                      <Lightbulb className="h-2.5 w-2.5" />
                                    )}
                                    {item.responseType === 'redirect' && (
                                      <ShieldAlert className="h-2.5 w-2.5" />
                                    )}
                                    {item.responseType}
                                  </span>
                                )}
                              </div>

                              <div className="rounded-[2px_8px_8px_8px] border border-[#1e2235]/12 bg-[#f4f4fb] px-3.5 py-2.5 text-[13px] font-normal leading-[1.6] text-[#1e2235]/85">
                                {item.misconception && item.misconception !== 'none' && (
                                  <div className="mb-2 rounded-[6px] border border-[#635bff]/22 bg-white px-2.5 py-1.5 text-[12px] font-normal text-[#1e2235]">
                                    <span className="font-medium text-[#635bff]">
                                      Observed gap:{' '}
                                    </span>
                                    {item.misconception}
                                  </div>
                                )}
                                <div className="whitespace-pre-wrap">{item.message}</div>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {isLoading && (
                        <div
                          role="status"
                          aria-live="polite"
                          className="flex items-center gap-2 py-1 text-xs text-[#4b5169]"
                        >
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5046e5]" aria-hidden="true" />
                          Evaluating your reasoning...
                        </div>
                      )}

                      <div ref={messagesEndRef} />
                    </div>

                    {/* Error Banner with Safe Retry */}
                    {errorState && (
                      <div
                        role="alert"
                        className="mx-[17px] mb-2 flex items-center gap-2 rounded-[7px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                      >
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                        <span className="flex-1">{errorState.message}</span>
                        {errorState.retryable && (
                          <button
                            type="button"
                            onClick={() =>
                              void submitExplanation(activePendingSubId ?? undefined)
                            }
                            disabled={isLoading}
                            className="font-medium text-rose-700 underline hover:text-rose-900"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    )}

                    {/* Completed Summary or Active Composer */}
                    {activeRunState.runStatus === 'completed' ? (
                      <div className="border-t border-[#1e2235]/12 p-4">
                        <SummaryPanel
                          runState={activeRunState}
                          solutionTemplates={activeTemplates}
                          onNewRun={handleStartNewRun}
                        />
                      </div>
                    ) : (
                      <div className="border-t border-[#1e2235]/12 px-[17px] pt-3.5 pb-3">
                        <div className="flex items-end gap-2 rounded-[9px] border border-[#1e2235]/20 bg-white px-3 py-2.5 transition focus-within:border-[#635bff]">
                          <textarea
                            id="learner-explanation"
                            aria-label="Your explanation"
                            rows={2}
                            value={activeLearnerInput}
                            onChange={(e) => {
                              if (isCustom) {
                                setCustomInput(e.target.value);
                                if (customPendingSubmissionId) {
                                  setCustomPendingSubmissionId(null);
                                }
                              } else {
                                setLearnerInput(e.target.value);
                                if (pendingSubmissionId) setPendingSubmissionId(null);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                void submitExplanation();
                              }
                            }}
                            disabled={isLoading}
                            placeholder="Share your thinking…"
                            className="max-h-[110px] min-h-[42px] flex-1 resize-y bg-transparent text-[13px] font-normal leading-[1.55] text-[#1e2235] placeholder:text-[#555b73] focus:outline-none disabled:opacity-60"
                          />
                          <button
                            type="button"
                            aria-label="Send explanation"
                            onClick={() => void submitExplanation()}
                            disabled={isLoading}
                            className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[7px] bg-[#5046e5] text-white transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {isLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        <div className="mt-2 flex items-center justify-between text-[10px] text-[#4b5169]">
                          <span className="inline-flex items-center gap-1">
                            <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
                            Enter to submit · Shift + Enter for a new line
                          </span>
                          <button
                            type="button"
                            onClick={() => void submitExplanation()}
                            disabled={isLoading}
                            className="inline-flex items-center gap-1 font-medium text-[#5046e5] hover:text-[#4338ca] disabled:opacity-45"
                          >
                            Submit explanation
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-4 border-t border-[#1e2235]/12 pt-2.5 text-[11px] text-[#4b5169]">
                          <span className="inline-flex items-center gap-1">
                            <Lightbulb className="h-3.5 w-3.5 text-[#5046e5]" aria-hidden="true" />
                            Hints{' '}
                            <span className="text-[10px] text-[#4b5169]">
                              {hintsLeft} left
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <HelpCircle className="h-3.5 w-3.5 text-[#355f9e]" aria-hidden="true" />
                            Clarify{' '}
                            <span className="text-[10px] text-[#4b5169]">
                              {activeRunState.clarificationUsed ? '0 left' : '1 left'}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleShowSolution()}
                            disabled={isLoading}
                            className="ml-auto inline-flex items-center gap-1.5 font-medium text-[#5046e5] transition hover:text-[#4338ca] disabled:opacity-45"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Show solution
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                </div>

                {/* RIGHT COLUMN: Search Visualizer & Progress */}
                <div
                  className={`mx-visualizer-col min-w-0 ${
                    mobileTab === 'visualizer' ? 'block' : 'hidden md:block'
                  }`}
                >
                  <AdaptiveTraceVisualizer
                    revealedTraceStep={activeRunState.revealedTraceStep}
                    runStatus={activeRunState.runStatus}
                    array={
                      isCustom && customExercise ? customExercise.array : undefined
                    }
                    target={
                      isCustom && customExercise ? customExercise.target : undefined
                    }
                  />
                </div>
              </div>
              </>
              )}
            </>
          )}

          {activeNav === 'evaluation' && (
            <LearningEvaluationPanel
              officialRunState={runState}
              officialRunToken={runToken}
              evaluationToken={evaluationToken}
              preResult={preEvalResult}
              postResult={postEvalResult}
              onSaveResult={(
                phase: AssessmentPhase,
                result: LearningEvaluationResult,
                nextEvalToken: string,
              ) => {
                setEvaluationToken(nextEvalToken);
                if (phase === 'pre') setPreEvalResult(result);
                else setPostEvalResult(result);
              }}
              onBackToLearn={() => {
                setPracticeMode('official');
                setActiveNav('learn');
              }}
            />
          )}

          {activeNav === 'history' && (
            <div className="mx-auto max-w-[900px] px-4 py-6 sm:px-6">
              <div className="rounded-[11px] border border-[#1e2235]/12 bg-white p-6 shadow-[0_8px_28px_rgba(30,34,53,0.05)]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-medium tracking-[0.08em] text-[#635bff]">
                      BROWSER SESSION
                    </div>
                    <h1 className="mt-1 text-[18px] font-semibold text-[#1e2235]">
                      Completed Runs History
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('learn')}
                    className="rounded-[7px] bg-[#635bff] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#4f46e5]"
                  >
                    Back to Learn
                  </button>
                </div>
                <p className="mt-2 text-[13px] text-[#1e2235]/70">
                  For privacy, MENTOR-X does not store student records on a server. Runs
                  completed during this browser session appear below.
                </p>

                {sessionHistory.length === 0 ? (
                  <div className="mt-5 rounded-[8px] border border-[#1e2235]/10 bg-[#f4f4fb] p-5 text-center text-[13px] text-[#1e2235]/65">
                    No completed runs in this session yet. Complete a Binary Search trace in{' '}
                    <button
                      type="button"
                      onClick={() => setActiveNav('learn')}
                      className="font-medium text-[#635bff] underline"
                    >
                      Learn
                    </button>{' '}
                    to see it here.
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {sessionHistory.map((entry) => (
                      <div
                        key={entry.runId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#1e2235]/12 bg-[#f4f4fb] px-4 py-3 text-[12.5px]"
                      >
                        <div>
                          <div className="font-medium text-[#1e2235]">
                            {entry.label ?? 'Completed'}
                          </div>
                          <div className="font-mono text-[11px] text-[#1e2235]/60">
                            {entry.turns} turns • {entry.hintsUsed} hints • {entry.completedAt}
                          </div>
                        </div>
                        <span className="rounded-[6px] border border-[#635bff]/25 bg-white px-2.5 py-1 text-[11px] font-medium text-[#635bff]">
                          Binary Search (Target 31)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeNav === 'how-it-works' && (
            <div className="mx-auto max-w-[900px] px-4 py-6 sm:px-6">
              <div className="rounded-[11px] border border-[#1e2235]/12 bg-white p-6 shadow-[0_8px_28px_rgba(30,34,53,0.05)]">
                <div className="text-[10px] font-medium tracking-[0.08em] text-[#635bff]">
                  SOCRATIC WORKFLOW
                </div>
                <h1 className="mt-1 text-[18px] font-semibold text-[#1e2235]">
                  How MENTOR-X Works
                </h1>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[8px] border border-[#1e2235]/12 bg-[#f4f4fb] p-4">
                    <h2 className="text-[13px] font-semibold text-[#1e2235]">
                      1. Reasoning Evaluation (Up to 3 Turns)
                    </h2>
                    <p className="mt-1 text-[12.5px] leading-[1.6] text-[#1e2235]/78">
                      Gemini evaluates your full explanation—initial boundaries, midpoint
                      formula, comparisons, boundary updates, final index, and inspection count.
                    </p>
                  </div>
                  <div className="rounded-[8px] border border-[#1e2235]/12 bg-[#f4f4fb] p-4">
                    <h2 className="text-[13px] font-semibold text-[#1e2235]">
                      2. Progressive Hints &amp; Clarification
                    </h2>
                    <p className="mt-1 text-[12.5px] leading-[1.6] text-[#1e2235]/78">
                      Receives at most 2 targeted hints (or 1 neutral clarification on Turn 1,
                      restricting the run to Hint 1). Future trace steps stay hidden until earned.
                    </p>
                  </div>
                  <div className="rounded-[8px] border border-[#1e2235]/12 bg-[#f4f4fb] p-4">
                    <h2 className="text-[13px] font-semibold text-[#1e2235]">
                      3. Show Solution Anytime
                    </h2>
                    <p className="mt-1 text-[12.5px] leading-[1.6] text-[#1e2235]/78">
                      Clicking Show solution immediately ends the run, reveals the 3-step
                      official trace, and assigns Getting Started with a tailored next step.
                    </p>
                  </div>
                  <div className="rounded-[8px] border border-[#1e2235]/12 bg-[#f4f4fb] p-4">
                    <h2 className="text-[13px] font-semibold text-[#1e2235]">
                      4. Evidence-Based Labels
                    </h2>
                    <p className="mt-1 text-[12.5px] leading-[1.6] text-[#1e2235]/78">
                      Earn Demonstrated Understanding (correct with 0 hints), Developing
                      (correct after hints), or Getting Started (worked solution revealed).
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeNav === 'about' && (
            <div className="mx-auto max-w-[900px] px-4 py-6 sm:px-6">
              <div className="rounded-[11px] border border-[#1e2235]/12 bg-white p-6 shadow-[0_8px_28px_rgba(30,34,53,0.05)]">
                <div className="text-[10px] font-medium tracking-[0.08em] text-[#635bff]">
                  PROMPTWARS 2026 • PW IOI
                </div>
                <h1 className="mt-1 text-[18px] font-semibold text-[#1e2235]">
                  About MENTOR-X
                </h1>
                <p className="mt-2.5 text-[13px] leading-[1.6] text-[#1e2235]/80">
                  MENTOR-X is an AI-powered Socratic learning companion built around the core
                  principle <strong>Teach, Don&apos;t Tell</strong>. Rather than revealing answers
                  immediately, it guides learners through the official Binary Search exercise
                  (<code className="font-mono text-[12px]">[3, 8, 12, 17, 23, 31, 38, 42, 56]</code>,
                  target <code className="font-mono text-[12px]">31</code>) using server-enforced
                  tutoring rules, misconception detection, and HMAC-signed stateless run tokens.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
