/**
 * Audio Export utility for VoxRead (100% client-side, zero server dependencies).
 *
 * Supports:
 * 1. Direct client-side Piper VITS WASM synthesis -> genuine WAV/WEBM.
 * 2. Browser tab-audio capture via navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
 *    + MediaRecorder for Browser / OS voices.
 */

import { piperTtsClient } from './piperTtsClient';
import { CURATED_PIPER_VOICES } from '../data/piperVoicesCatalog';
import { detectTextLanguage } from './languageDetector';
import { bindUtteranceVoiceAndLang } from '../hooks/useSpeechEngine';

export function resolvePiperVoiceForExport(
  selectedVoice,
  piperVoices = CURATED_PIPER_VOICES,
  targetLocale = 'en-US'
) {
  if (selectedVoice?.engine === 'piper') {
    return {
      voice: selectedVoice,
      isFallback: false,
      matchedLocale: true,
    };
  }

  const catalog = Array.isArray(piperVoices) && piperVoices.length > 0
    ? piperVoices
    : CURATED_PIPER_VOICES;

  const localeLower = (targetLocale || selectedVoice?.languageCode || 'en-US')
    .toLowerCase()
    .replace('_', '-');
  const baseLang = localeLower.split('-')[0];

  const rank = (list) =>
    [...list].sort((a, b) => {
      if (Boolean(a.isCached) !== Boolean(b.isCached)) return a.isCached ? -1 : 1;
      const qScore = (v) => (v.quality === 'low' ? 3 : v.quality === 'medium' ? 2 : 1);
      return qScore(b) - qScore(a);
    })[0];

  const exactMatch = rank(
    catalog.filter((v) => (v.languageCode || '').toLowerCase() === localeLower)
  );
  if (exactMatch) {
    return { voice: exactMatch, isFallback: true, matchedLocale: true };
  }

  const baseMatch = rank(
    catalog.filter((v) => (v.languageCode || '').toLowerCase().split('-')[0] === baseLang)
  );
  if (baseMatch) {
    return { voice: baseMatch, isFallback: true, matchedLocale: true };
  }

  const defaultEn =
    catalog.find((v) => v.isCached && (v.languageCode || '').startsWith('en')) ||
    catalog.find((v) => v.voiceKey === 'en_US-ryan-low') ||
    catalog.find((v) => v.voiceKey === 'en_US-lessac-medium') ||
    catalog[0] ||
    null;

  return { voice: defaultEn, isFallback: true, matchedLocale: false };
}

export function isTabAudioCaptureSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getDisplayMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
  );
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM WAV Blob.
 */
function encodeAudioBufferToWav(audioBuffer) {
  const numChannels = Math.min(audioBuffer.numberOfChannels, 2);
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Converts a recorded WebM/Opus Blob into a genuine WAV Blob via Web Audio API.
 */
async function convertBlobToWav(blob, unlockedAudioCtx = null) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser for WAV encoding.');
  }
  const audioCtx = unlockedAudioCtx || new AudioCtx();
  const shouldClose = !unlockedAudioCtx;
  try {
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    return encodeAudioBufferToWav(audioBuffer);
  } finally {
    if (shouldClose) {
      await audioCtx.close().catch(() => {});
    }
  }
}

/**
 * Triggers a clean browser download for a Blob and revokes the object URL afterwards.
 */
export function triggerBlobDownload(blob, filename) {
  if (!blob || blob.size === 0) {
    throw new Error('Cannot download an empty audio recording.');
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}

/**
 * Records spoken Web Speech API playback via browser tab-audio capture (getDisplayMedia + MediaRecorder).
 * Automatically stops video tracks cleanly and returns a genuine .webm or .wav Blob.
 */
export async function recordTabAudioForSpeech({
  speechChunks,
  voice,
  voiceLocale = 'en-US',
  autoSwitchLanguage = true,
  rate,
  pitch,
  sentenceDelayMs,
  format = 'webm',
  unlockedAudioCtx = null,
  onProgress,
  abortSignal,
}) {
  if (!isTabAudioCaptureSupported()) {
    throw new Error(
      'Tab audio capture is not supported in this browser. Please use a desktop Chromium browser (Chrome or Edge).'
    );
  }

  if (!speechChunks || speechChunks.length === 0) {
    throw new Error('There is no readable text to export.');
  }

  let displayStream = null;
  let audioStream = null;
  let recorder = null;
  let cancelled = false;
  let delayTimer = null;

  const cleanup = () => {
    if (delayTimer) {
      clearTimeout(delayTimer);
      delayTimer = null;
    }
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    if (displayStream) {
      displayStream.getTracks().forEach((t) => t.stop());
    }
    if (audioStream) {
      audioStream.getTracks().forEach((t) => t.stop());
    }
  };

  const onAbort = () => {
    cancelled = true;
    window.speechSynthesis?.cancel();
    cleanup();
  };

  if (abortSignal) {
    if (abortSignal.aborted) {
      throw new Error('Export cancelled.');
    }
    abortSignal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    onProgress?.({ stage: 'prompt', message: 'Waiting for browser tab audio permission...', percent: 5 });

    displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      systemAudio: 'include',
    });

    const audioTracks = displayStream.getAudioTracks();
    if (audioTracks.length === 0) {
      throw new Error(
        'No tab audio track was shared. Select "This Tab" and ensure "Also share tab audio" is switched ON.'
      );
    }

    // Keep the backing video track intact until export finishes so Chromium/Edge
    // does not prematurely terminate the tab audio capture pipeline.
    audioStream = new MediaStream(audioTracks);
    let shareStoppedEarly = false;
    audioTracks[0].addEventListener('ended', () => {
      shareStoppedEarly = true;
    });

    const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find(
      (mime) => MediaRecorder.isTypeSupported(mime)
    );

    recorder = preferredMime
      ? new MediaRecorder(audioStream, { mimeType: preferredMime })
      : new MediaRecorder(audioStream);

    const recordedParts = [];
    const stoppedPromise = new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedParts.push(event.data);
        }
      };
      recorder.onerror = (event) => {
        reject(new Error(event?.error?.message || 'MediaRecorder encountered an error.'));
      };
      recorder.onstop = () => resolve();
    });

    // Clear stale Web Speech queue and wait a short tick so Chromium does not drop the first utterance
    window.speechSynthesis.cancel();
    await new Promise((resolve) => {
      delayTimer = setTimeout(resolve, 60);
    });

    recorder.start(250);

    onProgress?.({
      stage: 'recording',
      message: `Recording spoken audio (0/${speechChunks.length} sentences)...`,
      percent: 10,
    });

    const primaryVoiceObj = voice
      ? { engine: 'system', rawVoice: voice, languageCode: voice.lang || voiceLocale }
      : { engine: 'system', rawVoice: null, languageCode: voiceLocale };

    for (let i = 0; i < speechChunks.length; i++) {
      if (cancelled || shareStoppedEarly) {
        throw new Error('Export cancelled.');
      }

      const rawChunk = speechChunks[i]?.trim();
      const chunkText = rawChunk?.replace(/[#*`]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!chunkText) continue;

      let chunkVoiceObj = primaryVoiceObj;
      let chunkLocale = primaryVoiceObj.languageCode || voiceLocale;
      if (autoSwitchLanguage) {
        const detected = detectTextLanguage(chunkText);
        const detBase = (detected.locale || '').toLowerCase().split('-')[0];
        const priBase = (chunkLocale || '').toLowerCase().split('-')[0];
        if (detected.confidence >= 0.72 && detBase && detBase !== priBase) {
          chunkVoiceObj = null;
          chunkLocale = detected.locale;
        }
      }

      await new Promise((resolve, reject) => {
        let done = false;
        let started = false;
        let watchdog = null;
        let pollTimer = null;

        const finish = (err = null) => {
          if (done) return;
          done = true;
          if (watchdog) clearTimeout(watchdog);
          if (pollTimer) clearInterval(pollTimer);
          if (err) reject(err);
          else resolve();
        };

        const utterance = new SpeechSynthesisUtterance(chunkText);
        bindUtteranceVoiceAndLang(utterance, chunkVoiceObj, chunkLocale);
        utterance.rate = rate;
        utterance.pitch = pitch;

        utterance.onstart = () => {
          started = true;
          if (watchdog) {
            clearTimeout(watchdog);
            watchdog = null;
          }
          pollTimer = setInterval(() => {
            if (cancelled || shareStoppedEarly) {
              finish(new Error('Export cancelled.'));
              return;
            }
            if (
              started &&
              !window.speechSynthesis.speaking &&
              !window.speechSynthesis.pending &&
              !window.speechSynthesis.paused
            ) {
              finish();
            }
          }, 250);
        };

        utterance.onend = () => finish();
        utterance.onerror = (ev) => {
          if (ev.error === 'interrupted' || ev.error === 'canceled') {
            finish(new Error('Export cancelled.'));
          } else {
            // Skip failing regional/unsupported chunk cleanly instead of aborting full export
            finish();
          }
        };

        // 3.5s start watchdog in case the browser silently drops an utterance
        watchdog = setTimeout(() => {
          if (!started) {
            window.speechSynthesis.cancel();
            finish();
          }
        }, 3500);

        window.speechSynthesis.cancel();
        delayTimer = setTimeout(() => {
          if (cancelled || shareStoppedEarly) {
            finish(new Error('Export cancelled.'));
            return;
          }
          window.speechSynthesis.speak(utterance);
        }, 40);
      });

      const pct = Math.round(10 + ((i + 1) / speechChunks.length) * 75);
      onProgress?.({
        stage: 'recording',
        message: `Recording sentence ${i + 1} of ${speechChunks.length}...`,
        percent: pct,
      });

      if (sentenceDelayMs > 0 && i < speechChunks.length - 1 && !cancelled) {
        await new Promise((resolve) => {
          delayTimer = setTimeout(resolve, sentenceDelayMs);
        });
      }
    }

    if (cancelled || shareStoppedEarly) {
      throw new Error('Export cancelled.');
    }

    // Brief tail pad so final syllable isn't clipped, then flush buffered frames
    await new Promise((resolve) => {
      delayTimer = setTimeout(resolve, 300);
    });

    if (recorder.state !== 'inactive') {
      try {
        recorder.requestData?.();
      } catch {
        // ignore if unsupported
      }
      recorder.stop();
    }
    await stoppedPromise;

    if (recordedParts.length === 0) {
      throw new Error(
        'No audio frames were captured. Ensure "Also share tab audio" was enabled — or if your OS voice bypasses tab audio, use Mode A · Offline WAV (Piper).'
      );
    }

    const rawBlob = new Blob(recordedParts, {
      type: recorder.mimeType || 'audio/webm',
    });

    if (rawBlob.size === 0) {
      throw new Error('Captured audio recording is empty. Try Mode A · Offline WAV (Piper).');
    }

    if (format === 'wav') {
      onProgress?.({ stage: 'encoding', message: 'Encoding genuine PCM WAV file...', percent: 92 });
      const wavBlob = await convertBlobToWav(rawBlob, unlockedAudioCtx);
      onProgress?.({ stage: 'done', message: 'WAV audio ready for download.', percent: 100 });
      return wavBlob;
    }

    onProgress?.({ stage: 'done', message: 'WEBM audio ready for download.', percent: 100 });
    return rawBlob;
  } finally {
    if (abortSignal) {
      abortSignal.removeEventListener('abort', onAbort);
    }
    cleanup();
  }
}

/**
 * Encodes concatenated mono Float32Array samples into a 16-bit PCM WAV Blob.
 */
function encodeFloat32SamplesToWav(samples, sampleRate) {
  const bytesPerSample = 2;
  const dataByteLength = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function resampleFloat32Linear(samples, srcRate, dstRate) {
  if (!samples || samples.length === 0 || srcRate === dstRate || !srcRate || !dstRate) {
    return samples;
  }
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = samples[idx] ?? 0;
    const b = samples[Math.min(idx + 1, samples.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/**
 * Direct client-side audio export using Piper VITS WASM inside the Web Worker.
 * Synthesizes normalized sentence chunks and merges PCM into a genuine WAV or WEBM file.
 */
export async function exportViaPiperVoice({
  speechChunks,
  voice,
  piperVoices = [],
  autoSwitchLanguage = true,
  rate = 1.0,
  sentenceDelayMs = 300,
  format = 'wav',
  unlockedAudioCtx = null,
  onProgress,
  abortSignal,
}) {
  if (!speechChunks || speechChunks.length === 0) {
    throw new Error('There is no readable text to export.');
  }
  if (!voice || voice.engine !== 'piper') {
    throw new Error('A Neural AI (Piper) voice must be selected for direct synthesis export.');
  }

  const chunkArrays = [];
  let targetSampleRate = null;

  const raceWithAbort = (promise) => {
    if (!abortSignal) return promise;
    if (abortSignal.aborted) {
      piperTtsClient.cancelDownload().catch(() => {});
      return Promise.reject(new Error('Export cancelled.'));
    }
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        const handleAbort = () => {
          piperTtsClient.cancelDownload().catch(() => {});
          reject(new Error('Export cancelled.'));
        };
        abortSignal.addEventListener('abort', handleAbort, { once: true });
      }),
    ]);
  };

  for (let i = 0; i < speechChunks.length; i++) {
    if (abortSignal?.aborted) {
      throw new Error('Export cancelled.');
    }

    const rawChunk = speechChunks[i]?.trim();
    const chunkText = rawChunk?.replace(/[#*`]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!chunkText) continue;

    // Route per-sentence if another cached Piper voice matches the chunk's detected language
    let activeVoiceForChunk = voice;
    if (autoSwitchLanguage && Array.isArray(piperVoices) && piperVoices.length > 0) {
      const detected = detectTextLanguage(chunkText);
      const detBase = (detected.locale || '').toLowerCase().split('-')[0];
      const curBase = (voice.languageCode || '').toLowerCase().split('-')[0];
      if (detected.confidence >= 0.72 && detBase && detBase !== curBase) {
        const cachedMatch = piperVoices.find(
          (v) =>
            v.engine === 'piper' &&
            v.isCached &&
            (v.languageCode || '').toLowerCase().split('-')[0] === detBase
        );
        if (cachedMatch) {
          activeVoiceForChunk = cachedMatch;
        }
      }
    }

    const pct = Math.round(5 + (i / speechChunks.length) * 80);
    onProgress?.({
      stage: 'synthesizing',
      message: `Synthesizing sentence ${i + 1}/${speechChunks.length} with ${activeVoiceForChunk.name}...`,
      percent: pct,
    });

    const res = await raceWithAbort(
      piperTtsClient.synthesize(activeVoiceForChunk, chunkText, rate, (prog) => {
        if (prog?.file) {
          onProgress?.({
            stage: 'downloading',
            message: `Downloading ${prog.file} (${prog.percent || 0}%)...`,
            percent: Math.min(85, prog.percent ? Math.round(5 + prog.percent * 0.4) : pct),
          });
        }
      })
    );

    if (abortSignal?.aborted) {
      throw new Error('Export cancelled.');
    }

    let pcm = new Float32Array(res.samplesBuffer);
    if (pcm.length > 0) {
      const chunkRate = res.sampleRate || 22050;
      if (!targetSampleRate) {
        targetSampleRate = chunkRate;
      } else if (chunkRate !== targetSampleRate) {
        pcm = resampleFloat32Linear(pcm, chunkRate, targetSampleRate);
      }
      chunkArrays.push(pcm);

      if (sentenceDelayMs > 0 && i < speechChunks.length - 1) {
        const padSamples = Math.round((sentenceDelayMs / 1000) * targetSampleRate);
        chunkArrays.push(new Float32Array(padSamples));
      }
    }
  }

  const finalSampleRate = targetSampleRate || 22050;
  const totalLength = chunkArrays.reduce((acc, arr) => acc + arr.length, 0);
  if (totalLength === 0) {
    throw new Error(
      'Piper could not phonemize these characters cleanly. Switch to Mode B · Record OS Voice or check that the matching language voice is active.'
    );
  }

  const merged = new Float32Array(totalLength);
  let cursor = 0;
  for (const arr of chunkArrays) {
    merged.set(arr, cursor);
    cursor += arr.length;
  }

  onProgress?.({ stage: 'encoding', message: `Encoding ${format.toUpperCase()} file...`, percent: 94 });
  const wavBlob = encodeFloat32SamplesToWav(merged, finalSampleRate);

  if (format === 'wav') {
    onProgress?.({ stage: 'done', message: 'WAV audio ready for download.', percent: 100 });
    return wavBlob;
  }

  // Convert WAV buffer to WEBM using unlocked AudioContext + MediaStreamDestination + MediaRecorder
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx || typeof MediaRecorder === 'undefined') {
    throw new Error('Browser does not support WEBM encoding; export as WAV instead.');
  }

  const ctx = unlockedAudioCtx || new AudioCtx();
  const shouldClose = !unlockedAudioCtx;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') {
      throw new Error('AudioContext remained suspended during WEBM transcoding. Please choose WAV format instead.');
    }

    const audioBuffer = await ctx.decodeAudioData(await wavBlob.arrayBuffer());
    const dest = ctx.createMediaStreamDestination();
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(dest);

    const mime = ['audio/webm;codecs=opus', 'audio/webm'].find((m) =>
      MediaRecorder.isTypeSupported(m)
    );
    if (!mime) {
      throw new Error('WEBM audio recording is not supported in this browser; please export as WAV.');
    }

    const recorder = new MediaRecorder(dest.stream, { mimeType: mime });
    const parts = [];
    const donePromise = new Promise((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) parts.push(ev.data);
      };
      recorder.onerror = (ev) => reject(new Error(ev?.error?.message || 'WEBM encoding failed.'));
      recorder.onstop = () => resolve();
    });

    recorder.start(200);
    source.start(0);
    await new Promise((resolve) => {
      const maxWait = setTimeout(resolve, Math.ceil(audioBuffer.duration * 1000) + 1500);
      source.onended = () => {
        clearTimeout(maxWait);
        resolve();
      };
    });
    if (recorder.state !== 'inactive') {
      recorder.requestData?.();
      recorder.stop();
    }
    await donePromise;

    const webmBlob = new Blob(parts, { type: mime });
    if (webmBlob.size === 0) {
      throw new Error('WEBM encoder produced an empty file; please export as WAV.');
    }
    onProgress?.({ stage: 'done', message: 'WEBM audio ready for download.', percent: 100 });
    return webmBlob;
  } finally {
    if (shouldClose) {
      await ctx.close().catch(() => {});
    }
  }
}
