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

  // Default to Mode A (Piper .wav) unless OS voice is in a language without Piper support (e.g. Tamil)
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setCompletedFile('');
    if (isSystemVoiceActive && !piperResolution.matchedLocale && tabCaptureSupported) {
      setExportMode('tab');
      setFormat('webm');
    } else {
      setExportMode('piper');
      setFormat('wav');
    }
  }, [isOpen, isSystemVoiceActive, piperResolution.matchedLocale, tabCaptureSupported]);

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
          rate,
          sentenceDelayMs,
          format,
          onProgress: setProgress,
          abortSignal: controller.signal,
        });
      } else {
        audioBlob = await recordTabAudioForSpeech({
          speechChunks,
          voice: selectedVoice?.rawVoice || null,
          rate,
          pitch,
          sentenceDelayMs,
          format,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5]">
              <Download className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="export-modal-title"
                className="text-base font-semibold text-[#0F172A]"
              >
                Export Spoken Audio
              </h2>
              <p className="text-xs text-[#64748B]">
                100% browser-based WAV or WEBM export ({speechChunks.length} sentences)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Close Export Audio dialog"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="vox-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {/* Export Mode Picker: Mode A vs Mode B */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#0F172A]">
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
                    ? 'border-[#4F46E5] bg-[#EEF2FF]/70 text-[#4F46E5]'
                    : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Mode A · Offline WAV (Piper)
                </div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">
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
                    ? 'border-[#4F46E5] bg-[#EEF2FF]/70 text-[#4F46E5]'
                    : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Mode B · Record OS Voice
                </div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">
                  Tab Audio capture for native OS/Tamil/Telugu voices
                </div>
              </button>
            </div>
          </div>

          {/* Format Picker */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#0F172A]">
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
                      ? 'border-[#4F46E5] bg-[#EEF2FF]/70 text-[#4F46E5]'
                      : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="mt-0.5 text-[11px] text-[#64748B]">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Mode Details & Fallback Notice */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#334155]">
            {exportMode === 'piper' ? (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#0F172A]">
                  Offline Piper WASM Voice:{' '}
                  <span className="text-[#4F46E5]">
                    {piperResolution.voice
                      ? `${piperResolution.voice.name} (${piperResolution.voice.languageCode})`
                      : 'Unavailable'}
                  </span>
                </p>
                {piperResolution.isFallback && piperResolution.matchedLocale && (
                  <p>
                    Since a Browser / OS voice is active for playback, Mode A automatically uses the matching Piper WASM voice so you get a genuine <code className="font-mono">.{format}</code> file without tab recording.
                  </p>
                )}
                {piperResolution.isFallback && !piperResolution.matchedLocale && (
                  <p className="text-amber-800">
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
                <p className="font-semibold text-[#0F172A]">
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
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Tab audio capture requires a desktop Chromium browser (Chrome or Edge). Use{' '}
                <strong>Mode A · Offline WAV (Piper)</strong> for direct browser export.
              </span>
            </div>
          )}

          {/* Progress State */}
          {isExporting && (
            <div className="space-y-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/60 p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#4F46E5]">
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
              <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#4F46E5] transition-all duration-200"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Completed State */}
          {completedFile && !error && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Export complete: <strong>{completedFile}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
          {isExporting ? (
            <button
              type="button"
              onClick={handleCancelExport}
              className="min-h-11 rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-lg border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                disabled={!canExport}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#4F46E5] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#4338CA] disabled:opacity-40"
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
