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
  OFFICIAL_TARGET,
} from '../../shared/conceptCard';
import { computeBinarySearchTrace } from '../../shared/customPractice';

interface AdaptiveTraceVisualizerProps {
  revealedTraceStep: number;
  runStatus?: 'active' | 'completed';
  array?: readonly number[];
  target?: number;
}

export function AdaptiveTraceVisualizer({
  revealedTraceStep,
  runStatus = 'active',
  array = OFFICIAL_ARRAY,
  target = OFFICIAL_TARGET,
}: AdaptiveTraceVisualizerProps) {
  const [traceOpen, setTraceOpen] = useState(true);
  const traceInfo = computeBinarySearchTrace(array, target);
  const totalSteps = traceInfo.iterations.length;
  const clampedStep = Math.min(revealedTraceStep, totalSteps);
  const visibleIterations = traceInfo.iterations.slice(0, clampedStep);

  const activeStep =
    clampedStep > 0 ? traceInfo.iterations[clampedStep - 1] : null;
  const activeLow = activeStep ? activeStep.low : 0;
  const activeHigh = activeStep ? activeStep.high : Math.max(0, array.length - 1);
  const activeMid = activeStep ? activeStep.mid : null;

  const isComplete = runStatus === 'completed' || (totalSteps > 0 && clampedStep >= totalSteps);

  const iterationPillText =
    clampedStep === 0
      ? 'Awaiting response'
      : isComplete
        ? traceInfo.foundIndex === -1
          ? 'Target not found'
          : 'Target found'
        : `Iteration ${clampedStep} of ${totalSteps}`;

  const comparisonOperator =
    activeStep === null
      ? null
      : activeStep.arrayMid === target
        ? '='
        : activeStep.arrayMid < target
          ? '<'
          : '>';

  return (
    <div className="space-y-4">
      <section
        aria-label="Adaptive Search Trace"
        className="flex flex-col overflow-hidden rounded-[11px] border border-[#242638]/12 bg-white shadow-[0_8px_28px_rgba(36,38,56,0.05)]"
      >
      {/* Screen-reader live announcement for trace state */}
      <div className="sr-only" aria-live="polite">
        {activeStep
          ? `Search trace step ${activeStep.iteration} of ${totalSteps}: low is ${activeStep.low}, high is ${activeStep.high}, mid is ${activeStep.mid}, array value is ${activeStep.arrayMid}. ${activeStep.decision}.`
          : `Search visualizer ready. Initial range is index 0 to index ${Math.max(0, array.length - 1)} for target ${target}.`}
      </div>

      {/* Header */}
      <div className="flex min-h-[64px] items-center gap-2.5 border-b border-[#242638]/12 px-[17px]">
        <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] border border-[#6b58df]/22 bg-[#f2f3f7] text-[#5046e5]">
          <Target className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
            STEP-BY-STEP
          </span>
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#242638]">
            Search visualizer
          </h2>
        </div>
        <span className="rounded-[6px] border border-[#6b58df]/22 bg-[#f2f3f7] px-2 py-1 font-mono text-[11px] font-medium text-[#5046e5]">
          {iterationPillText}
        </span>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-4">
        {/* Target Context */}
        <div className="flex items-center justify-between text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
          <span>FIND TARGET</span>
          <div className="rounded-[6px] border border-[#6b58df]/22 bg-[#f2f3f7] px-2.5 py-1 font-mono text-[12px] font-medium text-[#5046e5]">
            {target}{' '}
            <span className="ml-1 font-sans text-[11px] font-normal text-[#4b5169]">
              in sorted array
            </span>
          </div>
        </div>

        {/* Array Visualization */}
        <div className="my-4 overflow-x-auto pb-1">
          <div className="min-w-[330px]">
          {/* Pointers Row */}
          <div
            className="mb-1.5 grid h-6 gap-1.5"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, array.length)}, minmax(32px, 1fr))` }}
          >
            {array.map((_, idx) => {
              const isLow = idx === activeLow;
              const isHigh = idx === activeHigh;
              const isMid = activeMid === idx;
              return (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="flex flex-col items-center justify-end font-mono text-[8px] font-semibold leading-none"
                >
                  {isMid && (
                    <span className="flex items-center gap-0.5 text-[#5046e5]">
                      <ArrowDown className="h-2.5 w-2.5" />
                      MID
                    </span>
                  )}
                  {!isMid && isLow && (
                    <span className="flex items-center gap-0.5 text-[#355f9e]">
                      <ArrowDown className="h-2.5 w-2.5" />
                      LOW
                    </span>
                  )}
                  {!isMid && !isLow && isHigh && (
                    <span className="flex items-center gap-0.5 text-[#4b5169]">
                      <ArrowDown className="h-2.5 w-2.5" />
                      HIGH
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Cells Grid */}
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, array.length)}, minmax(32px, 1fr))` }}
            role="list"
            aria-label="Binary search array elements"
          >
            {array.map((val, idx) => {
              const inRange = idx >= activeLow && idx <= activeHigh;
              const isMid = activeMid === idx;
              const isFound = isComplete && traceInfo.foundIndex === idx;
              const isLow = idx === activeLow;
              const isHigh = idx === activeHigh;
              const roleTags = [
                isLow ? 'low' : null,
                isMid ? 'mid' : null,
                isHigh ? 'high' : null,
                isFound ? 'target found' : !inRange ? 'excluded' : 'in search range',
              ]
                .filter(Boolean)
                .join(', ');

              return (
                <div
                  key={idx}
                  role="listitem"
                  aria-label={`Index ${idx}, value ${val}, ${roleTags}`}
                  className={`flex aspect-[1/0.92] flex-col items-center justify-center gap-0.5 rounded-[6px] border transition-all duration-200 ${
                    isFound
                      ? 'border-[#355f9e] bg-[#4f7fc4]/12 shadow-[inset_0_0_0_1px_rgba(79,127,196,0.16)]'
                      : isMid
                        ? 'border-[#5046e5] bg-[#6b58df]/10 shadow-[inset_0_0_0_1px_rgba(107,88,223,0.14)]'
                        : inRange
                          ? 'border-[#242638]/18 bg-white'
                          : 'border-dashed border-[#242638]/15 bg-[#f2f3f7] opacity-55'
                  }`}
                >
                  <span
                    className={`font-mono text-[12px] font-medium ${
                      isFound
                        ? 'text-[#355f9e]'
                        : isMid
                          ? 'text-[#5046e5]'
                          : !inRange
                            ? 'text-[#4b5169] line-through'
                            : 'text-[#242638]'
                    }`}
                  >
                    {val}
                  </span>
                  <span className="font-mono text-[9px] text-[#4b5169]">{idx}</span>
                </div>
              );
            })}
          </div>
          </div>

          {/* Legend */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-4 text-[10px] text-[#4b5169]">
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-[2px] border border-[#242638]/25 bg-white" aria-hidden="true" />
              Search range
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-[2px] border border-[#5046e5] bg-[#6b58df]/15" aria-hidden="true" />
              Current mid
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-[2px] border border-[#355f9e] bg-[#4f7fc4]/15" aria-hidden="true" />
              Target found
            </span>
          </div>
        </div>

        {/* Current Comparison Card */}
        <div className="rounded-[8px] border border-[#242638]/12 bg-[#f2f3f7] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
              CURRENT COMPARISON
            </span>
            <span className="font-mono text-[10px] font-medium text-[#4b5169]">
              {activeStep ? `STEP ${activeStep.iteration} OF ${totalSteps}` : 'READY WHEN YOU ARE'}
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
                {target}
              </span>
              <span className="ml-auto rounded-[5px] border border-[#4f7fc4]/28 bg-white px-2 py-0.5 text-[11px] font-medium text-[#355f9e]">
                {activeStep.decision}
              </span>
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-2 text-[12px] font-normal text-[#242638]/85">
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#5046e5]" aria-hidden="true" />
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
            <Code2 className="h-3.5 w-3.5 text-[#5046e5]" aria-hidden="true" />
            Search trace
          </span>
          <span className="flex items-center gap-1 text-[10px] text-[#4b5169]">
            Revealed as you learn
            {traceOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </button>

        {traceOpen && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left font-mono text-[10px]">
              <thead>
                <tr className="border-b border-[#242638]/12 text-[8px] font-medium tracking-[0.04em] text-[#4b5169]">
                  <th className="py-1.5 pr-2">STEP</th>
                  <th className="py-1.5 px-1.5">LOW</th>
                  <th className="py-1.5 px-1.5">HIGH</th>
                  <th className="py-1.5 px-1.5">MID</th>
                  <th className="py-1.5 px-1.5">VALUE</th>
                  <th className="py-1.5 pl-1.5">UPDATE</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: Math.max(1, totalSteps) }, (_, idx) => {
                  const row = visibleIterations[idx];
                  if (!row) {
                    return (
                      <tr
                        key={idx}
                        className="border-b border-[#242638]/10 last:border-b-0"
                      >
                        <td className="py-2 pr-2 tracking-[2px] text-[#4b5169]">•••</td>
                        <td colSpan={5} className="py-2 font-sans text-[10px] text-[#4b5169]">
                          Reveal the next step as you reason
                        </td>
                      </tr>
                    );
                  }
                  const isCurrent = idx === clampedStep - 1;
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
                          row.decision === 'Target found'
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
            <span className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
              ITEMS INSPECTED
            </span>
            <strong className="font-mono text-[14px] font-medium text-[#242638]">
              {clampedStep}
              <small className="ml-0.5 text-[11px] font-normal text-[#4b5169]">
                / {array.length}
              </small>
            </strong>
          </div>
          <div className="h-7 w-px bg-[#242638]/12" />
          <div className="flex flex-1 flex-col gap-0.5">
            <span className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
              TARGET POSITION
            </span>
            {isComplete ? (
              <strong className="font-mono text-[13px] font-medium text-[#355f9e]">
                {traceInfo.foundIndex === -1
                  ? 'Not found (-1)'
                  : `Index ${traceInfo.foundIndex}`}
              </strong>
            ) : (
              <strong className="text-[12px] font-medium text-[#5046e5]">
                Discovering
              </strong>
            )}
          </div>
        </div>

        {/* Result Banner when complete */}
        {isComplete && (
          <div className="mt-2.5 flex items-start gap-2.5 rounded-[7px] border border-[#4f7fc4]/25 bg-[#4f7fc4]/8 p-2.5">
            <div className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] bg-white text-[#4f7fc4]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4f7fc4]">
                COMPLETE TRACE
              </div>
              <p className="mt-0.5 text-[12px] font-normal text-[#242638]/80">
                {traceInfo.foundIndex === -1
                  ? `Target ${target} not found (-1) after ${traceInfo.middleElementsInspected} middle inspection${traceInfo.middleElementsInspected === 1 ? '' : 's'}.`
                  : `Target ${target} found at index ${traceInfo.foundIndex} after ${traceInfo.middleElementsInspected} middle inspection${traceInfo.middleElementsInspected === 1 ? '' : 's'} (midpoints ${traceInfo.iterations.map((i) => i.mid).join(', ')}).`}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>

      {/* Search Progress Card */}
      <section
        aria-label="Search Progress"
        className="overflow-hidden rounded-[11px] border border-[#242638]/12 bg-white p-4 shadow-[0_8px_28px_rgba(36,38,56,0.05)]"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
              PROGRESS
            </div>
            <h3 className="mt-0.5 text-[14px] font-semibold tracking-[-0.015em] text-[#242638]">
              {totalSteps}-step search trace
            </h3>
          </div>
          <span className="rounded-[6px] border border-[#635bff]/22 bg-[#f4f4fb] px-2 py-0.5 font-mono text-[11px] font-medium text-[#5046e5]">
            {clampedStep} / {totalSteps}
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#242638]/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#5046e5] to-[#355f9e] transition-all duration-300"
            style={{
              width: `${totalSteps > 0 ? Math.round((clampedStep / totalSteps) * 100) : 0}%`,
            }}
          />
        </div>

        <ol className="mt-3.5 space-y-2">
          {traceInfo.iterations.map((item) => {
            const unlocked = clampedStep >= item.iteration;
            const isCurrent =
              runStatus === 'active' && clampedStep === item.iteration - 1;
            return (
              <li
                key={item.iteration}
                className={`flex items-center gap-2.5 rounded-[8px] border px-3 py-2 text-[12px] transition ${
                  unlocked
                    ? 'border-[#5046e5]/25 bg-[#f4f4fb]'
                    : isCurrent
                      ? 'border-[#242638]/16 bg-white'
                      : 'border-[#242638]/12 bg-[#f4f4fb]/60'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-medium ${
                    unlocked
                      ? 'bg-[#5046e5] text-white'
                      : isCurrent
                        ? 'border border-[#5046e5]/45 bg-white text-[#5046e5]'
                        : 'border border-[#242638]/20 bg-white text-[#4b5169]'
                  }`}
                >
                  {unlocked ? '✓' : item.iteration}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-[#242638]">
                    Iteration {item.iteration}
                  </div>
                  <div className="truncate font-mono text-[11px] text-[#4b5169]">
                    {unlocked
                      ? `Range [${item.low}..${item.high}], mid = ${item.mid} (${item.arrayMid})`
                      : 'Locked until reasoned'}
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
