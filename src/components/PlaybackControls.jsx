import React from 'react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  ChevronsLeft,
  ChevronsRight,
  Volume2,
  AlertTriangle,
  Cpu,
  Globe,
  Sparkles,
  RefreshCw,
  Loader2,
  Download,
  CheckCircle2,
  X,
  Languages,
} from 'lucide-react';
import AudioWaveform from './AudioWaveform';
import { formatBytes } from '../data/piperVoicesCatalog';
import { TRANSLATION_TARGET_LANGUAGES } from '../utils/translator';

const DELAY_OPTIONS = [0, 300, 600, 1000];

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '0s';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

function getStatusBadgeStyle(statusText) {
  if (!statusText) return 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
  if (statusText.includes('Tier 1') || statusText.includes('Cached')) {
    return 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30';
  }
  if (statusText.includes('Downloading') || statusText.includes('Synthesizing')) {
    return 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--border-subtle)]';
  }
  if (statusText.includes('failed')) {
    return 'bg-red-500/10 text-red-700 border-red-400/40';
  }
  return 'bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--border-subtle)]';
}

export default function PlaybackControls({
  isSupported,
  status,
  isGeneratingAudio,
  isSystemSpeechActive,
  analyserNode,
  speechError,
  telemetry,
  languages,
  selectedLanguageCode,
  onSelectLanguage,
  voicesForSelectedLanguage,
  selectedVoice,
  selectedVoiceId,
  onSelectVoice,
  onSwitchToSystemFallback,
  voiceRuntimeStatus,
  downloadProgress,
  activeDownloadKey,
  onCancelDownload,
  onDownloadSelectedModel,
  modelActionError,
  onOpenModelManager,
  onPreviewVoice,
  isPreviewing,
  rate,
  onRateChange,
  pitch,
  onPitchChange,
  sentenceDelayMs,
  onSentenceDelayChange,
  onTogglePlayPause,
  onStop,
  onPrevSentence,
  onNextSentence,
  onPrevParagraph,
  onNextParagraph,
  hasText,
  autoDetectLanguage,
  onToggleAutoDetectLanguage,
  autoSwitchParagraphVoice,
  onToggleAutoSwitchParagraphVoice,
  detectionInfo,
  isManualVoiceLocked,
  onAutoMatchVoice,
  translationProps,
}) {
  const isPlaying = status === 'playing';
  const isPiperVoice = Boolean(selectedVoice && selectedVoice.engine === 'piper');
  const isDownloadingAny = Boolean(downloadProgress || activeDownloadKey);
  const isDownloadingThisVoice =
    Boolean(downloadProgress) && downloadProgress.voiceId === selectedVoice?.id;

  return (
    <div className="space-y-4">
      {/* Live Telemetry Grid */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
        <div>
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Sentence</p>
          <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
            {telemetry.currentSentenceNumber} / {telemetry.totalSentences}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Progress</p>
          <p className="font-mono text-sm font-semibold text-[var(--accent-text)]">
            {telemetry.progressPercent}%
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Word Count</p>
          <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
            {telemetry.totalWords.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Est. Remaining</p>
          <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
            {formatDuration(telemetry.estimatedRemainingSeconds)}
          </p>
        </div>
      </div>

      {/* Unsupported / Error Banner with Browser Fallback Trigger */}
      {(!isSupported || speechError || modelActionError) && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>
              {!isSupported
                ? 'Neither Browser Speech Synthesis nor WebAssembly is available in this browser.'
                : speechError || modelActionError}
            </span>
          </div>
          {(speechError || modelActionError) && isPiperVoice && onSwitchToSystemFallback && (
            <button
              type="button"
              onClick={() => onSwitchToSystemFallback()}
              className="inline-flex min-h-8 items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
            >
              Switch to Browser / OS Voice
            </button>
          )}
        </div>
      )}

      {/* Live Real-Time Audio Waveform Visualizer */}
      <AudioWaveform
        analyserNode={analyserNode}
        status={status}
        isGeneratingAudio={isGeneratingAudio}
        isSystemSpeechActive={isSystemSpeechActive}
      />

      {/* Primary Transport Controls */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlayPause}
            disabled={!isSupported || !hasText}
            aria-label={isPlaying ? 'Pause speech' : 'Play speech'}
            className={`inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] shadow-sm transition-all duration-150 hover:bg-[var(--accent-hover)] active:scale-95 disabled:opacity-40 disabled:active:scale-100 ${
              isPlaying ? 'ring-2 ring-[var(--accent-primary)] shadow-md' : ''
            }`}
          >
            {isGeneratingAudio ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>
                  {downloadProgress ? 'Downloading voice...' : 'Synthesizing...'}
                </span>
              </>
            ) : isPlaying ? (
              <>
                <Pause className="h-4 w-4 fill-current transition-transform duration-150" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current transition-transform duration-150" aria-hidden="true" />
                {status === 'paused' ? 'Resume' : 'Listen Now'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStop}
            disabled={!isSupported || (status === 'idle' && telemetry.activeSentenceIndex === 0)}
            aria-label="Stop playback"
            title="Stop (Esc)"
            className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)] active:scale-95 disabled:opacity-40 disabled:active:scale-100"
          >
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
          </button>
        </div>

        {/* Sentence & Paragraph Navigation */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onPrevParagraph}
            disabled={!hasText}
            title="Previous Paragraph"
            aria-label="Previous Paragraph"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)] active:scale-95 disabled:opacity-40"
          >
            <ChevronsLeft className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Para</span>
          </button>
          <button
            type="button"
            onClick={onPrevSentence}
            disabled={!hasText}
            title="Previous Sentence (Left Arrow)"
            aria-label="Previous Sentence"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)] active:scale-95 disabled:opacity-40"
          >
            <SkipBack className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Sent</span>
          </button>
          <button
            type="button"
            onClick={onNextSentence}
            disabled={!hasText}
            title="Next Sentence (Right Arrow)"
            aria-label="Next Sentence"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)] active:scale-95 disabled:opacity-40"
          >
            <span>Sent</span>
            <SkipForward className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNextParagraph}
            disabled={!hasText}
            title="Next Paragraph"
            aria-label="Next Paragraph"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)] active:scale-95 disabled:opacity-40"
          >
            <span>Para</span>
            <ChevronsRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Step 1: Language Selector + Active Tier Badge */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="language-selector"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            <Globe className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            Language ({languages.length})
          </label>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getStatusBadgeStyle(
              voiceRuntimeStatus
            )}`}
          >
            {voiceRuntimeStatus}
          </span>
        </div>

        <select
          id="language-selector"
          value={selectedLanguageCode}
          onChange={(e) => onSelectLanguage(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
        >
          {languages.length === 0 ? (
            <option value="en-US">English (Browser / OS)</option>
          ) : (
            languages.map((lang) => {
              const tags = [];
              if (lang.hasSystem) tags.push('Browser');
              if (lang.hasPiper) tags.push('Piper AI');
              return (
                <option key={lang.code} value={lang.code}>
                  {lang.label} [{lang.code}] — {tags.join(' + ')}
                </option>
              );
            })
          )}
        </select>

        {/* Auto-Detection Status Pill & Manual Override Controls */}
        <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={autoDetectLanguage}
                onChange={(e) => onToggleAutoDetectLanguage(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
              />
              <span>Auto-detect language</span>
            </label>

            {isManualVoiceLocked && (
              <button
                type="button"
                onClick={onAutoMatchVoice}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)] hover:opacity-85"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Auto-Match Voice
              </button>
            )}
          </div>

          {detectionInfo && (
            <div
              className={`flex items-start gap-1.5 text-[11px] ${
                detectionInfo.fallbackNotice
                  ? 'rounded-lg border border-amber-400/40 bg-amber-500/10 px-2 py-1.5 text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Sparkles
                className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>
                {detectionInfo.fallbackNotice ? (
                  detectionInfo.fallbackNotice
                ) : (
                  <>
                    Detected: <strong>{detectionInfo.label}</strong> ({detectionInfo.locale}) ·{' '}
                    {isManualVoiceLocked
                      ? 'Manual voice locked'
                      : `Auto-selected ${selectedVoice?.engineLabel || 'Browser / OS'}`}
                  </>
                )}
              </span>
            </div>
          )}

          {detectionInfo?.isMixedScript && (
            <label className="flex cursor-pointer items-center gap-1.5 border-t border-[var(--border-subtle)] pt-1.5 text-[11px] font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={autoSwitchParagraphVoice}
                onChange={(e) => onToggleAutoSwitchParagraphVoice(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
              />
              <span>Auto-switch voice per paragraph language</span>
            </label>
          )}
        </div>
      </div>

      {/* Translate & Read Aloud Bar */}
      {translationProps && (
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <Languages className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Translate &amp; Read
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              Source: <strong>{translationProps.sourceLabel}</strong> ({translationProps.sourceCode})
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              id="translation-target-selector"
              aria-label="Target translation language"
              value={translationProps.targetCode}
              onChange={(e) => translationProps.onChangeTarget(e.target.value)}
              disabled={!hasText || translationProps.isTranslating}
              className="min-h-10 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50"
            >
              {TRANSLATION_TARGET_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>

            {translationProps.targetCode !== 'original' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={translationProps.onTranslate}
                  disabled={!hasText || translationProps.isTranslating}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] active:scale-[0.99] disabled:opacity-50"
                >
                  {translationProps.isTranslating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>
                        {translationProps.progress?.total > 0
                          ? `Translating paragraph ${translationProps.progress.completed} of ${translationProps.progress.total}...`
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
                {translationProps.isTranslating && (
                  <button
                    type="button"
                    onClick={translationProps.onCancelTranslate}
                    title="Cancel translation"
                    aria-label="Cancel translation"
                    className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {translationProps.hasTranslation && (
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                {translationProps.isViewingTranslated
                  ? `Showing ${translationProps.targetLabel}`
                  : 'Showing Original Text'}
              </span>
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => translationProps.onToggleView(false)}
                  className={`rounded-md px-2 py-1 transition ${
                    !translationProps.isViewingTranslated
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => translationProps.onToggleView(true)}
                  className={`rounded-md px-2 py-1 transition ${
                    translationProps.isViewingTranslated
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Translated
                </button>
              </div>
            </div>
          )}

          {translationProps.error && (
            <p className="flex items-start gap-1.5 rounded-lg border border-red-400/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{translationProps.error}</span>
            </p>
          )}
        </div>
      )}

      {/* Step 2: Voice Selector & Preview */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="voice-selector"
            className="text-xs font-semibold text-[var(--text-primary)]"
          >
            Voice ({voicesForSelectedLanguage.length})
          </label>
          <button
            type="button"
            onClick={onPreviewVoice}
            disabled={!selectedVoice || isDownloadingAny}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)] transition hover:opacity-85 disabled:opacity-40"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            {isPreviewing ? 'Speaking...' : 'Preview Voice'}
          </button>
        </div>

        <select
          id="voice-selector"
          value={selectedVoiceId}
          onChange={(e) => onSelectVoice(e.target.value)}
          disabled={voicesForSelectedLanguage.length === 0}
          className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50"
        >
          {voicesForSelectedLanguage.length === 0 ? (
            <option value="">Browser Default Speech Fallback</option>
          ) : (
            voicesForSelectedLanguage.map((v) => {
              const tag =
                v.engine === 'piper'
                  ? `Neural AI (Piper) · ${v.isCached ? 'Cached' : `~${formatBytes(v.estimatedBytes)}`}`
                  : `${v.engineLabel} · ${v.qualityBadge}`;
              return (
                <option key={v.id} value={v.id}>
                  {v.name} ({tag})
                </option>
              );
            })
          )}
        </select>

        {/* Tier 2 Piper Download / Cache Card or Tier 1 Info */}
        {isPiperVoice ? (
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-2.5 text-xs">
            {isDownloadingThisVoice ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-medium text-[var(--accent-text)]">
                  <span className="truncate">{downloadProgress.file}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono">{downloadProgress.percent}%</span>
                    <button
                      type="button"
                      onClick={onCancelDownload}
                      aria-label="Cancel voice download"
                      className="inline-flex h-5 w-5 items-center justify-center rounded bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-150"
                    style={{ width: `${downloadProgress.percent}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[var(--text-primary)]">
                  {selectedVoice.isCached ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Cached in IndexedDB</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>
                        Not downloaded (~{formatBytes(selectedVoice.estimatedBytes)})
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {!selectedVoice.isCached && (
                    <button
                      type="button"
                      disabled={isDownloadingAny}
                      onClick={() => onDownloadSelectedModel(selectedVoice)}
                      className="rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-40"
                    >
                      Download Voice
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenModelManager}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                  >
                    <Cpu className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                    Storage
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 py-2 text-[11px] text-[var(--text-secondary)]">
            <span className="truncate">
              Instant Browser / OS voice (0 MB downloaded)
            </span>
            <button
              type="button"
              onClick={onOpenModelManager}
              className="shrink-0 font-semibold text-[var(--accent-text)] hover:underline"
            >
              Piper Voices
            </button>
          </div>
        )}
      </div>

      {/* Speed Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="speed-slider" className="font-semibold text-[var(--text-primary)]">
            Reading Speed
          </label>
          <span className="rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 font-mono font-semibold text-[var(--accent-text)]">
            {rate.toFixed(1)}x
          </span>
        </div>
        <input
          id="speed-slider"
          type="range"
          min="0.5"
          max="2.5"
          step="0.1"
          value={rate}
          onChange={(e) => onRateChange(parseFloat(e.target.value))}
          className="vox-slider w-full"
        />
        <div className="flex justify-between text-[10px] text-[var(--text-secondary)]">
          <span>0.5x Slow</span>
          <span>1.0x Normal</span>
          <span>2.5x Fast</span>
        </div>
      </div>

      {/* Pitch Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="pitch-slider" className="font-semibold text-[var(--text-primary)]">
            Voice Pitch
          </label>
          <span className="rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 font-mono font-semibold text-[var(--text-primary)]">
            {pitch.toFixed(1)}
          </span>
        </div>
        <input
          id="pitch-slider"
          type="range"
          min="0.7"
          max="1.3"
          step="0.05"
          value={pitch}
          onChange={(e) => onPitchChange(parseFloat(e.target.value))}
          className="vox-slider w-full"
        />
      </div>

      {/* Inter-Sentence Delay */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-[var(--text-primary)]">
          Pause Between Sentences
        </span>
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Inter-sentence pause delay">
          {DELAY_OPTIONS.map((ms) => {
            const active = sentenceDelayMs === ms;
            return (
              <button
                key={ms}
                type="button"
                onClick={() => onSentenceDelayChange(ms)}
                aria-pressed={active}
                className={`min-h-11 rounded-lg border text-xs font-medium transition ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {ms === 0 ? '0 ms' : `${ms} ms`}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
