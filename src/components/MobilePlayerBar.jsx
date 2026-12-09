import React from 'react';
import { Play, Pause, SkipBack, SkipForward, Sliders } from 'lucide-react';

const SPEED_CYCLE = [0.8, 1.0, 1.2, 1.5, 2.0];

export default function MobilePlayerBar({
  status,
  isGeneratingAudio,
  rate,
  onRateChange,
  onTogglePlayPause,
  onPrevSentence,
  onNextSentence,
  hasText,
  onJumpToControls,
}) {
  const isPlaying = status === 'playing';

  const handleCycleSpeed = () => {
    const idx = SPEED_CYCLE.findIndex((s) => Math.abs(s - rate) < 0.05);
    const next = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
    onRateChange(next);
  };

  return (
    <div
      role="region"
      aria-label="Mobile quick playback bar"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-2 shadow-lg backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevSentence}
            disabled={!hasText}
            aria-label="Previous sentence"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-95 disabled:opacity-40"
          >
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            disabled={!hasText}
            aria-label={isPlaying ? 'Pause speech' : 'Play speech'}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--accent-contrast)] shadow-xs active:scale-95 disabled:opacity-40 ${
              isPlaying ? 'ring-2 ring-[var(--accent-primary)]' : ''
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>{isGeneratingAudio ? 'Loading…' : 'Play'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNextSentence}
            disabled={!hasText}
            aria-label="Next sentence"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-95 disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={`Change reading speed, currently ${rate.toFixed(1)}x`}
            className="min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 font-mono text-xs font-semibold text-[var(--accent-text)] active:scale-95"
          >
            {rate.toFixed(1)}x
          </button>

          <button
            type="button"
            onClick={onJumpToControls}
            aria-label="Open full voice and accessibility settings"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] active:scale-95"
          >
            <Sliders className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Controls</span>
          </button>
        </div>
      </div>
    </div>
  );
}
