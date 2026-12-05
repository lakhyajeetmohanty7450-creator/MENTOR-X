import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BINARY_SEARCH_TEMPLATES } from '../server/solutionTemplates';
import { App } from './App';
import { AdaptiveTraceVisualizer } from './components/AdaptiveTraceVisualizer';
import { MultiLanguageSolutionViewer } from './components/MultiLanguageSolutionViewer';
import { SummaryPanel } from './components/SummaryPanel';

describe('MENTOR-X Accessibility Regression Suite', () => {
  it('App renders skip link, semantic landmarks, progressbar, and accessible mobile tablist', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('href="#main-content"');
    expect(html).toContain('id="main-content"');
    expect(html).toContain('aria-label="Primary Navigation"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('aria-label="Your explanation"');
    expect(html).toContain('aria-label="Send explanation"');
  });

  it('AdaptiveTraceVisualizer renders accessible array cells and live region without premature reveal', () => {
    const html = renderToStaticMarkup(
      <AdaptiveTraceVisualizer revealedTraceStep={1} runStatus="active" />,
    );
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('role="list"');
    expect(html).toContain('aria-label="Binary search array elements"');
    expect(html).toContain('Index 4, value 23, mid, in search range');
    expect(html).toContain('Search trace step 1 of 3');
    // Must not expose iteration 2 or 3 decisions prematurely
    expect(html).not.toContain('Target smaller; high = 5');
    expect(html).not.toContain('Target 31 found at index 5');
    expect(html).not.toContain('>Index 5<');
  });

  it('SummaryPanel renders accessible summary heading and Start New Run action', () => {
    const html = renderToStaticMarkup(
      <SummaryPanel
        runState={{
          mode: 'official',
          runId: 'r1',
          turnCount: 1,
          maxTurns: 3,
          hintCount: 0,
          maxHints: 2,
          clarificationUsed: false,
          solutionRevealed: false,
          runStatus: 'completed',
          understandingLabel: 'Demonstrated Understanding',
          nextStep: 'Try tracing Binary Search when the target is absent.',
          evidenceSummary: 'Complete explanation on turn 1.',
          revealedTraceStep: 3,
          conversationHistory: [],
          previousMisconceptions: [],
        }}
        onNewRun={() => undefined}
      />,
    );
    expect(html).toContain('aria-label="Understanding Summary"');
    expect(html).toContain('Demonstrated Understanding');
    expect(html).toContain('Start New Run');
  });

  it('MultiLanguageSolutionViewer stays locked during active session and renders accessible tabs when completed', () => {
    const templates = [...BINARY_SEARCH_TEMPLATES];
    const lockedHtml = renderToStaticMarkup(
      <MultiLanguageSolutionViewer runStatus="active" templates={templates} />,
    );
    expect(lockedHtml).toBe('');

    const unlockedHtml = renderToStaticMarkup(
      <MultiLanguageSolutionViewer runStatus="completed" templates={templates} />,
    );
    expect(unlockedHtml).toContain('Learn the Implementation');
    expect(unlockedHtml).toContain(
      'See how Binary Search works in different programming languages.',
    );
    expect(unlockedHtml).toContain('role="tablist"');
    expect(unlockedHtml).toContain('role="tab"');
    expect(unlockedHtml).toContain('Python');
    expect(unlockedHtml).toContain('Java');
    expect(unlockedHtml).toContain('C++');
    expect(unlockedHtml).toContain('JavaScript');
    expect(unlockedHtml).toContain('aria-label="Copy Python code"');
    expect(unlockedHtml).toContain('Time complexity: O(log n)');
    expect(unlockedHtml).toContain('Space complexity: O(1)');
    expect(unlockedHtml).toContain('aria-live="polite"');
  });
});
