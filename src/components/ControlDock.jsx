import React, { useState } from 'react';
import {
  ChevronDown,
  Sliders,
  Sparkles,
  Accessibility,
  BookmarkPlus,
  Download,
  FolderOutput,
} from 'lucide-react';
import PlaybackControls from './PlaybackControls';
import NormalizationPanel from './NormalizationPanel';
import AccessibilityPanel from './AccessibilityPanel';

function AccordionSection({ title, icon: Icon, defaultOpen = true, badge, children }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-[var(--bg-surface-muted)]"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          <span className="truncate text-sm font-semibold text-[var(--text-primary)]">{title}</span>
          {badge && (
            <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-text)]">
              {badge}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>
      {open && <div className="border-t border-[var(--border-subtle)] p-4">{children}</div>}
    </section>
  );
}

export default function ControlDock({
  playbackProps,
  normalizationSettings,
  onNormalizationChange,
  onOpenDictionary,
  dictionaryCount,
  previewSentence,
  customDictionary,
  acronyms,
  accessibility,
  onAccessibilityChange,
  onSaveToLibrary,
  onOpenExport,
  hasText,
  justSaved,
}) {
  const activeRulesCount = normalizationSettings.enabled
    ? [
        'normalizeUrls',
        'stripMarkdown',
        'expandAbbreviations',
        'expandAcronyms',
        'normalizeStemNotation',
        'convertTables',
        'useCustomDictionary',
      ].filter((k) => Boolean(normalizationSettings[k])).length
    : 0;

  const normalizationBadge = normalizationSettings.enabled
    ? `${activeRulesCount} ${activeRulesCount === 1 ? 'Rule' : 'Rules'} Active`
    : 'Off';

  const accessibilityBadges = [];
  if (accessibility.bionicReading) accessibilityBadges.push('Bionic ON');
  if (accessibility.focusMode) accessibilityBadges.push('Focus ON');
  if (accessibility.readingRuler) accessibilityBadges.push('Ruler ON');
  const accessibilityBadge =
    accessibilityBadges.length > 0
      ? accessibilityBadges.join(' · ')
      : `${accessibility.fontSize}px`;

  return (
    <aside
      id="control-dock"
      aria-label="Speech and accessibility controls"
      className="space-y-3.5"
    >
      {/* Primary Always-Visible Card: Playback Transport, Waveform, Language, Voice & Speed */}
      <AccordionSection title="Voice & Playback" icon={Sliders} defaultOpen>
        <PlaybackControls {...playbackProps} />
      </AccordionSection>

      {/* Secondary Progressive-Disclosure Accordion: Speech Normalization */}
      <AccordionSection
        title="Speech Normalization"
        icon={Sparkles}
        defaultOpen={false}
        badge={normalizationBadge}
      >
        <NormalizationPanel
          settings={normalizationSettings}
          onChange={onNormalizationChange}
          onOpenDictionary={onOpenDictionary}
          dictionaryCount={dictionaryCount}
          previewSentence={previewSentence}
          customDictionary={customDictionary}
          acronyms={acronyms}
        />
      </AccordionSection>

      {/* Secondary Progressive-Disclosure Accordion: Accessibility & Visual Comfort */}
      <AccordionSection
        title="Accessibility & Visual Comfort"
        icon={Accessibility}
        defaultOpen
        badge={accessibilityBadge}
      >
        <AccessibilityPanel
          accessibility={accessibility}
          onChange={onAccessibilityChange}
        />
      </AccordionSection>

      {/* Secondary Progressive-Disclosure Accordion: Save & Export */}
      <AccordionSection
        title="Save & Export"
        icon={FolderOutput}
        defaultOpen
        badge={justSaved ? 'Saved' : undefined}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onSaveToLibrary}
            disabled={!hasText}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] active:scale-95 disabled:opacity-40"
          >
            <BookmarkPlus className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{justSaved ? 'Saved!' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            disabled={!hasText}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] active:scale-95 disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Export Audio</span>
          </button>
        </div>
      </AccordionSection>
    </aside>
  );
}
