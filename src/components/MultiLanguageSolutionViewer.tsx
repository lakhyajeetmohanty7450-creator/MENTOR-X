import { Check, Code2, Copy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { SolutionLanguage, SolutionTemplate } from '../../shared/types';

interface MultiLanguageSolutionViewerProps {
  runStatus: 'active' | 'completed';
  templates?: SolutionTemplate[];
}

const KEYWORDS = new Set([
  'def',
  'if',
  'elif',
  'else',
  'not',
  'return',
  'while',
  'public',
  'class',
  'static',
  'int',
  'const',
  'null',
  'function',
  'let',
  'new',
  'true',
  'false',
]);

function highlightCodeLine(line: string): ReactNode[] {
  if (line.trimStart().startsWith('#include')) {
    return [
      <span key="inc" className="text-[#355f9e]">
        {line}
      </span>,
    ];
  }

  const tokens = line.split(/(\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+\b)/g);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (KEYWORDS.has(tok)) {
      return (
        <span key={i} className="font-medium text-[#5046e5]">
          {tok}
        </span>
      );
    }
    if (/^\d+$/.test(tok)) {
      return (
        <span key={i} className="text-[#0f766e]">
          {tok}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

export function MultiLanguageSolutionViewer({
  runStatus,
  templates,
}: MultiLanguageSolutionViewerProps) {
  const [selectedLang, setSelectedLang] = useState<SolutionLanguage>('python');
  const [copiedLang, setCopiedLang] = useState<SolutionLanguage | null>(null);
  const [copyAnnouncement, setCopyAnnouncement] = useState('');

  if (runStatus !== 'completed' || !templates || templates.length === 0) {
    return null;
  }

  const active =
    templates.find((t) => t.language === selectedLang) ?? templates[0];

  async function handleCopy() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(active.code);
      }
      setCopiedLang(active.language);
      setCopyAnnouncement(`${active.label} code copied to clipboard.`);
      setTimeout(() => {
        setCopiedLang((prev) => (prev === active.language ? null : prev));
      }, 2000);
    } catch {
      setCopyAnnouncement('Unable to copy code automatically.');
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    if (!templates) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedLang(templates[(idx + 1) % templates.length].language);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedLang(
        templates[(idx - 1 + templates.length) % templates.length].language,
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedLang(templates[0].language);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSelectedLang(templates[templates.length - 1].language);
    }
  }

  const isCopied = copiedLang === active.language;

  return (
    <section
      aria-label="Learn the Implementation"
      className="mt-3 rounded-[9px] border border-[#242638]/12 bg-white p-3.5"
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[#5046e5]/22 bg-[#f4f4fb] text-[#5046e5]">
          <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h4 className="text-[13px] font-semibold tracking-[-0.01em] text-[#242638]">
            Learn the Implementation
          </h4>
          <p className="mt-0.5 text-[12px] font-normal text-[#4b5169]">
            See how Binary Search works in different programming languages.
          </p>
        </div>
      </div>

      {/* Language Tabs */}
      <div
        role="tablist"
        aria-label="Programming languages"
        className="mt-3 flex flex-wrap gap-1.5"
      >
        {templates.map((tpl, idx) => {
          const isSelected = tpl.language === active.language;
          return (
            <button
              key={tpl.language}
              type="button"
              role="tab"
              id={`lang-tab-${tpl.language}`}
              aria-selected={isSelected}
              aria-controls={`lang-panel-${tpl.language}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setSelectedLang(tpl.language)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`rounded-[6px] border px-2.5 py-1 text-[11px] font-medium transition ${
                isSelected
                  ? 'border-[#5046e5] bg-[#5046e5] text-white'
                  : 'border-[#242638]/15 bg-[#f4f4fb] text-[#242638] hover:border-[#5046e5]/40'
              }`}
            >
              {tpl.label}
            </button>
          );
        })}
      </div>

      {/* Selected Language Panel */}
      <div
        role="tabpanel"
        id={`lang-panel-${active.language}`}
        aria-labelledby={`lang-tab-${active.language}`}
        className="mt-3"
      >
        <div className="overflow-hidden rounded-[8px] border border-[#242638]/12 bg-[#f8f9fc]">
          <div className="flex items-center justify-between border-b border-[#242638]/10 bg-[#f4f4fb] px-3 py-1.5">
            <span className="font-mono text-[11px] font-medium text-[#4b5169]">
              {active.label}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label={`Copy ${active.label} code`}
              className="inline-flex items-center gap-1 rounded-[5px] border border-[#242638]/15 bg-white px-2 py-1 text-[11px] font-medium text-[#242638] transition hover:border-[#5046e5]/45 hover:text-[#5046e5]"
            >
              {isCopied ? (
                <>
                  <Check className="h-3 w-3 text-[#0f766e]" aria-hidden="true" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>

          <pre className="overflow-x-auto p-3 font-mono text-[11.5px] leading-[1.6] text-[#1e2235]">
            <code>
              {active.code.split('\n').map((line, lineIdx) => (
                <div key={lineIdx}>{highlightCodeLine(line)}</div>
              ))}
            </code>
          </pre>
        </div>

        <p className="mt-2.5 text-[12px] font-normal leading-[1.55] text-[#242638]/85">
          {active.explanation}
        </p>

        <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-medium">
          <span className="rounded-[5px] border border-[#242638]/12 bg-[#f4f4fb] px-2 py-0.5 font-mono text-[#5046e5]">
            Time complexity: {active.timeComplexity}
          </span>
          <span className="rounded-[5px] border border-[#242638]/12 bg-[#f4f4fb] px-2 py-0.5 font-mono text-[#355f9e]">
            Space complexity: {active.spaceComplexity}
          </span>
        </div>
      </div>

      <div className="sr-only" aria-live="polite">
        {copyAnnouncement}
      </div>
    </section>
  );
}
