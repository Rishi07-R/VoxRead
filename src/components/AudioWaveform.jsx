import React, { useEffect, useRef, useState } from 'react';

const BAR_COUNT = 20;
const STATIC_PLAYING_PROFILE = [
  26, 38, 56, 72, 62, 84, 92, 68, 54, 78,
  88, 64, 48, 76, 86, 58, 42, 60, 44, 28,
];

export default function AudioWaveform({
  analyserNode,
  status,
  isGeneratingAudio,
  isSystemSpeechActive,
}) {
  const barRefs = useRef([]);
  const rafRef = useRef(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  useEffect(() => {
    const setBarHeights = (heights, active) => {
      for (let i = 0; i < BAR_COUNT; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const pct = Math.max(14, Math.min(100, heights[i] ?? 16));
        el.style.height = `${pct}%`;
        el.style.opacity = active ? '1' : '0.45';
      }
    };

    if (reducedMotion) {
      if (status === 'playing') {
        setBarHeights(STATIC_PLAYING_PROFILE, true);
      } else {
        setBarHeights(Array(BAR_COUNT).fill(18), false);
      }
      return undefined;
    }

    const freqData = analyserNode
      ? new Uint8Array(analyserNode.frequencyBinCount)
      : null;

    const tick = (nowMs) => {
      const t = nowMs / 1000;
      const heights = new Array(BAR_COUNT);

      if (status === 'playing' && !isGeneratingAudio) {
        if (analyserNode && freqData && !isSystemSpeechActive) {
          analyserNode.getByteFrequencyData(freqData);
          let totalEnergy = 0;
          for (let k = 0; k < freqData.length; k++) totalEnergy += freqData[k];

          if (totalEnergy > 10) {
            // Map lower/mid speech bins cleanly across the 20 visual bars (symmetric speech energy)
            const usableBins = Math.min(freqData.length, 24);
            for (let i = 0; i < BAR_COUNT; i++) {
              const normIdx = Math.abs((i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2));
              const binIdx = Math.min(usableBins - 1, Math.floor(normIdx * (usableBins * 0.75)));
              const rawVal = freqData[binIdx] / 255;
              const boosted = Math.pow(rawVal, 0.78) * 100;
              heights[i] = Math.max(16, boosted);
            }
          } else {
            // Brief inter-word micro-pause: gentle calm ripple
            for (let i = 0; i < BAR_COUNT; i++) {
              heights[i] = 18 + Math.sin(t * 4 + i * 0.5) * 6;
            }
          }
        } else {
          // Harmonic speech-cadence envelope for Browser System Voices
          for (let i = 0; i < BAR_COUNT; i++) {
            const centerWeight = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / (BAR_COUNT / 2);
            const wave =
              Math.abs(Math.sin(t * 7.2 + i * 0.55)) * 0.5 +
              Math.abs(Math.cos(t * 11.4 - i * 0.38)) * 0.5;
            heights[i] = 18 + wave * (40 + centerWeight * 42);
          }
        }
        setBarHeights(heights, true);
      } else if (status === 'paused' || isGeneratingAudio) {
        // Calm breathing baseline
        for (let i = 0; i < BAR_COUNT; i++) {
          const breath = (Math.sin(t * 2.1 + i * 0.35) + 1) * 0.5;
          heights[i] = 16 + breath * 14;
        }
        setBarHeights(heights, false);
      } else {
        setBarHeights(Array(BAR_COUNT).fill(16), false);
        return; // No need to spin RAF while idle
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    if (status === 'playing' || status === 'paused' || isGeneratingAudio) {
      rafRef.current = window.requestAnimationFrame(tick);
    } else {
      setBarHeights(Array(BAR_COUNT).fill(16), false);
    }

    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [analyserNode, status, isGeneratingAudio, isSystemSpeechActive, reducedMotion]);

  const statusText =
    isGeneratingAudio
      ? 'Synthesizing audio'
      : status === 'playing'
        ? isSystemSpeechActive
          ? 'Browser voice active'
          : 'Neural audio live'
        : status === 'paused'
          ? 'Paused'
          : 'Ready';

  return (
    <div
      aria-label={`Audio waveform visualizer (${statusText})`}
      className="flex h-11 items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5"
    >
      <div className="flex h-6 flex-1 items-center justify-between gap-[3px]" aria-hidden="true">
        {Array.from({ length: BAR_COUNT }).map((_, idx) => (
          <span
            key={idx}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            style={{ height: '16%' }}
            className="w-1 rounded-full bg-[var(--accent-primary)] transition-[opacity] duration-150"
          />
        ))}
      </div>
      <span className="shrink-0 text-[11px] font-medium text-[var(--text-secondary)]">
        {statusText}
      </span>
    </div>
  );
}
