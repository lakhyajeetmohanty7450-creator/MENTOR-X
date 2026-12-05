import {
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  HelpCircle,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import {
  OFFICIAL_ARRAY,
  OFFICIAL_REFERENCE_TRACE,
  OFFICIAL_TARGET,
} from '../../shared/conceptCard';

interface AdaptiveTraceVisualizerProps {
  revealedTraceStep: 0 | 1 | 2 | 3;
  runStatus?: 'active' | 'completed';
}

const PROGRESS_STEPS = [
  { step: 1, title: 'Iteration 1', desc: 'Initial range [0..8], mid = 4 (23)' },
  { step: 2, title: 'Iteration 2', desc: 'Narrow to [5..8], mid = 6 (38)' },
  { step: 3, title: 'Iteration 3', desc: 'Narrow to [5..5], mid = 5 (31)' },
] as const;

export function AdaptiveTraceVisualizer({
  revealedTraceStep,
  runStatus = 'active',
}: AdaptiveTraceVisualizerProps) {
  const [traceOpen, setTraceOpen] = useState(true);
  const visibleIterations = OFFICIAL_REFERENCE_TRACE.slice(0, revealedTraceStep);

  const activeStep =
    revealedTraceStep > 0 ? OFFICIAL_REFERENCE_TRACE[revealedTraceStep - 1] : null;
  const activeLow = activeStep ? activeStep.low : 0;
  const activeHigh = activeStep ? activeStep.high : OFFICIAL_ARRAY.length - 1;
  const activeMid = activeStep ? activeStep.mid : null;

  const iterationPillText =
    revealedTraceStep === 0
      ? 'Awaiting response'
      : revealedTraceStep === 3
        ? 'Target found'
        : `Iteration ${revealedTraceStep} of 3`;

  const comparisonOperator =
    activeStep === null
      ? null
      : activeStep.arrayMid === OFFICIAL_TARGET
        ? '='
        : activeStep.arrayMid < OFFICIAL_TARGET
          ? '<'
          : '>';

  return (
    <div className="space-y-4">
      <section
        aria-label="Adaptive Search Trace"
        className="flex flex-col overflow-hidden rounded-[11px] border border-[#242638]/12 bg-white shadow-[0_8px_28px_rgba(36,38,56,0.05)]"
      >
      {/* Header */}
      <div className="flex min-h-[64px] items-center gap-2.5 border-b border-[#242638]/12 px-[17px]">
        <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] border border-[#6b58df]/22 bg-[#f2f3f7] text-[#6b58df]">
          <Target className="h-4 w-4" />
        </span>
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-[10px] font-medium tracking-[0.08em] text-[#242638]/58">
            STEP-BY-STEP
          </span>
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#242638]">
            Search visualizer
          </h2>
        </div>
        <span className="rounded-[6px] border border-[#6b58df]/22 bg-[#f2f3f7] px-2 py-1 font-mono text-[11px] font-medium text-[#6b58df]">
          {iterationPillText}
        </span>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-4">
        {/* Target Context */}
        <div className="flex items-center justify-between text-[10px] font-medium tracking-[0.08em] text-[#242638]/58">
          <span>FIND TARGET</span>
          <div className="rounded-[6px] border border-[#6b58df]/22 bg-[#f2f3f7] px-2.5 py-1 font-mono text-[12px] font-medium text-[#6b58df]">
            {OFFICIAL_TARGET}{' '}
            <span className="ml-1 font-sans text-[11px] font-normal text-[#242638]/58">
              in sorted array
            </span>
          </div>
        </div>

        {/* Array Visualization */}
        <div className="my-4">
          {/* Pointers Row */}
          <div className="mb-1.5 grid h-6 grid-cols-9 gap-1.5">
            {OFFICIAL_ARRAY.map((_, idx) => {
              const isLow = idx === activeLow;
              const isHigh = idx === activeHigh;
              const isMid = activeMid === idx;
              return (
                <div
                  key={idx}
                  className="flex flex-col items-center justify-end font-mono text-[8px] font-semibold leading-none"
                >
                  {isMid && (
                    <span className="flex items-center gap-0.5 text-[#6b58df]">
                      <ArrowDown className="h-2.5 w-2.5" />
                      MID
                    </span>
                  )}
                  {!isMid && isLow && (
                    <span className="flex items-center gap-0.5 text-[#4f7fc4]">
                      <ArrowDown className="h-2.5 w-2.5" />
                      LOW
                    </span>
                  )}
                  {!isMid && !isLow && isHigh && (
                    <span className="flex items-center gap-0.5 text-[#242638]/65">
                      <ArrowDown className="h-2.5 w-2.5" />
                      HIGH
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Cells Grid */}
          <div className="grid grid-cols-9 gap-1.5">
            {OFFICIAL_ARRAY.map((val, idx) => {
              const inRange = idx >= activeLow && idx <= activeHigh;
              const isMid = activeMid === idx;
              const isFound = revealedTraceStep === 3 && idx === 5;

              return (
                <div
                  key={idx}
                  className={`flex aspect-[1/0.92] flex-col items-center justify-center gap-0.5 rounded-[6px] border transition-all duration-200 ${
                    isFound
                      ? 'border-[#4f7fc4] bg-[#4f7fc4]/12 shadow-[inset_0_0_0_1px_rgba(79,127,196,0.16)]'
                      : isMid
                        ? 'border-[#6b58df] bg-[#6b58df]/10 shadow-[inset_0_0_0_1px_rgba(107,88,223,0.14)]'
                        : inRange
                          ? 'border-[#242638]/18 bg-white'
                          : 'border-[#242638]/10 bg-[#f2f3f7] opacity-40'
                  }`}
                >
                  <span
                    className={`font-mono text-[12px] font-medium ${
                      isFound
                        ? 'text-[#4f7fc4]'
                        : isMid
                          ? 'text-[#6b58df]'
                          : 'text-[#242638]'
                    }`}
                  >
                    {val}
                  </span>
                  <span className="font-mono text-[9px] text-[#242638]/55">{idx}</span>
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-2.5 flex items-center justify-center gap-4 text-[10px] text-[#242638]/58">
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-[2px] border border-[#242638]/25 bg-white" />
              Search range
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-[2px] border border-[#6b58df] bg-[#6b58df]/15" />
              Current mid
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-[2px] border border-[#4f7fc4] bg-[#4f7fc4]/15" />
              Target found
            </span>
          </div>
        </div>

        {/* Current Comparison Card */}
        <div className="rounded-[8px] border border-[#242638]/12 bg-[#f2f3f7] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-[0.08em] text-[#242638]/58">
              CURRENT COMPARISON
            </span>
            <span className="font-mono text-[10px] font-medium text-[#242638]/58">
              {activeStep ? `STEP ${activeStep.iteration} OF 3` : 'READY WHEN YOU ARE'}
            </span>
          </div>

          {activeStep && comparisonOperator ? (
            <div className="mt-2 flex items-center gap-2">
              <span className="font-mono text-[17px] font-medium tracking-tight text-[#242638]">
                {activeStep.arrayMid}
              </span>
              <span className="font-mono text-[15px] font-medium text-[#6b58df]">
                {comparisonOperator}
              </span>
              <span className="font-mono text-[17px] font-medium tracking-tight text-[#242638]">
                {OFFICIAL_TARGET}
              </span>
              <span className="ml-auto rounded-[5px] border border-[#4f7fc4]/28 bg-white px-2 py-0.5 text-[11px] font-medium text-[#4f7fc4]">
                {activeStep.decision}
              </span>
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-2 text-[12px] font-normal text-[#242638]/78">
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#6b58df]" />
              <span>Start by explaining the initial boundaries and first midpoint.</span>
            </div>
          )}
        </div>

        {/* Search Trace Table */}
        <button
          type="button"
          onClick={() => setTraceOpen((prev) => !prev)}
          aria-expanded={traceOpen}
          className="mt-4 flex w-full items-center justify-between border-t border-[#242638]/12 pt-3 pb-2 text-xs font-medium text-[#242638]"
        >
          <span className="flex items-center gap-1.5">
            <Code2 className="h-3.5 w-3.5 text-[#6b58df]" />
            Search trace
          </span>
          <span className="flex items-center gap-1 text-[10px] text-[#242638]/58">
            Revealed as you learn
            {traceOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        {traceOpen && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left font-mono text-[10px]">
              <thead>
                <tr className="border-b border-[#242638]/12 text-[8px] font-medium tracking-[0.04em] text-[#242638]/58">
                  <th className="py-1.5 pr-2">STEP</th>
                  <th className="py-1.5 px-1.5">LOW</th>
                  <th className="py-1.5 px-1.5">HIGH</th>
                  <th className="py-1.5 px-1.5">MID</th>
                  <th className="py-1.5 px-1.5">VALUE</th>
                  <th className="py-1.5 pl-1.5">UPDATE</th>
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2].map((idx) => {
                  const row = visibleIterations[idx];
                  if (!row) {
                    return (
                      <tr
                        key={idx}
                        className="border-b border-[#242638]/10 last:border-b-0"
                      >
                        <td className="py-2 pr-2 tracking-[2px] text-[#242638]/48">•••</td>
                        <td colSpan={5} className="py-2 font-sans text-[10px] text-[#242638]/48">
                          Reveal the next step as you reason
                        </td>
                      </tr>
                    );
                  }
                  const isCurrent = idx === revealedTraceStep - 1;
                  return (
                    <tr
                      key={row.iteration}
                      className={`border-b border-[#242638]/10 last:border-b-0 ${
                        isCurrent ? 'bg-[#6b58df]/8' : ''
                      }`}
                    >
                      <td className="py-2 pr-2 font-semibold text-[#6b58df]">
                        #{row.iteration}
                      </td>
                      <td className="py-2 px-1.5 text-[#242638]/78">{row.low}</td>
                      <td className="py-2 px-1.5 text-[#242638]/78">{row.high}</td>
                      <td className="py-2 px-1.5 font-semibold text-[#6b58df]">
                        {row.mid}
                      </td>
                      <td className="py-2 px-1.5 text-[#242638]">{row.arrayMid}</td>
                      <td
                        className={`py-2 pl-1.5 font-sans text-[10px] ${
                          row.iteration === 3
                            ? 'font-semibold text-[#4f7fc4]'
                            : 'text-[#242638]/70'
                        }`}
                      >
                        {row.decision}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Insight Row */}
        <div className="mt-3 flex items-center gap-3.5 rounded-[7px] border border-[#242638]/12 bg-[#f2f3f7] p-3">
          <div className="flex flex-1 flex-col gap-0.5">
            <span className="text-[10px] font-medium tracking-[0.08em] text-[#242638]/58">
              ITEMS INSPECTED
            </span>
            <strong className="font-mono text-[14px] font-medium text-[#242638]">
              {revealedTraceStep}
              <small className="ml-0.5 text-[11px] font-normal text-[#242638]/58">
                / 9
              </small>
            </strong>
          </div>
          <div className="h-7 w-px bg-[#242638]/12" />
          <div className="flex flex-1 flex-col gap-0.5">
            <span className="text-[10px] font-medium tracking-[0.08em] text-[#242638]/58">
              TARGET POSITION
            </span>
            {revealedTraceStep === 3 ? (
              <strong className="font-mono text-[13px] font-medium text-[#4f7fc4]">
                Index 5
              </strong>
            ) : (
              <strong className="text-[12px] font-medium text-[#6b58df]">
                Discovering
              </strong>
            )}
          </div>
        </div>

        {/* Result Banner when complete */}
        {revealedTraceStep === 3 && (
          <div className="mt-2.5 flex items-start gap-2.5 rounded-[7px] border border-[#4f7fc4]/25 bg-[#4f7fc4]/8 p-2.5">
            <div className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] bg-white text-[#4f7fc4]">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4f7fc4]">
                COMPLETE TRACE
              </div>
              <p className="mt-0.5 text-[12px] font-normal text-[#242638]/80">
                Target 31 found at index 5 after 3 middle inspections (midpoints 4, 6, 5).
              </p>
            </div>
          </div>
        )}
      </div>
    </section>

      {/* Three-Step Search Progress Card */}
      <section
        aria-label="Three-Step Search Progress"
        className="overflow-hidden rounded-[11px] border border-[#242638]/12 bg-white p-4 shadow-[0_8px_28px_rgba(36,38,56,0.05)]"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] font-medium tracking-[0.08em] text-[#242638]/58">
              PROGRESS
            </div>
            <h3 className="mt-0.5 text-[14px] font-semibold tracking-[-0.015em] text-[#242638]">
              Three-step search trace
            </h3>
          </div>
          <span className="rounded-[6px] border border-[#635bff]/22 bg-[#f4f4fb] px-2 py-0.5 font-mono text-[11px] font-medium text-[#635bff]">
            {revealedTraceStep} / 3
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#242638]/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#635bff] to-[#4f7fc4] transition-all duration-300"
            style={{ width: `${Math.round((revealedTraceStep / 3) * 100)}%` }}
          />
        </div>

        <ol className="mt-3.5 space-y-2">
          {PROGRESS_STEPS.map((item) => {
            const unlocked = revealedTraceStep >= item.step;
            const isCurrent =
              runStatus === 'active' && revealedTraceStep === item.step - 1;
            return (
              <li
                key={item.step}
                className={`flex items-center gap-2.5 rounded-[8px] border px-3 py-2 text-[12px] transition ${
                  unlocked
                    ? 'border-[#635bff]/25 bg-[#f4f4fb]'
                    : isCurrent
                      ? 'border-[#242638]/16 bg-white'
                      : 'border-[#242638]/10 bg-[#f4f4fb]/50 opacity-65'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-medium ${
                    unlocked
                      ? 'bg-[#635bff] text-white'
                      : isCurrent
                        ? 'border border-[#635bff]/40 bg-white text-[#635bff]'
                        : 'border border-[#242638]/18 bg-white text-[#242638]/50'
                  }`}
                >
                  {unlocked ? '✓' : item.step}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-[#242638]">{item.title}</div>
                  <div className="truncate font-mono text-[11px] text-[#242638]/60">
                    {unlocked ? item.desc : 'Locked until reasoned'}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
