import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Volume2, MousePointerClick, Play, Plus, Sparkles, Bookmark, ListFilter } from 'lucide-react';

export const THEME_STYLES = {
  light: {
    id: 'light',
    label: 'Clean Light',
    containerBg: '#FFFFFF',
    textColor: '#0F172A',
    mutedColor: '#64748B',
    borderColor: '#E2E8F0',
    sentenceBg: 'rgba(238, 242, 255, 0.92)',
    sentenceBorder: '#C7D2FE',
    accentBorder: '#4F46E5',
    wordBg: '#4F46E5',
    wordText: '#FFFFFF',
    dimOpacity: 'opacity-35',
  },
  cream: {
    id: 'cream',
    label: 'Warm Cream',
    containerBg: '#FDF8EE',
    textColor: '#1E293B',
    mutedColor: '#64748B',
    borderColor: '#E8DFCA',
    sentenceBg: 'rgba(245, 158, 11, 0.14)',
    sentenceBorder: 'rgba(217, 119, 6, 0.35)',
    accentBorder: '#B45309',
    wordBg: '#B45309',
    wordText: '#FFFFFF',
    dimOpacity: 'opacity-35',
  },
  dark: {
    id: 'dark',
    label: 'Dark Slate',
    containerBg: '#0F172A',
    textColor: '#F1F5F9',
    mutedColor: '#94A3B8',
    borderColor: '#1E293B',
    sentenceBg: 'rgba(99, 102, 241, 0.22)',
    sentenceBorder: 'rgba(129, 140, 248, 0.45)',
    accentBorder: '#818CF8',
    wordBg: '#6366F1',
    wordText: '#FFFFFF',
    dimOpacity: 'opacity-30',
  },
  contrast: {
    id: 'contrast',
    label: 'High Contrast',
    containerBg: '#000000',
    textColor: '#FFE600',
    mutedColor: '#E5E7EB',
    borderColor: '#FFE600',
    sentenceBg: '#1F1F00',
    sentenceBorder: '#FFE600',
    accentBorder: '#FFE600',
    wordBg: '#FFE600',
    wordText: '#000000',
    dimOpacity: 'opacity-25',
  },
};

const LINE_HEIGHT_MAP = {
  normal: '1.6',
  relaxed: '1.9',
  extra: '2.25',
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
  onChangeSkimMode,
  flaggedSentences = [],
  onToggleFlagSentence,
  onPlayFlaggedOnly,
}) {
  const theme = THEME_STYLES[accessibility.theme] || THEME_STYLES.light;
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
      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
        <Volume2 className="mb-3 h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
        <p className="text-base font-semibold text-[#0F172A]">No text to read yet</p>
        <p className="mt-1 max-w-md text-sm text-[#64748B]">
          Switch to the Edit Text tab to paste text or drag and drop a TXT, MD, PDF, or DOCX file, or pick a Demo Preset from the header.
        </p>
      </div>
    );
  }

  const hoveredSentence =
    hoverScrub && sentences[hoverScrub.sentenceIdx]
      ? sentences[hoverScrub.sentenceIdx]
      : null;

  return (
    <div ref={stageRef} className="relative space-y-3">
      {/* Interactive Segmented Sentence Scrubber */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <MousePointerClick className="h-3.5 w-3.5 text-[#4F46E5]" aria-hidden="true" />
            Click any word to jump · Select phrase for quick actions
          </span>
          <span className="font-mono font-medium text-[#0F172A]">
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
              className="pointer-events-none absolute -top-11 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-[#0F172A] px-2.5 py-1.5 text-[11px] text-white shadow-lg"
            >
              <span className="font-semibold text-[#A5B4FC]">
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
            className="group relative flex h-3 w-full cursor-pointer items-center overflow-hidden rounded-full bg-[#E2E8F0] transition-all hover:h-3.5"
          >
            {/* Active Progress Fill */}
            <div
              className="h-full rounded-full bg-[#4F46E5] transition-all duration-200"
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
                        ? 'border-r border-white/55'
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
          className="absolute z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-slate-700 bg-[#0F172A] p-1 text-xs text-white shadow-xl animate-[fadeSlideIn_0.15s_ease-out]"
        >
          <button
            type="button"
            onClick={() => {
              const snippet = selectionPill.text;
              setSelectionPill(null);
              window.getSelection?.()?.removeAllRanges();
              onReadSelection?.(snippet);
            }}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[#4F46E5] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#4338CA] active:scale-95"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Read Selection
          </button>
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
            className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-slate-800 active:scale-95"
          >
            <Plus className="h-3.5 w-3.5 text-[#A5B4FC]" aria-hidden="true" />
            Add Pronunciation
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
              className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-slate-800 active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Ask AI About Selection
            </button>
          )}
        </div>
      )}

      {/* Non-blocking Native OS Voice Notice for Translated Languages */}
      {missingVoiceBanner && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900"
        >
          {missingVoiceBanner}
        </div>
      )}

      {/* Original vs. Translated View Switcher Banner */}
      {translationBanner?.hasTranslation && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/65 px-3.5 py-2 text-xs">
          <span className="font-medium text-[#312E81]">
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
          <div className="inline-flex rounded-lg border border-[#C7D2FE] bg-white p-0.5">
            <button
              type="button"
              onClick={() => translationBanner.onToggleView(false)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                !translationBanner.isViewingTranslated
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Original Text
            </button>
            <button
              type="button"
              onClick={() => translationBanner.onToggleView(true)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                translationBanner.isViewingTranslated
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {translationBanner.targetLabel} Translation
            </button>
          </div>
        </div>
      )}

      {/* Auditory Skim Modes & Listen-and-Flag Bookmarks Bar */}
      {(onChangeSkimMode || onToggleFlagSentence) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs shadow-2xs">
          {onChangeSkimMode && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-semibold text-[#64748B]">
                <ListFilter className="h-3.5 w-3.5 text-[#4F46E5]" aria-hidden="true" />
                Skim:
              </span>
              {[
                { id: 'full', label: 'Full Read' },
                { id: 'headings', label: 'Headings Only' },
                { id: 'topics', label: 'Topic Sentences' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={skimMode === opt.id}
                  onClick={() => onChangeSkimMode(opt.id)}
                  className={`min-h-8 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    skimMode === opt.id
                      ? 'bg-[#4F46E5] text-white shadow-2xs'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {onToggleFlagSentence && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleFlagSentence(activeSentenceIndex)}
                aria-pressed={flaggedSet.has(activeSentenceIndex)}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  flaggedSet.has(activeSentenceIndex)
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                }`}
                title="Flag current sentence for review (Shortcut: B)"
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${
                    flaggedSet.has(activeSentenceIndex)
                      ? 'fill-amber-500 text-amber-600'
                      : 'text-[#64748B]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {flaggedSet.has(activeSentenceIndex) ? 'Flagged (B)' : 'Flag Sentence (B)'}
                </span>
              </button>

              {onPlayFlaggedOnly && (
                <button
                  type="button"
                  onClick={onPlayFlaggedOnly}
                  disabled={flaggedSentences.length === 0}
                  aria-pressed={skimMode === 'flagged'}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${
                    skimMode === 'flagged'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'border border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>Play Flagged Only ({flaggedSentences.length})</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Synchronized Reading Viewport + Optional Dyslexia Screen Mask / Reading Ruler */}
      <div className="relative overflow-hidden rounded-xl">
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
            backgroundColor: theme.containerBg,
            color: theme.textColor,
            borderColor: theme.borderColor,
            fontSize: `${accessibility.fontSize}px`,
            lineHeight: LINE_HEIGHT_MAP[accessibility.lineSpacing] || '1.9',
            letterSpacing: accessibility.wideLetterSpacing ? '0.045em' : 'normal',
          }}
          className="vox-scroll max-h-[66vh] min-h-[380px] overflow-y-auto rounded-xl border p-6 shadow-xs transition-colors duration-150 sm:p-8"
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
                    ? 'overflow-x-auto rounded-lg border px-3 py-2 font-mono text-[0.88em]'
                    : ''
                }`}
                style={
                  para.isTable
                    ? { borderColor: theme.borderColor }
                    : undefined
                }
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
                              backgroundColor: theme.sentenceBg,
                              boxShadow: `inset 3px 0 0 0 ${theme.accentBorder}, inset 0 0 0 1px ${theme.sentenceBorder}`,
                            }
                          : isFlaggedSentence
                            ? {
                                backgroundColor: 'rgba(251, 191, 36, 0.14)',
                                boxShadow: 'inset 3px 0 0 0 #D97706',
                              }
                            : undefined
                      }
                    >
                      {isFlaggedSentence && (
                        <span
                          aria-label="Flagged sentence"
                          title="Flagged for review"
                          className="mr-1 inline-flex items-center rounded bg-amber-100 px-1 py-0.2 text-[0.65em] font-bold text-amber-900 align-middle"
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
                                    backgroundColor: theme.wordBg,
                                    color: theme.wordText,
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
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl"
        >
          <div
            className="absolute inset-x-0 top-0 bg-slate-900/20 backdrop-blur-[0.5px] transition-[height] duration-75"
            style={{ height: `${Math.max(0, rulerY - 28)}px` }}
          />
          <div
            className="absolute inset-x-0 border-y-2 border-[#4F46E5]/55 bg-indigo-50/10"
            style={{ top: `${Math.max(0, rulerY - 28)}px`, height: '56px' }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-slate-900/20 backdrop-blur-[0.5px] transition-[top] duration-75"
            style={{ top: `${Math.max(56, rulerY + 28)}px` }}
          />
        </div>
      )}
    </div>
  </div>
  );
}
