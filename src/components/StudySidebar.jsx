import React, { useState } from 'react';
import {
  BookOpenText,
  FilePenLine,
  Clock,
  Sparkles,
  Languages,
  Bookmark,
  Highlighter,
  Download,
  BookmarkPlus,
  Loader2,
  AlertTriangle,
  X,
  ChevronDown,
  Play,
  SlidersHorizontal,
  CheckCircle2,
  Volume2,
} from 'lucide-react';
import {
  TRANSLATION_TARGET_LANGUAGES,
  normalizeTranslatorLangCode,
} from '../utils/translator';

export default function StudySidebar({
  hasActiveText,
  activeTab,
  onChangeTab,
  detectedLanguage,
  smartSpeechEnabled,
  totalWords,
  totalSentences,
  estimatedMinutes,
  onOpenSummary,
  translation,
  skimMode,
  onChangeSkimMode,
  isFlaggedActive,
  flaggedCount,
  onToggleFlagSentence,
  onPlayFlaggedOnly,
  readingRuler,
  onToggleReadingRuler,
  onSaveToLibrary,
  justSaved,
  onOpenExport,
  onOpenSettings,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const detectedLangShort = normalizeTranslatorLangCode(
    detectedLanguage?.locale || 'en-US'
  ).toUpperCase();
  const translatedTargetShort = translation?.targetCodeResult
    ? normalizeTranslatorLangCode(translation.targetCodeResult).toUpperCase()
    : '';

  return (
    <aside
      aria-label="Study and reading tools sidebar"
      className="w-full lg:sticky lg:top-[76px] lg:self-start"
    >
      {/* Mobile/Tablet Collapsible Toggle Header */}
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-expanded={mobileOpen}
        className="mb-2 flex min-h-11 w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-left text-xs font-semibold text-[var(--text-primary)] shadow-xs lg:hidden"
      >
        <span className="inline-flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Study &amp; Reading Tools</span>
          {hasActiveText && (
            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-text)]">
              {detectedLangShort}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-150 ${
            mobileOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Sidebar Card */}
      <div
        className={`${
          mobileOpen ? 'block' : 'hidden'
        } space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] shadow-xs transition-colors lg:block`}
      >
        {/* Section 1: View Switch & Document Overview */}
        <div className="space-y-2.5">
          <div
            role="tablist"
            aria-label="Document view mode"
            className="grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'read'}
              onClick={() => onChangeTab('read')}
              className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition ${
                activeTab === 'read'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpenText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Read Aloud</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'edit'}
              onClick={() => onChangeTab('edit')}
              className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition ${
                activeTab === 'edit'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FilePenLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Text</span>
            </button>
          </div>

          {hasActiveText && (
            <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                  {detectedLanguage?.label} ({detectedLanguage?.locale})
                </span>
                {smartSpeechEnabled && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    <Sparkles
                      className="h-2.5 w-2.5 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    Smart Speech
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <span>{totalWords.toLocaleString()} words</span>
                <span aria-hidden="true">•</span>
                <span>{totalSentences} sentences</span>
                <span aria-hidden="true">•</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  ~{estimatedMinutes} min
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Section 2: Study & Comprehension Tools */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3.5">
          <h2 className="text-[11px] font-bold tracking-wider text-[var(--text-secondary)] uppercase">
            Study Tools
          </h2>

          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenSummary}
              disabled={!hasActiveText}
              aria-label="Summarize Document"
              className="flex min-h-10 w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-text)] transition hover:opacity-90 disabled:opacity-40"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Summarize</span>
              </span>
              <span className="text-[10px] font-medium opacity-80">TL;DR · Notes</span>
            </button>

            <button
              type="button"
              onClick={translation.onTogglePanel}
              disabled={!hasActiveText}
              aria-expanded={translation.showPanel}
              className={`flex min-h-10 w-full items-center justify-between rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                translation.showPanel || translation.isViewingTranslated
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Languages className="h-4 w-4" aria-hidden="true" />
                <span>Translate</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  translation.showPanel || translation.isViewingTranslated
                    ? 'bg-black/20 text-[var(--accent-contrast)]'
                    : 'bg-[var(--bg-surface)] text-[var(--accent-text)]'
                }`}
              >
                {translation.isViewingTranslated && translatedTargetShort
                  ? `${detectedLangShort}→${translatedTargetShort}`
                  : detectedLangShort}
              </span>
            </button>

            {/* Inline Expandable Translate Bar inside Sidebar */}
            {translation.showPanel && hasActiveText && (
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-2.5">
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Source: <strong className="text-[var(--text-primary)]">{translation.sourceLabel}</strong> (
                  {normalizeTranslatorLangCode(translation.sourceLocale)})
                </div>

                <select
                  id="translation-target-selector"
                  aria-label="Target translation language"
                  value={translation.targetCode}
                  onChange={(e) => translation.onChangeTarget(e.target.value)}
                  disabled={translation.isTranslating}
                  className="min-h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50"
                >
                  {TRANSLATION_TARGET_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>

                {translation.targetCode !== 'original' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={translation.onTranslate}
                        disabled={translation.isTranslating || translation.isPreparingVoice}
                        className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-2.5 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
                      >
                        {translation.isTranslating ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            <span>
                              {translation.progress?.total > 0
                                ? `${translation.progress.completed || translation.progress.current || 1}/${translation.progress.total}`
                                : 'Translating...'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Translate &amp; Match Voice</span>
                          </>
                        )}
                      </button>
                      {translation.isTranslating && (
                        <button
                          type="button"
                          onClick={translation.onCancel}
                          aria-label="Cancel translation"
                          className="inline-flex min-h-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-secondary)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {translation.onTranslateAndListen && (
                      <button
                        type="button"
                        onClick={translation.onTranslateAndListen}
                        disabled={translation.isTranslating || translation.isPreparingVoice}
                        className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--accent-text)] transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] disabled:opacity-50"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                        <span>Translate &amp; Listen</span>
                      </button>
                    )}
                  </div>
                )}

                {translation.voicePrepStatus && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium ${
                      translation.voicePrepStatus.state === 'downloading'
                        ? 'border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : translation.voicePrepStatus.state === 'ready'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700'
                          : 'border-amber-400/40 bg-amber-500/10 text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {translation.voicePrepStatus.state === 'downloading' ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                      ) : translation.voicePrepStatus.state === 'ready' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                      )}
                      <span className="leading-snug">{translation.voicePrepStatus.text}</span>
                    </div>
                    {translation.voicePrepStatus.state === 'downloading' && (
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-150"
                          style={{ width: `${translation.voicePrepStatus.percent || 0}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {translation.error && (
                  <p className="flex items-start gap-1.5 rounded-lg border border-red-400/40 bg-red-500/10 px-2 py-1.5 text-[11px] text-red-700">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{translation.error}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Skim Depth Selector */}
          <div className="space-y-1.5 pt-1">
            <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Skim Depth
            </span>
            <div
              role="group"
              aria-label="Skim depth"
              className="grid grid-cols-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5"
            >
              {[
                { id: 'full', label: 'Full', title: 'Full Read' },
                { id: 'headings', label: 'Headings', title: 'Headings Only' },
                { id: 'topics', label: 'Topic Sentences', title: 'Topic Sentences' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  aria-pressed={skimMode === opt.id}
                  onClick={() => onChangeSkimMode(opt.id)}
                  className={`min-h-8 rounded-lg px-1.5 text-[11px] font-semibold transition ${
                    skimMode === opt.id
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.id === 'topics' ? 'Topics' : opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Section 3: Reading Aids & Bookmarks */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3.5">
          <h2 className="text-[11px] font-bold tracking-wider text-[var(--text-secondary)] uppercase">
            Reading Aids
          </h2>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onToggleFlagSentence}
              disabled={!hasActiveText}
              aria-pressed={isFlaggedActive}
              title="Flag current sentence for review (Shortcut: B)"
              className={`flex min-h-10 w-full items-center justify-between rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                isFlaggedActive
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Bookmark
                  className={`h-4 w-4 ${
                    isFlaggedActive
                      ? 'fill-current text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                  aria-hidden="true"
                />
                <span>Flag (B)</span>
              </span>
              {flaggedCount > 0 && (
                <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-text)]">
                  {flaggedCount}
                </span>
              )}
            </button>

            {flaggedCount > 0 && (
              <button
                type="button"
                onClick={onPlayFlaggedOnly}
                aria-pressed={skimMode === 'flagged'}
                className={`flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                  skimMode === 'flagged'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                    : 'border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:opacity-85'
                }`}
              >
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Play Flagged Only ({flaggedCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleReadingRuler}
              disabled={!hasActiveText}
              aria-pressed={Boolean(readingRuler)}
              title="Toggle Dyslexia Reading Ruler"
              className={`flex min-h-10 w-full items-center justify-between rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                readingRuler
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Highlighter
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>Dyslexia Ruler</span>
              </span>
              <span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">
                {readingRuler ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* Section 4: Save, Export & Voice Settings */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSaveToLibrary}
              disabled={!hasActiveText}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] disabled:opacity-40"
            >
              <BookmarkPlus
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>{justSaved ? 'Saved!' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenExport}
              disabled={!hasActiveText}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] disabled:opacity-40"
            >
              <Download
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>Export Audio</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
          >
            <SlidersHorizontal
              className="h-3.5 w-3.5 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <span>Voice, Speed &amp; Theme Drawer</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
