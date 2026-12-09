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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5]">
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="piper-manager-title"
                className="text-base font-semibold text-[#0F172A]"
              >
                Two-Tier Client-Side TTS &amp; Storage
              </h2>
              <p className="text-xs text-[#64748B]">
                100% browser-based speech synthesis — zero servers, zero API keys.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Piper Voice Manager"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="vox-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {/* Two-Tier Summary */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/55 p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide text-emerald-700 uppercase">
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Tier 1 · Default
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  0 MB RAM
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#0F172A]">
                Browser / OS Voices
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                <strong>{systemVoiceCount}</strong> installed voices via{' '}
                <code className="font-mono">window.speechSynthesis</code>. Prioritizes &ldquo;Natural&rdquo;, &ldquo;Online&rdquo;, and &ldquo;Neural&rdquo; voices automatically.
              </p>
            </div>

            <div className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/45 p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide text-[#4F46E5] uppercase">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Tier 2 · On-Demand
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#4F46E5] border border-[#C7D2FE]">
                  {wasmSupported ? 'WASM Ready' : 'Unsupported'}
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#0F172A]">
                Piper VITS WASM
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                Single-threaded WASM with single-session eviction and automatic worker recycling (25 sentences / 2 min idle) plus direct <code className="font-mono">.wav</code> export.
              </p>
            </div>
          </section>

          {/* Active Download Progress / Error */}
          {isDownloading && (
            <div className="space-y-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/60 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#4F46E5]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                  <span className="truncate">{downloadProgress.file}</span>
                </span>
                <span className="font-mono">{downloadProgress.percent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#4F46E5] transition-all duration-150"
                  style={{ width: `${downloadProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {modelActionError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{modelActionError}</span>
            </div>
          )}

          {/* Cached Piper Models List */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cached Piper Voices ({cachedPiperList.length})</span>
              </h3>
              {totalPiperBytes > 0 && (
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={onClearAllModels}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove All ({formatBytes(totalPiperBytes)})
                </button>
              )}
            </div>

            <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0]">
              {cachedPiperList.length === 0 ? (
                <div className="p-4 text-xs text-[#64748B]">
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
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {model.label}
                        </span>
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                          {model.languageCode}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {model.languageLabel} · {model.quality} quality ·{' '}
                        {formatBytes(model.sizeBytes)} in IndexedDB
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => onRemovePiperModel(model.voiceId)}
                      aria-label={`Remove ${model.label}`}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                ))
              )}

              {selectedVoice?.engine === 'piper' && !selectedVoice.isCached && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC] p-3.5">
                  <div>
                    <span className="block text-xs font-semibold text-[#0F172A]">
                      Selected Voice: {selectedVoice.name} ({selectedVoice.languageCode})
                    </span>
                    <span className="block text-[11px] text-[#64748B]">
                      Not cached yet · Est. {formatBytes(selectedVoice.estimatedBytes)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => onDownloadVoice(selectedVoice)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 text-xs font-semibold text-white hover:bg-[#4338CA] disabled:opacity-40"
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
