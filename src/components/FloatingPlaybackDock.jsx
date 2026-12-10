import React from 'react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Sliders,
  Loader2,
  Gauge,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import AudioWaveform from './AudioWaveform';

const SPEED_CYCLE = [0.8, 1.0, 1.2, 1.5, 1.8, 2.0];

export default function FloatingPlaybackDock({
  isSupported,
  status,
  isGeneratingAudio,
  isSystemSpeechActive,
  analyserNode,
  telemetry,
  rate,
  onRateChange,
  voicesForSelectedLanguage = [],
  selectedVoiceId,
  selectedLanguageCode,
  onSelectVoice,
  onTogglePlayPause,
  onStop,
  onPrevSentence,
  onNextSentence,
  onOpenSettings,
  voicePrepStatus,
  hasText,
  theme,
}) {
  if (!hasText) return null;

  const isPlaying = status === 'playing';

  const handleCycleSpeed = () => {
    const idx = SPEED_CYCLE.findIndex((s) => Math.abs(s - rate) < 0.08);
    const next = idx >= 0 ? SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length] : 1.0;
    onRateChange(next);
  };

  return (
    <div
      role="region"
      aria-label="Floating playback dock"
      className="pointer-events-none fixed inset-x-0 bottom-3 z-30 px-3 sm:px-6"
    >
      {voicePrepStatus && (
        <div className="pointer-events-auto mx-auto mb-1.5 flex max-w-4xl justify-center">
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md ${
              voicePrepStatus.state === 'downloading'
                ? 'border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : voicePrepStatus.state === 'ready'
                  ? 'border-emerald-500/40 bg-[var(--bg-surface)]/95 text-emerald-700'
                  : 'border-amber-400/50 bg-[var(--bg-surface)]/95 text-[var(--text-primary)]'
            }`}
          >
            {voicePrepStatus.state === 'downloading' ? (
              <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />
            ) : voicePrepStatus.state === 'ready' ? (
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            )}
            <span className="truncate">{voicePrepStatus.text}</span>
          </div>
        </div>
      )}
      <div className="pointer-events-auto mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3.5 py-2.5 text-[var(--text-primary)] shadow-lg backdrop-blur-md transition-colors sm:flex-nowrap">
        {/* Transport Cluster */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevSentence}
            disabled={!isSupported}
            aria-label="Previous Sentence"
            title="Previous Sentence (Left Arrow)"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] transition hover:opacity-85 active:scale-95 disabled:opacity-40"
          >
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            disabled={!isSupported}
            aria-label={isPlaying ? 'Pause speech' : 'Play speech'}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-sm transition hover:bg-[var(--accent-hover)] active:scale-95 disabled:opacity-40 ${
              isPlaying ? 'ring-2 ring-[var(--accent-primary)]' : ''
            }`}
          >
            {isGeneratingAudio ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Loading…</span>
              </>
            ) : isPlaying ? (
              <>
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>{status === 'paused' ? 'Resume' : 'Listen Now'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNextSentence}
            disabled={!isSupported}
            aria-label="Next Sentence"
            title="Next Sentence (Right Arrow)"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] transition hover:opacity-85 active:scale-95 disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onStop}
            disabled={!isSupported || (status === 'idle' && telemetry.activeSentenceIndex === 0)}
            aria-label="Stop playback"
            title="Stop (Esc)"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] transition hover:opacity-85 active:scale-95 disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </button>
        </div>

        {/* Compact Live Waveform (Desktop/Tablet) */}
        <div className="hidden w-40 shrink-0 lg:block">
          <AudioWaveform
            analyserNode={analyserNode}
            status={status}
            isGeneratingAudio={isGeneratingAudio}
            isSystemSpeechActive={isSystemSpeechActive}
          />
        </div>

        {/* Quick Speed, Voice Selector & Settings */}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={`Cycle reading speed, currently ${rate.toFixed(1)}x`}
            title="Click to cycle playback speed"
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 font-mono text-xs font-semibold text-[var(--accent-text)] transition hover:opacity-85 active:scale-95"
          >
            <Gauge className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{rate.toFixed(1)}x</span>
          </button>

          <select
            id="dock-voice-selector"
            aria-label="Active voice selector"
            value={selectedVoiceId}
            onChange={(e) => onSelectVoice?.(e.target.value)}
            disabled={voicesForSelectedLanguage.length === 0}
            className="min-h-10 max-w-[170px] flex-1 truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50 sm:max-w-[230px]"
          >
            {voicesForSelectedLanguage.length === 0 ? (
              <option value="">Default ({selectedLanguageCode})</option>
            ) : (
              voicesForSelectedLanguage.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.name} ({voice.languageCode})
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Voice and Accessibility Settings"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:opacity-85 active:scale-95"
          >
            <Sliders className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span className="hidden sm:inline">Controls</span>
          </button>
        </div>
      </div>
    </div>
  );
}
