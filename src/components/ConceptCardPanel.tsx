import { BookOpen, ChevronDown, ChevronUp, Code2, Target } from 'lucide-react';
import { useState } from 'react';
import {
  OFFICIAL_ARRAY,
  OFFICIAL_CONCEPT_CARD,
  OFFICIAL_TARGET,
} from '../../shared/conceptCard';
import type { CustomExerciseState, PracticeMode } from '../../shared/types';

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded border border-[#242638]/12 bg-[#f2f3f7] px-1.5 py-0.5 font-mono text-[11px] text-[#4f7fc4]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

interface ConceptCardPanelProps {
  mode?: PracticeMode;
  customExercise?: CustomExerciseState | null;
}

export function ConceptCardPanel({
  mode = 'official',
  customExercise = null,
}: ConceptCardPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const displayArray =
    mode === 'custom' && customExercise ? customExercise.array : OFFICIAL_ARRAY;
  const displayTarget =
    mode === 'custom' && customExercise ? customExercise.target : OFFICIAL_TARGET;

  return (
    <section
      aria-label="Official Concept Card and Practice Problem"
      className="flex h-full flex-col overflow-hidden rounded-[11px] border border-[#242638]/12 bg-white shadow-[0_8px_28px_rgba(36,38,56,0.05)]"
    >
      {/* Panel Heading */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex min-h-[64px] w-full items-center gap-2.5 border-b border-[#242638]/12 px-[17px] text-left transition hover:bg-[#f2f3f7]/50"
      >
        <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] border border-[#6b58df]/22 bg-[#f2f3f7] text-[#5046e5]">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
            REFERENCE MATERIAL
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.015em] text-[#242638]">
            {OFFICIAL_CONCEPT_CARD.title}
          </span>
        </span>
        <span className="text-[#4b5169]" aria-hidden="true">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      <div className="flex flex-1 flex-col gap-4 p-4">
        {/* Official Practice Problem — Always Visible */}
        <div
          aria-label="Official Practice Problem"
          className="rounded-[8px] border border-[#242638]/12 bg-[#f2f3f7] p-3.5"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#5046e5]" aria-hidden="true" />
            <span>{mode === 'custom' ? 'CUSTOM EXERCISE' : 'CURRENT EXERCISE'}</span>
          </div>

          <div className="mt-2.5 flex flex-col gap-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[#4b5169]">Array</span>
              <code className="max-w-full break-words rounded border border-[#242638]/12 bg-white px-2 py-1 font-mono text-[11px] font-normal text-[#355f9e]">
                [{displayArray.join(', ')}]
              </code>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[#4b5169]">Target</span>
              <code className="rounded border border-[#6b58df]/25 bg-white px-2.5 py-0.5 font-mono text-[12px] font-medium text-[#5046e5]">
                {displayTarget}
              </code>
            </div>
          </div>

          <div className="mt-3 border-t border-[#242638]/10 pt-2.5">
            <div className="text-[10px] font-medium tracking-[0.07em] text-[#4b5169]">
              EXPLAIN IN YOUR RESPONSE:
            </div>
            <ol className="mt-1.5 space-y-1 text-[12px] font-normal leading-[1.55] text-[#242638]/80">
              {OFFICIAL_CONCEPT_CARD.learnerMustExplain.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-mono text-[11px] font-medium text-[#6b58df]">
                    {idx + 1}.
                  </span>
                  <span>{renderInlineCode(item)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Collapsible Official Concept Card Material */}
        {expanded && (
          <div className="flex flex-col gap-4">
            {/* Concept Banner */}
            <div className="flex items-center gap-2.5 rounded-[8px] border border-[#242638]/12 bg-[#f2f3f7] p-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] border border-[#6b58df]/22 bg-white text-[#5046e5]">
                <Code2 className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                  ALGORITHM · SEARCH
                </div>
                <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[#242638]">
                  Binary search
                </h2>
              </div>
            </div>

            {/* Learning Objective */}
            <div className="border-l-2 border-[#5046e5] pl-3">
              <div className="flex items-center gap-1 text-[10px] font-medium tracking-[0.08em] text-[#5046e5]">
                <Target className="h-3 w-3" aria-hidden="true" />
                LEARNING OBJECTIVE
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12.5px] font-normal leading-[1.6] text-[#242638]/85">
                {OFFICIAL_CONCEPT_CARD.learningObjectives.map((obj, idx) => (
                  <li key={idx}>{obj}</li>
                ))}
              </ul>
            </div>

            {/* What is Binary Search? */}
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                WHAT IS BINARY SEARCH?
              </div>
              <div className="mt-1.5 space-y-1.5 text-[12.5px] font-normal leading-[1.6] text-[#242638]/85">
                {OFFICIAL_CONCEPT_CARD.whatIsBinarySearch.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </div>

            {/* How does it work? */}
            <div>
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4b5169]">
                HOW DOES IT WORK?
              </div>
              <p className="mt-1 text-[12px] font-normal text-[#4b5169]">
                {OFFICIAL_CONCEPT_CARD.howItWorksIntro}
              </p>
              <ol className="mt-2 space-y-2 text-[12.5px] font-normal leading-[1.6] text-[#242638]/80">
                {OFFICIAL_CONCEPT_CARD.howItWorksSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border border-[#242638]/12 bg-[#f2f3f7] font-mono text-[10px] font-medium text-[#4f7fc4]">
                      {idx + 1}
                    </span>
                    <div>
                      <div>{renderInlineCode(step)}</div>
                      {idx === 2 && (
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px]">
                          {OFFICIAL_CONCEPT_CARD.comparisonRules.map((rule, rIdx) => (
                            <li key={rIdx}>{renderInlineCode(rule)}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Important Points */}
            <div className="rounded-[8px] border border-[#242638]/12 bg-[#f2f3f7] p-3">
              <div className="text-[10px] font-medium tracking-[0.08em] text-[#4f7fc4]">
                IMPORTANT POINTS
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px] font-normal leading-[1.6] text-[#242638]/80">
                {OFFICIAL_CONCEPT_CARD.importantPoints.map((pt, idx) => (
                  <li key={idx}>{renderInlineCode(pt)}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
