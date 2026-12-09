import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  Play,
  Square,
  Copy,
  Check,
  Loader2,
  BookOpenText,
  FileText,
  Languages,
  Volume2,
  AlertTriangle,
} from 'lucide-react';
import { SUMMARY_MODES, summarizeDocumentText } from '../utils/summarizer';
import { tokenizeDocument } from '../utils/textTokenizer';
import { detectTextLanguage } from '../utils/languageDetector';
import { translateText, normalizeTranslatorLangCode } from '../utils/translator';

export const SUMMARY_LANGUAGE_OPTIONS = [
  { value: 'original', label: 'Original Language (Detected)' },
  { value: 'en-US', label: 'English (en-US)' },
  { value: 'te-IN', label: 'Telugu (te-IN)' },
  { value: 'ta-IN', label: 'Tamil (ta-IN)' },
  { value: 'hi-IN', label: 'Hindi (hi-IN)' },
  { value: 'kn-IN', label: 'Kannada (kn-IN)' },
  { value: 'es-ES', label: 'Spanish (es-ES)' },
  { value: 'fr-FR', label: 'French (fr-FR)' },
  { value: 'de-DE', label: 'German (de-DE)' },
];

export default function SummaryModal({
  isOpen,
  onClose,
  documentTitle,
  activeText,
  activeLocale = 'en-US',
  resolveVoiceForLocale,
  onReadSummaryAloud,
  onStopSummaryPlayback,
  onLoadSummaryIntoReader,
}) {
  const [mode, setMode] = useState('key-points');
  const [targetLanguage, setTargetLanguage] = useState('original');
  const [originalSummary, setOriginalSummary] = useState(null);
  const [translatedSummary, setTranslatedSummary] = useState(null);
  const [isViewingTranslated, setIsViewingTranslated] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState('');
  const [translationError, setTranslationError] = useState('');
  const [copied, setCopied] = useState(false);

  // Synchronized Read Summary Aloud highlight state driven by useSpeechEngine.readSummaryAloud
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(-1);
  const [activeWordIdx, setActiveWordIdx] = useState(-1);

  const stopPlaybackCleanly = () => {
    onStopSummaryPlayback?.();
    setIsSpeaking(false);
    setActiveSentenceIdx(-1);
    setActiveWordIdx(-1);
  };

  // Reset modal transient translation state if underlying activeText changes cleanly
  useEffect(() => {
    setTranslatedSummary(null);
    setIsViewingTranslated(false);
    setTranslationError('');
  }, [activeText]);

  // Step 1: Generate & cache the original summary whenever modal opens or mode/activeText changes
  useEffect(() => {
    if (!isOpen) {
      onStopSummaryPlayback?.();
      setIsSpeaking(false);
      setActiveSentenceIdx(-1);
      setActiveWordIdx(-1);
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    onStopSummaryPlayback?.();
    setIsSpeaking(false);
    setActiveSentenceIdx(-1);
    setActiveWordIdx(-1);
    setIsGenerating(true);
    setError('');
    setTranslatedSummary(null);
    setIsViewingTranslated(false);
    setTranslationError('');

    summarizeDocumentText({
      text: activeText,
      mode,
      locale: activeLocale,
      signal: controller.signal,
    })
      .then((res) => {
        if (!cancelled) {
          setOriginalSummary(res);
        }
      })
      .catch((err) => {
        if (!cancelled && err?.name !== 'AbortError') {
          setError(err?.message || 'Unable to generate summary.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsGenerating(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
      onStopSummaryPlayback?.();
    };
  }, [isOpen, mode, activeText, activeLocale, onStopSummaryPlayback]);

  // Detect source language of the generated summary (or fallback to document)
  const sourceSummaryLang = useMemo(
    () => detectTextLanguage(originalSummary?.summaryText || activeText || ''),
    [originalSummary?.summaryText, activeText]
  );

  // Step 2: Automatically translate cached original summary when targetLanguage differs from source
  useEffect(() => {
    if (!isOpen || isGenerating || !originalSummary?.summaryText) {
      return undefined;
    }

    if (targetLanguage === 'original') {
      setIsTranslating(false);
      setTranslationError('');
      setTranslatedSummary(null);
      setIsViewingTranslated(false);
      return undefined;
    }

    const srcBase = normalizeTranslatorLangCode(sourceSummaryLang.locale);
    const tgtBase = normalizeTranslatorLangCode(targetLanguage);
    if (srcBase === tgtBase) {
      setIsTranslating(false);
      setTranslationError('');
      setTranslatedSummary(null);
      setIsViewingTranslated(false);
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    onStopSummaryPlayback?.();
    setIsSpeaking(false);
    setActiveSentenceIdx(-1);
    setActiveWordIdx(-1);
    setIsTranslating(true);
    setTranslationError('');

    const targetOpt = SUMMARY_LANGUAGE_OPTIONS.find((o) => o.value === targetLanguage);

    translateText(originalSummary.summaryText, srcBase, tgtBase, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!cancelled) {
          setTranslatedSummary({
            translatedText: res.translatedText,
            targetLocale: targetLanguage,
            targetLabel: targetOpt?.label || targetLanguage,
            engineLabel: res.engineLabel,
          });
          setIsViewingTranslated(true);
        }
      })
      .catch((err) => {
        if (!cancelled && err?.name !== 'AbortError') {
          setTranslationError(err?.message || 'Unable to translate summary.');
          setIsViewingTranslated(false);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsTranslating(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    isOpen,
    isGenerating,
    originalSummary?.summaryText,
    targetLanguage,
    sourceSummaryLang.locale,
    onStopSummaryPlayback,
  ]);

  const isTranslatedActive = Boolean(
    isViewingTranslated && translatedSummary?.translatedText
  );
  const displayedSummaryText = isTranslatedActive
    ? translatedSummary.translatedText
    : originalSummary?.summaryText || '';
  const effectiveSummaryLocale = isTranslatedActive
    ? translatedSummary.targetLocale
    : sourceSummaryLang.locale || activeLocale;

  const resolvedVoiceInfo = useMemo(
    () => (resolveVoiceForLocale ? resolveVoiceForLocale(effectiveSummaryLocale) : null),
    [resolveVoiceForLocale, effectiveSummaryLocale]
  );

  const summaryDoc = useMemo(
    () => tokenizeDocument(displayedSummaryText),
    [displayedSummaryText]
  );

  const handleToggleSpeakSummary = () => {
    if (isSpeaking) {
      stopPlaybackCleanly();
      return;
    }
    if (!displayedSummaryText.trim()) return;

    onReadSummaryAloud?.({
      summaryText: displayedSummaryText,
      targetLocale: effectiveSummaryLocale,
      onHighlight: ({ isPlaying: nextPlaying, sentenceIdx, wordIdx }) => {
        setIsSpeaking(nextPlaying);
        setActiveSentenceIdx(sentenceIdx);
        setActiveWordIdx(wordIdx);
      },
    });
  };

  const handleCopy = async () => {
    if (!displayedSummaryText) return;
    try {
      await navigator.clipboard.writeText(displayedSummaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures cleanly
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="summary-modal-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Document Summary &amp; Revision Notes
              </h2>
              <p className="max-w-[360px] truncate text-xs text-[var(--text-secondary)]">
                {documentTitle || 'Current Document'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopPlaybackCleanly();
              onClose();
            }}
            aria-label="Close summary dialog"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Selector Pills + Summary Target Language Dropdown */}
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {SUMMARY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mode === m.id
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Target Summary Language Dropdown */}
            <div className="flex items-center gap-1.5">
              <Languages className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <select
                id="summary-language-selector"
                aria-label="Summary language"
                value={targetLanguage}
                onChange={(e) => {
                  stopPlaybackCleanly();
                  setTargetLanguage(e.target.value);
                }}
                disabled={isGenerating}
                className="min-h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50"
              >
                {SUMMARY_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.value === 'original'
                      ? `Original (${sourceSummaryLang.label})`
                      : opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Engine, Voice & Original/Translated View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {originalSummary && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <FileText className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  {originalSummary.engineLabel}
                </span>
              )}
              {resolvedVoiceInfo?.voice && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-text)]">
                  <Volume2 className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  Voice: {resolvedVoiceInfo.voice.name} ({effectiveSummaryLocale})
                </span>
              )}
            </div>

            {translatedSummary && (
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    stopPlaybackCleanly();
                    setIsViewingTranslated(false);
                  }}
                  className={`rounded-md px-2 py-0.5 transition ${
                    !isViewingTranslated
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Original Summary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopPlaybackCleanly();
                    setIsViewingTranslated(true);
                  }}
                  className={`rounded-md px-2 py-0.5 transition ${
                    isViewingTranslated
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Translated Summary
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Summary Viewport with Synchronized Sentence/Word Highlighting */}
        <div className="vox-scroll flex-1 overflow-y-auto p-5">
          {isGenerating || isTranslating ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 text-sm text-[var(--text-secondary)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
              <span>
                {isTranslating
                  ? 'Translating summary into target language...'
                  : 'Distilling key points from document...'}
              </span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-700">
              {error}
            </div>
          ) : (
            <div className="space-y-3">
              {translationError && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>{translationError} Showing original summary instead.</span>
                </div>
              )}

              {summaryDoc.paragraphs.length > 0 ? (
                <div
                  aria-label="Generated summary content"
                  className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4 text-[15px] leading-relaxed text-[var(--text-primary)]"
                >
                  {summaryDoc.paragraphs.map((para) => (
                    <div key={para.index} className="space-y-1.5">
                      {para.sentenceIndices.map((sIdx) => {
                        const sentence = summaryDoc.sentences[sIdx];
                        if (!sentence) return null;
                        const isActiveSent = isSpeaking && sIdx === activeSentenceIdx;
                        return (
                          <div
                            key={sIdx}
                            className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                              isActiveSent
                                ? 'border-l-2 border-[var(--highlight-sentence-border)] bg-[var(--highlight-sentence)]'
                                : ''
                            }`}
                          >
                            {sentence.tokens.map((tok, tIdx) => {
                              if (tok.type === 'space') {
                                return <React.Fragment key={tIdx}>{tok.text}</React.Fragment>;
                              }
                              const isActiveW =
                                isActiveSent && tok.localWordIndex === activeWordIdx;
                              return (
                                <span
                                  key={tIdx}
                                  className={
                                    isActiveW
                                      ? 'rounded bg-[var(--highlight-word)] px-1 py-0.5 font-semibold text-[var(--highlight-word-text)]'
                                      : ''
                                  }
                                >
                                  {tok.text}
                                </span>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--text-secondary)]">No summary generated.</p>
              )}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSpeakSummary}
              disabled={isGenerating || isTranslating || !displayedSummaryText.trim()}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-xs transition active:scale-[0.98] disabled:opacity-40 ${
                isSpeaking
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]'
              }`}
            >
              {isSpeaking ? (
                <>
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  Stop Reading Summary
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Read Summary Aloud
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              disabled={!displayedSummaryText.trim()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>

            {onLoadSummaryIntoReader && (
              <button
                type="button"
                onClick={() => {
                  stopPlaybackCleanly();
                  onLoadSummaryIntoReader(displayedSummaryText, effectiveSummaryLocale);
                  onClose();
                }}
                disabled={!displayedSummaryText.trim()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-40"
              >
                <BookOpenText className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                Open in Main Reader
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              stopPlaybackCleanly();
              onClose();
            }}
            className="min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
