import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Volume2,
  MousePointerClick,
  Play,
  Plus,
  Sparkles,
  Bookmark,
  ShieldCheck,
  FilePenLine,
  History,
} from 'lucide-react';
import UploadZone from './UploadZone';
import { WORKSPACE_THEMES } from '../utils/themeTokens';

export const THEME_STYLES = WORKSPACE_THEMES;

const LINE_HEIGHT_MAP = {
  normal: '1.6',
  relaxed: '1.8',
  extra: '2.2',
};

function renderBionicWord(wordText, enabled) {
  if (!enabled || !wordText) return wordText;

  const hasComplexCombining = /[\u0900-\u0D7F]/.test(wordText);
  if (hasComplexCombining) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      const graphemes = Array.from(segmenter.segment(wordText), (s) => s.segment);
      if (graphemes.length <= 1) return <strong className="font-bold">{wordText}</strong>;
      const splitCount = Math.max(1, Math.ceil(graphemes.length * 0.45));
      return (
        <>
          <strong className="font-bold">{graphemes.slice(0, splitCount).join('')}</strong>
          <span>{graphemes.slice(splitCount).join('')}</span>
        </>
      );
    }
    return wordText;
  }

  const match = wordText.match(/^([^A-Za-z0-9]*)([A-Za-z0-9]+)(.*)$/);
  if (!match) return wordText;

  const [, lead, core, trail] = match;
  const splitIdx = core.length <= 2 ? 1 : Math.ceil(core.length * 0.45);
  return (
    <>
      {lead}
      <strong className="font-bold">{core.slice(0, splitIdx)}</strong>
      {core.slice(splitIdx)}
      {trail}
    </>
  );
}

function getPreviewSnippet(sentenceText) {
  if (!sentenceText) return '';
  const words = sentenceText.trim().split(/\s+/);
  const head = words.slice(0, 6).join(' ');
  return words.length > 6 ? `${head}…` : head;
}

export default function ReaderStage({
  documentData,
  telemetry,
  status,
  accessibility,
  onWordClick,
  onProgressScrub,
  onReadSelection,
  onAddPronunciation,
  onAskAboutSelection,
  translationBanner,
  missingVoiceBanner,
  skimMode = 'full',
  flaggedSentences = [],
  onToggleFlagSentence,
  onPlayFlaggedOnly,
  onFileParsed,
  onStartPasteText,
  latestSavedDoc = null,
  onResumeSavedSession,
  onboardingSamples = [],
  onSelectSample,
}) {
  const theme = THEME_STYLES[accessibility.theme] || THEME_STYLES.cream;
  const stageRef = useRef(null);
  const articleRef = useRef(null);
  const activeSentenceRef = useRef(null);
  const isScrubbingRef = useRef(false);

  const [hoverScrub, setHoverScrub] = useState(null); // { sentenceIdx, percentX }
  const [selectionPill, setSelectionPill] = useState(null); // { text, top, left }
  const [rulerY, setRulerY] = useState(110);

  const flaggedSet = useMemo(
    () => new Set(Array.isArray(flaggedSentences) ? flaggedSentences : []),
    [flaggedSentences]
  );

  const { activeSentenceIndex, activeParagraphIndex, activeLocalWordIndex, progressPercent } =
    telemetry;

  const paragraphs = documentData?.paragraphs || [];
  const sentences = documentData?.sentences || [];

  // Smooth auto-scroll to keep active sentence centered while reading
  useEffect(() => {
    if (!activeSentenceRef.current) return;
    if (status !== 'playing' && status !== 'paused') return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    activeSentenceRef.current.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [activeSentenceIndex, status]);

  // Keep Dyslexia Reading Ruler aligned to active spoken sentence when enabled
  useEffect(() => {
    if (!accessibility.readingRuler || !activeSentenceRef.current || !articleRef.current) {
      return;
    }
    const artRect = articleRef.current.getBoundingClientRect();
    const sentRect = activeSentenceRef.current.getBoundingClientRect();
    if (artRect.height > 0) {
      const relCenter = sentRect.top - artRect.top + Math.min(sentRect.height, 44) / 2;
      setRulerY(Math.max(36, Math.min(artRect.height - 36, relCenter)));
    }
  }, [accessibility.readingRuler, activeSentenceIndex, activeLocalWordIndex]);

  // Selection floating quick-action pill
  const updateSelectionPill = useCallback(() => {
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || !articleRef.current || !stageRef.current) {
      setSelectionPill(null);
      return;
    }

    const selectedText = sel.toString().trim();
    if (!selectedText || selectedText.length < 2) {
      setSelectionPill(null);
      return;
    }

    const anchorNode = sel.anchorNode;
    const focusNode = sel.focusNode;
    if (
      !articleRef.current.contains(anchorNode) ||
      !articleRef.current.contains(focusNode)
    ) {
      setSelectionPill(null);
      return;
    }

    try {
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const stageRect = stageRef.current.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setSelectionPill(null);
        return;
      }

      const rawLeft = rect.left - stageRect.left + rect.width / 2;
      const clampedLeft = Math.max(115, Math.min(stageRect.width - 115, rawLeft));
      const top = Math.max(8, rect.top - stageRect.top - 48);

      setSelectionPill({
        text: selectedText,
        top,
        left: clampedLeft,
      });
    } catch {
      setSelectionPill(null);
    }
  }, []);

  useEffect(() => {
    const handleDocMouseDown = (e) => {
      if (e.target?.closest?.('[data-selection-pill]')) return;
      if (!articleRef.current?.contains(e.target)) {
        setSelectionPill(null);
      }
    };
    document.addEventListener('mousedown', handleDocMouseDown);
    return () => document.removeEventListener('mousedown', handleDocMouseDown);
  }, []);

  // Scrubber helpers
  const computeScrubFromEvent = (clientX, rect) => {
    if (!sentences.length || rect.width <= 0) return null;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.min(sentences.length - 1, Math.floor(ratio * sentences.length));
    return {
      sentenceIdx: idx,
      percentX: ratio * 100,
    };
  };

  if (!sentences.length) {
    return (
      <section
        aria-label="Document Workspace Onboarding"
        className="mx-auto max-w-3xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-sm transition-colors sm:p-8"
      >
        {/* 1. Clean Onboarding Header */}
        <div className="space-y-3 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
              <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              VoxRead Studio
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              100% Local Browser Processing — Files Never Leave Your Device
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Document Workspace
          </h1>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Upload a document or paste text to listen, summarize, translate, and study hands-free
          </p>
        </div>

        {/* 2. Primary Drag-and-Drop File Dropzone */}
        <div className="mt-6">
          <UploadZone onFileParsed={onFileParsed} theme={theme} />
        </div>

        {/* 3. Secondary Action Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStartPasteText}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] shadow-xs transition hover:bg-[var(--accent-hover)] active:scale-[0.98]"
          >
            <FilePenLine className="h-4 w-4" aria-hidden="true" />
            <span>Paste or Type Text</span>
          </button>

          {latestSavedDoc && onResumeSavedSession && (
            <button
              type="button"
              onClick={() => onResumeSavedSession(latestSavedDoc)}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition hover:opacity-85 active:scale-[0.98]"
            >
              <History
                className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span className="truncate">
                Resume Saved Session
                {latestSavedDoc.title ? `: ${latestSavedDoc.title}` : ''}
              </span>
            </button>
          )}
        </div>

        {/* 4. Compact Single-Row "Try a Campus Sample" Strip */}
        {onboardingSamples.length > 0 && (
          <div className="mt-7 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex flex-col items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                <Sparkles
                  className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                Try a Campus Sample
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2 sm:flex-nowrap">
                {onboardingSamples.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => onSelectSample?.(sample)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] active:scale-95"
                  >
                    <span>{sample.chipLabel || sample.category}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  const hoveredSentence =
    hoverScrub && sentences[hoverScrub.sentenceIdx]
      ? sentences[hoverScrub.sentenceIdx]
      : null;

  return (
    <div ref={stageRef} className="relative mx-auto w-full max-w-[72ch] space-y-3">
      {/* Interactive Segmented Sentence Scrubber */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <MousePointerClick
              className="h-3.5 w-3.5 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            Click any word to jump · Select phrase for quick actions
          </span>
          <span className="font-mono font-medium text-[var(--text-primary)]">
            {progressPercent}% read
          </span>
        </div>

        <div className="relative py-1">
          {hoverScrub && hoveredSentence && (
            <div
              role="tooltip"
              style={{
                left: `clamp(90px, ${hoverScrub.percentX}%, calc(100% - 90px))`,
              }}
              className="pointer-events-none absolute -top-11 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--text-primary)] px-2.5 py-1.5 text-[11px] text-[var(--bg-surface)] shadow-lg"
            >
              <span className="font-semibold text-[var(--highlight-word)]">
                Sentence {hoverScrub.sentenceIdx + 1}:
              </span>{' '}
              <span>{getPreviewSnippet(hoveredSentence.text)}</span>
            </div>
          )}

          <div
            role="slider"
            tabIndex={0}
            aria-label="Sentence reading progress scrubber"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
            onMouseMove={(e) => {
              const res = computeScrubFromEvent(
                e.clientX,
                e.currentTarget.getBoundingClientRect()
              );
              setHoverScrub(res);
              if (isScrubbingRef.current && res) {
                onProgressScrub(res.sentenceIdx);
              }
            }}
            onMouseLeave={() => {
              isScrubbingRef.current = false;
              setHoverScrub(null);
            }}
            onPointerDown={(e) => {
              isScrubbingRef.current = true;
              const res = computeScrubFromEvent(
                e.clientX,
                e.currentTarget.getBoundingClientRect()
              );
              if (res) {
                setHoverScrub(res);
                onProgressScrub(res.sentenceIdx);
              }
            }}
            onPointerUp={() => {
              isScrubbingRef.current = false;
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                onProgressScrub(Math.min(sentences.length - 1, activeSentenceIndex + 1));
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onProgressScrub(Math.max(0, activeSentenceIndex - 1));
              }
            }}
            className="group relative flex h-3 w-full cursor-pointer items-center overflow-hidden rounded-full bg-[var(--bg-surface-muted)] transition-all hover:h-3.5"
          >
            {/* Active Progress Fill */}
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-200"
              style={{ width: `${progressPercent}%` }}
            />

            {/* Sentence Segment Ticks */}
            {sentences.length > 1 && sentences.length <= 60 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex"
              >
                {sentences.map((s, idx) => (
                  <div
                    key={s.index}
                    className={`h-full flex-1 ${
                      idx < sentences.length - 1
                        ? 'border-r border-[var(--bg-surface)]/60'
                        : ''
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Quick-Action Pill on Text Selection */}
      {selectionPill && (
        <div
          data-selection-pill="true"
          style={{
            top: `${selectionPill.top}px`,
            left: `${selectionPill.left}px`,
          }}
          className="absolute z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-xs text-[var(--text-primary)] shadow-xl animate-[fadeSlideIn_0.15s_ease-out]"
        >
          <button
            type="button"
            onClick={() => {
              const snippet = selectionPill.text;
              setSelectionPill(null);
              window.getSelection?.()?.removeAllRanges();
              onReadSelection?.(snippet);
            }}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3 py-1 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] active:scale-95"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Read Selection
          </button>
          {onAskAboutSelection && (
            <button
              type="button"
              onClick={() => {
                const snippet = selectionPill.text;
                setSelectionPill(null);
                window.getSelection?.()?.removeAllRanges();
                onAskAboutSelection(snippet);
              }}
              className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)] active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              Ask Doubts
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const cleanedTerm = selectionPill.text
                .split(/\s+/)[0]
                .replace(/^[("'“‘\[{]+|[),:;!?.'"”’\]}>]+$/g, '')
                .trim();
              setSelectionPill(null);
              window.getSelection?.()?.removeAllRanges();
              onAddPronunciation?.(cleanedTerm || selectionPill.text);
            }}
            className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] active:scale-95"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            Add Pronunciation
          </button>
        </div>
      )}

      {/* Non-blocking Native OS Voice Notice for Translated Languages */}
      {missingVoiceBanner && (
        <div
          role="status"
          className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
        >
          {missingVoiceBanner}
        </div>
      )}

      {/* Original vs. Translated View Switcher Banner */}
      {translationBanner?.hasTranslation && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3.5 py-2 text-xs">
          <span className="font-medium text-[var(--accent-text)]">
            {translationBanner.isViewingTranslated ? (
              <>
                Showing <strong>{translationBanner.targetLabel}</strong> translation (from{' '}
                {translationBanner.sourceLabel}) · {translationBanner.engineLabel}
              </>
            ) : (
              <>
                Showing <strong>Original {translationBanner.sourceLabel}</strong> text
              </>
            )}
          </span>
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => translationBanner.onToggleView(false)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                !translationBanner.isViewingTranslated
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Original Text
            </button>
            <button
              type="button"
              onClick={() => translationBanner.onToggleView(true)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                translationBanner.isViewingTranslated
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {translationBanner.targetLabel} Translation
            </button>
          </div>
        </div>
      )}

      {/* Compact Active Skim / Flagged Status Strip (when bookmarks exist or skim filter active) */}
      {(flaggedSentences.length > 0 || skimMode !== 'full') && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-primary)] shadow-2xs">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Sentence {Math.min(sentences.length, activeSentenceIndex + 1)} of {sentences.length}
            {skimMode !== 'full' && (
              <span className="ml-2 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                {skimMode === 'headings'
                  ? 'Headings Filter'
                  : skimMode === 'topics'
                    ? 'Skim Topics Filter'
                    : 'Flagged Only Filter'}
              </span>
            )}
          </span>

          {onPlayFlaggedOnly && flaggedSentences.length > 0 && (
            <button
              type="button"
              onClick={onPlayFlaggedOnly}
              aria-pressed={skimMode === 'flagged'}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                skimMode === 'flagged'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-2xs'
                  : 'border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:opacity-85'
              }`}
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Play Flagged Only ({flaggedSentences.length})</span>
            </button>
          )}
        </div>
      )}

      {/* Centered Editorial Reading Paper (max-w-[72ch]) + Optional Dyslexia Screen Mask / Reading Ruler */}
      <div className="relative overflow-hidden rounded-2xl">
        <article
          ref={articleRef}
          aria-label="Synchronized reading viewport"
          aria-live="off"
          onMouseUp={updateSelectionPill}
          onKeyUp={updateSelectionPill}
          onTouchEnd={() => window.setTimeout(updateSelectionPill, 60)}
          onScroll={() => setSelectionPill(null)}
          onMouseMove={(e) => {
            if (!accessibility.readingRuler || !articleRef.current) return;
            const rect = articleRef.current.getBoundingClientRect();
            const relY = e.clientY - rect.top;
            setRulerY(Math.max(36, Math.min(rect.height - 36, relY)));
          }}
          style={{
            fontSize: `${accessibility.fontSize}px`,
            lineHeight: LINE_HEIGHT_MAP[accessibility.lineSpacing] || '1.8',
            letterSpacing: accessibility.wideLetterSpacing ? '0.045em' : 'normal',
          }}
          className="vox-scroll min-h-[420px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-[var(--text-primary)] shadow-xs transition-colors duration-150 sm:p-12"
        >
        <div className="space-y-5">
          {paragraphs.map((para) => {
            const isActivePara = para.index === activeParagraphIndex;
            const shouldDimPara = accessibility.focusMode && !isActivePara;

            return (
              <div
                key={para.index}
                className={`transition-opacity duration-200 ${
                  shouldDimPara ? theme.dimOpacity : 'opacity-100'
                } ${
                  para.isTable
                    ? 'overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 font-mono text-[0.88em]'
                    : ''
                }`}
              >
                {para.sentenceIndices.map((sIdx) => {
                  const sentence = sentences[sIdx];
                  if (!sentence) return null;

                  const isActiveSentence =
                    sIdx === activeSentenceIndex &&
                    (status === 'playing' || status === 'paused' || activeLocalWordIndex >= 0);
                  const isFocusDimmedSentence =
                    accessibility.focusMode && isActivePara && sIdx !== activeSentenceIndex;
                  const isFlaggedSentence = flaggedSet.has(sIdx);

                  return (
                    <span
                      key={sIdx}
                      ref={sIdx === activeSentenceIndex ? activeSentenceRef : null}
                      data-flagged={isFlaggedSentence ? 'true' : undefined}
                      className={`${
                        para.isTable ? 'block whitespace-pre py-0.5' : 'inline'
                      } rounded-md px-1.5 py-0.5 transition-colors duration-150 ${
                        isFocusDimmedSentence ? 'opacity-50' : ''
                      }`}
                      style={
                        isActiveSentence
                          ? {
                              backgroundColor: 'var(--highlight-sentence)',
                              boxShadow:
                                'inset 3px 0 0 0 var(--highlight-sentence-border), inset 0 0 0 1px var(--border-subtle)',
                            }
                          : isFlaggedSentence
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                boxShadow: 'inset 3px 0 0 0 var(--accent-primary)',
                              }
                            : undefined
                      }
                    >
                      {isFlaggedSentence && (
                        <span
                          aria-label="Flagged sentence"
                          title="Flagged for review"
                          className="mr-1 inline-flex items-center rounded bg-[var(--accent-soft)] px-1 text-[0.65em] font-bold text-[var(--accent-text)] align-middle"
                        >
                          ⚑
                        </span>
                      )}
                      {sentence.tokens.map((tok, tIdx) => {
                        if (tok.type === 'space') {
                          return <React.Fragment key={tIdx}>{tok.text}</React.Fragment>;
                        }

                        const isActiveWord =
                          isActiveSentence && tok.localWordIndex === activeLocalWordIndex;

                        return (
                          <span
                            key={tIdx}
                            role="button"
                            tabIndex={0}
                            title="Jump here"
                            onClick={() => {
                              const sel = window.getSelection?.()?.toString()?.trim();
                              if (sel && sel.length > 0) return;
                              onWordClick(sIdx, tok.localWordIndex);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onWordClick(sIdx, tok.localWordIndex);
                              }
                            }}
                            style={
                              isActiveWord
                                ? {
                                    backgroundColor: 'var(--highlight-word)',
                                    color: 'var(--highlight-word-text)',
                                  }
                                : undefined
                            }
                            className={`cursor-pointer rounded-md px-0.5 py-0.5 transition-all duration-150 hover:underline hover:decoration-current/50 hover:underline-offset-4 focus-visible:outline-2 ${
                              isActiveWord ? 'px-1 font-semibold shadow-xs' : ''
                            }`}
                          >
                            {renderBionicWord(tok.text, accessibility.bionicReading)}
                          </span>
                        );
                      })}
                      {!para.isTable && ' '}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      </article>

      {accessibility.readingRuler && (
        <div
          aria-hidden="true"
          data-reading-ruler="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-2xl"
        >
          <div
            className="absolute inset-x-0 top-0 bg-black/25 backdrop-blur-[0.5px] transition-[height] duration-75"
            style={{ height: `${Math.max(0, rulerY - 28)}px` }}
          />
          <div
            className="absolute inset-x-0 border-y-2 border-[var(--accent-primary)] bg-[var(--accent-soft)]/25"
            style={{ top: `${Math.max(0, rulerY - 28)}px`, height: '56px' }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-black/25 backdrop-blur-[0.5px] transition-[top] duration-75"
            style={{ top: `${Math.max(56, rulerY + 28)}px` }}
          />
        </div>
      )}
    </div>
  </div>
  );
}
