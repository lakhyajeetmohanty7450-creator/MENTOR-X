import { Award, Compass, RotateCcw } from 'lucide-react';
import type { PublicRunState, SolutionTemplate } from '../../shared/types';
import { MultiLanguageSolutionViewer } from './MultiLanguageSolutionViewer';

interface SummaryPanelProps {
  runState: PublicRunState;
  solutionTemplates?: SolutionTemplate[];
  onNewRun: () => void;
}

export function SummaryPanel({
  runState,
  solutionTemplates,
  onNewRun,
}: SummaryPanelProps) {
  if (runState.runStatus !== 'completed' || !runState.understandingLabel) {
    return null;
  }

  return (
    <section
      aria-label="Understanding Summary"
      className="rounded-[10px] border border-[#6b58df]/25 bg-[#f2f3f7] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#6b58df]/25 bg-white text-[#5046e5]">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="text-[10px] font-medium tracking-[0.08em] text-[#5046e5]">
              RUN COMPLETE • {runState.turnCount} OF {runState.maxTurns} TURNS
            </div>
            <h3 className="text-[14px] font-semibold tracking-[-0.015em] text-[#242638]">
              Understanding Summary
            </h3>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#6b58df]/25 bg-white px-2.5 py-1 text-[11px] font-medium text-[#5046e5]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5046e5]" aria-hidden="true" />
          {runState.understandingLabel}
        </span>
      </div>

      {runState.evidenceSummary && (
        <div className="mt-3 rounded-[8px] border border-[#242638]/12 bg-white p-3">
          <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
            EVIDENCE
          </div>
          <p className="mt-1 text-[12.5px] font-normal leading-[1.6] text-[#242638]/85">
            {runState.evidenceSummary}
          </p>
        </div>
      )}

      {runState.nextStep && (
        <div className="mt-2.5 flex items-start gap-2.5 rounded-[8px] border border-[#242638]/12 bg-white p-3">
          <div className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] bg-[#f2f3f7] text-[#5046e5]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[10px] font-medium tracking-[0.08em] text-[#5046e5]">
              RECOMMENDED NEXT STEP
            </div>
            <p className="mt-0.5 text-[12.5px] font-normal leading-[1.6] text-[#242638]/85">
              {runState.nextStep}
            </p>
          </div>
        </div>
      )}

      <MultiLanguageSolutionViewer
        runStatus={runState.runStatus}
        templates={solutionTemplates}
      />

      <button
        type="button"
        onClick={onNewRun}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-[7px] bg-[#5046e5] px-3.5 py-2.5 text-[12px] font-medium text-white transition hover:bg-[#4338ca] focus:outline-none focus:ring-2 focus:ring-[#5046e5]/40"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Start New Run
      </button>
    </section>
  );
}
