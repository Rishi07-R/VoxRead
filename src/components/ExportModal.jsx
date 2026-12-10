import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  Download,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Radio,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  isTabAudioCaptureSupported,
  resolvePiperVoiceForExport,
  exportViaPiperVoice,
  recordTabAudioForSpeech,
  triggerBlobDownload,
} from '../utils/audioExporter';

export default function ExportModal({
  isOpen,
  onClose,
  documentTitle,
  speechChunks,
  selectedVoice,
  piperVoices = [],
  detectedLanguageLocale = 'en-US',
  isMixedScript = false,
  autoSwitchLanguage = true,
  rate,
  pitch,
  sentenceDelayMs,
  onStopActivePlayback,
}) {
  const [exportMode, setExportMode] = useState('piper'); // 'piper' (Mode A) | 'tab' (Mode B)
  const [format, setFormat] = useState('wav');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState({ stage: '', message: '', percent: 0 });
  const [error, setError] = useState('');
  const [completedFile, setCompletedFile] = useState('');
  const abortControllerRef = useRef(null);

  const isSystemVoiceActive = !selectedVoice || selectedVoice.engine === 'system';
  const tabCaptureSupported = isTabAudioCaptureSupported();

  const piperResolution = useMemo(
    () =>
      resolvePiperVoiceForExport(
        selectedVoice,
        piperVoices,
        selectedVoice?.languageCode || detectedLanguageLocale
      ),
    [selectedVoice, piperVoices, detectedLanguageLocale]
  );

  // Default to Mode A (Piper .wav) when a Piper voice is active/cached;
  // prefer Mode B (Record OS Voice) in Chromium/Edge when using OS voices for mixed-script or unsupported Piper locales
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setCompletedFile('');
    if (
      isSystemVoiceActive &&
      tabCaptureSupported &&
      (!piperResolution.matchedLocale || (isMixedScript && !piperResolution.voice?.isCached))
    ) {
      setExportMode('tab');
      setFormat('webm');
    } else {
      setExportMode('piper');
      setFormat('wav');
    }
  }, [
    isOpen,
    isSystemVoiceActive,
    isMixedScript,
    piperResolution.matchedLocale,
    piperResolution.voice?.isCached,
    tabCaptureSupported,
  ]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isExporting, onClose]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const sanitizeFilename = (name) =>
    (name || 'voxread-audio')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'voxread-audio';

  const handleStartExport = async () => {
    setError('');
    setCompletedFile('');
    setIsExporting(true);
    setProgress({ stage: 'starting', message: 'Preparing audio export...', percent: 2 });

    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Synchronously create & unlock AudioContext during the user click so WAV/WEBM encoding never hangs
    let unlockedCtx = null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        unlockedCtx = new AudioCtx();
        if (unlockedCtx.state === 'suspended') {
          unlockedCtx.resume().catch(() => {});
        }
      }
    } catch {
      unlockedCtx = null;
    }

    onStopActivePlayback?.();

    const filename = `${sanitizeFilename(documentTitle)}.${format}`;

    try {
      let audioBlob = null;

      if (exportMode === 'piper') {
        if (!piperResolution.voice) {
          throw new Error('No Piper WASM voice is available for offline synthesis.');
        }
        audioBlob = await exportViaPiperVoice({
          speechChunks,
          voice: piperResolution.voice,
          piperVoices,
          autoSwitchLanguage,
          rate,
          sentenceDelayMs,
          format,
          unlockedAudioCtx: unlockedCtx,
          onProgress: setProgress,
          abortSignal: controller.signal,
        });
      } else {
        audioBlob = await recordTabAudioForSpeech({
          speechChunks,
          voice: selectedVoice?.rawVoice || null,
          voiceLocale: selectedVoice?.languageCode || detectedLanguageLocale,
          autoSwitchLanguage,
          rate,
          pitch,
          sentenceDelayMs,
          format,
          unlockedAudioCtx: unlockedCtx,
          onProgress: setProgress,
          abortSignal: controller.signal,
        });
      }

      triggerBlobDownload(audioBlob, filename);
      setCompletedFile(filename);
      setProgress({
        stage: 'done',
        message: `Downloaded ${filename} successfully.`,
        percent: 100,
      });
    } catch (err) {
      if (err?.name === 'AbortError' || err?.message === 'Export cancelled.') {
        setError('Audio export was cancelled. Normal playback remains ready.');
      } else if (err?.name === 'NotAllowedError') {
        setError(
          'Screen/tab audio permission was declined. Normal browser reading was not affected.'
        );
      } else {
        setError(err?.message || 'Could not export audio. Please try again.');
      }
      setProgress({ stage: '', message: '', percent: 0 });
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
      if (unlockedCtx) {
        unlockedCtx.close().catch(() => {});
      }
    }
  };

  const handleCancelExport = () => {
    abortControllerRef.current?.abort();
  };

  const canExport =
    speechChunks.length > 0 &&
    (exportMode === 'piper' ? Boolean(piperResolution.voice) : tabCaptureSupported);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Download className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="export-modal-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Export Spoken Audio
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                100% browser-based WAV or WEBM export ({speechChunks.length} sentences)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Close Export Audio dialog"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="vox-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {/* Export Mode Picker: Mode A vs Mode B */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Export Method
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  setExportMode('piper');
                  setFormat('wav');
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  exportMode === 'piper'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Mode A · Offline WAV (Piper)
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Direct WASM synthesis, no screen share prompt
                </div>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  setExportMode('tab');
                  setFormat('webm');
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  exportMode === 'tab'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Mode B · Record OS Voice
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Tab Audio capture for native OS/Tamil/Telugu voices
                </div>
              </button>
            </div>
          </div>

          {/* Format Picker */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Output Format
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  id: 'wav',
                  label: 'WAV (Uncompressed PCM)',
                  desc: 'Universal compatibility, lossless quality',
                },
                {
                  id: 'webm',
                  label: 'WEBM (Opus Audio)',
                  desc: 'Smaller file size, compressed audio',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setFormat(opt.id)}
                  className={`min-h-14 rounded-xl border p-3 text-left transition ${
                    format === opt.id
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Mode Details & Fallback Notice */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5 text-xs text-[var(--text-secondary)]">
            {exportMode === 'piper' ? (
              <div className="space-y-1.5">
                <p className="font-semibold text-[var(--text-primary)]">
                  Offline Piper WASM Voice:{' '}
                  <span className="text-[var(--accent-text)]">
                    {piperResolution.voice
                      ? `${piperResolution.voice.name} (${piperResolution.voice.languageCode}) · ${
                          piperResolution.voice.isCached ? 'Cached Offline' : piperResolution.voice.qualityBadge || 'Downloads on export'
                        }`
                      : 'Unavailable'}
                  </span>
                </p>
                {piperResolution.isFallback && piperResolution.matchedLocale && (
                  <p>
                    Since a Browser / OS voice is active for playback, Mode A automatically uses the matching Piper WASM voice so you get a genuine <code className="font-mono">.{format}</code> file without tab recording.
                  </p>
                )}
                {piperResolution.isFallback && !piperResolution.matchedLocale && (
                  <p className="text-[var(--text-primary)]">
                    Piper WASM does not publish a model for{' '}
                    <strong>{selectedVoice?.languageCode || detectedLanguageLocale}</strong>, so Mode A falls back to English Piper (<strong>{piperResolution.voice?.name}</strong>). Switch to{' '}
                    <strong>Mode B · Record OS Voice</strong> above to record your native OS voice instead.
                  </p>
                )}
                {!piperResolution.isFallback && (
                  <p>
                    Synthesizes genuine {format.toUpperCase()} audio completely inside your browser via WebAssembly with configured inter-sentence pauses.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="font-semibold text-[var(--text-primary)]">
                  Record OS Voice (Tab Audio Capture)
                </p>
                <p>
                  Browser voices (<code className="font-mono">window.speechSynthesis</code>) do not expose raw PCM bytes, so VoxRead records the current tab&apos;s audio stream via <code className="font-mono">getDisplayMedia</code> (stopping video tracks immediately). When prompted, choose <strong>This Tab</strong> and enable <strong>Share tab audio</strong>.
                </p>
              </div>
            )}
          </div>

          {exportMode === 'tab' && !tabCaptureSupported && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>
                Tab audio capture requires a desktop Chromium browser (Chrome or Edge). Use{' '}
                <strong>Mode A · Offline WAV (Piper)</strong> for direct browser export.
              </span>
            </div>
          )}

          {/* Progress State */}
          {isExporting && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-soft)] p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--accent-text)]">
                <span className="inline-flex items-center gap-1.5">
                  {progress.stage === 'recording' ? (
                    <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  {progress.message}
                </span>
                <span className="font-mono">{progress.percent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-200"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Completed State */}
          {completedFile && !error && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Export complete: <strong>{completedFile}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-5 py-3.5">
          {isExporting ? (
            <button
              type="button"
              onClick={handleCancelExport}
              className="min-h-11 rounded-lg border border-red-400/40 bg-[var(--bg-surface)] px-4 text-sm font-semibold text-red-600 hover:bg-red-500/10"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                disabled={!canExport}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-semibold text-[var(--accent-contrast)] shadow-xs transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {exportMode === 'piper'
                  ? `Synthesize & Export ${format.toUpperCase()}`
                  : `Record OS Voice (${format.toUpperCase()})`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
