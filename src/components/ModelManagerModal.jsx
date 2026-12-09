import React, { useEffect } from 'react';
import {
  X,
  Cpu,
  HardDrive,
  Trash2,
  Download,
  AlertTriangle,
  Volume2,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { formatBytes } from '../data/piperVoicesCatalog';

export default function ModelManagerModal({
  isOpen,
  onClose,
  systemVoiceCount = 0,
  wasmSupported = true,
  cachedPiperList = [],
  downloadProgress,
  modelActionError,
  selectedVoice,
  onDownloadVoice,
  onRemovePiperModel,
  onClearAllModels,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalPiperBytes = cachedPiperList.reduce(
    (acc, m) => acc + (m.sizeBytes || 0),
    0
  );
  const isDownloading = Boolean(downloadProgress);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="piper-manager-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="piper-manager-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Two-Tier Client-Side TTS &amp; Storage
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                100% browser-based speech synthesis — zero servers, zero API keys.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Piper Voice Manager"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="vox-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {/* Two-Tier Summary */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide text-emerald-700 uppercase">
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Tier 1 · Default
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  0 MB RAM
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">
                Browser / OS Voices
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                <strong>{systemVoiceCount}</strong> installed voices via{' '}
                <code className="font-mono">window.speechSynthesis</code>. Prioritizes &ldquo;Natural&rdquo;, &ldquo;Online&rdquo;, and &ldquo;Neural&rdquo; voices automatically.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide text-[var(--accent-text)] uppercase">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Tier 2 · On-Demand
                </span>
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                  {wasmSupported ? 'WASM Ready' : 'Unsupported'}
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">
                Piper VITS WASM
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Single-threaded WASM with single-session eviction and automatic worker recycling (25 sentences / 2 min idle) plus direct <code className="font-mono">.wav</code> export.
              </p>
            </div>
          </section>

          {/* Active Download Progress / Error */}
          {isDownloading && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--accent-text)]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                  <span className="truncate">{downloadProgress.file}</span>
                </span>
                <span className="font-mono">{downloadProgress.percent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-150"
                  style={{ width: `${downloadProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {modelActionError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-700"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{modelActionError}</span>
            </div>
          )}

          {/* Cached Piper Models List */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cached Piper Voices ({cachedPiperList.length})</span>
              </h3>
              {totalPiperBytes > 0 && (
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={onClearAllModels}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-400/40 bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove All ({formatBytes(totalPiperBytes)})
                </button>
              )}
            </div>

            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
              {cachedPiperList.length === 0 ? (
                <div className="p-4 text-xs text-[var(--text-secondary)]">
                  No Piper voice models are currently downloaded. Select any <strong>Neural AI (Piper)</strong> voice from the voice dropdown to download on demand, or continue using free Tier 1 Browser / OS voices.
                </div>
              ) : (
                cachedPiperList.map((model) => (
                  <div
                    key={model.voiceId}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {model.label}
                        </span>
                        <span className="rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)]">
                          {model.languageCode}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {model.languageLabel} · {model.quality} quality ·{' '}
                        {formatBytes(model.sizeBytes)} in IndexedDB
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => onRemovePiperModel(model.voiceId)}
                      aria-label={`Remove ${model.label}`}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                ))
              )}

              {selectedVoice?.engine === 'piper' && !selectedVoice.isCached && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-surface-muted)] p-3.5">
                  <div>
                    <span className="block text-xs font-semibold text-[var(--text-primary)]">
                      Selected Voice: {selectedVoice.name} ({selectedVoice.languageCode})
                    </span>
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      Not cached yet · Est. {formatBytes(selectedVoice.estimatedBytes)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => onDownloadVoice(selectedVoice)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download Voice
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
