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
async function convertBlobToWav(blob) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser for WAV encoding.');
  }
  const audioCtx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    return encodeAudioBufferToWav(audioBuffer);
  } finally {
    await audioCtx.close().catch(() => {});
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
  rate,
  pitch,
  sentenceDelayMs,
  format = 'webm',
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
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      preferCurrentTab: true,
    });

    const audioTracks = displayStream.getAudioTracks();
    // Stop video track immediately since we only need tab audio
    displayStream.getVideoTracks().forEach((track) => track.stop());

    if (audioTracks.length === 0) {
      throw new Error(
        'No audio track was shared. Please select the current VoxRead browser tab and ensure "Share tab audio" is checked.'
      );
    }

    audioStream = new MediaStream(audioTracks);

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

    // Ensure regular TTS queue is clear before recording
    window.speechSynthesis.cancel();
    recorder.start(250);

    onProgress?.({
      stage: 'recording',
      message: `Recording spoken audio (0/${speechChunks.length} sentences)...`,
      percent: 10,
    });

    for (let i = 0; i < speechChunks.length; i++) {
      if (cancelled) {
        throw new Error('Export cancelled.');
      }

      const chunkText = speechChunks[i]?.trim();
      if (!chunkText) continue;

      await new Promise((resolve, reject) => {
        const utterance = new SpeechSynthesisUtterance(chunkText);
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }
        utterance.rate = rate;
        utterance.pitch = pitch;

        utterance.onend = () => resolve();
        utterance.onerror = (ev) => {
          if (ev.error === 'interrupted' || ev.error === 'canceled') {
            reject(new Error('Export cancelled.'));
          } else {
            reject(new Error(`Speech synthesis error during export (${ev.error}).`));
          }
        };

        window.speechSynthesis.speak(utterance);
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

    if (cancelled) {
      throw new Error('Export cancelled.');
    }

    // Brief tail pad so final syllable isn't clipped
    await new Promise((resolve) => {
      delayTimer = setTimeout(resolve, 250);
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    await stoppedPromise;

    if (recordedParts.length === 0) {
      throw new Error('No audio data was captured during playback.');
    }

    const rawBlob = new Blob(recordedParts, {
      type: recorder.mimeType || 'audio/webm',
    });

    if (rawBlob.size === 0) {
      throw new Error('Captured audio recording is empty.');
    }

    if (format === 'wav') {
      onProgress?.({ stage: 'encoding', message: 'Encoding genuine PCM WAV file...', percent: 92 });
      const wavBlob = await convertBlobToWav(rawBlob);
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

/**
 * Direct client-side audio export using Piper VITS WASM inside the Web Worker.
 * Synthesizes normalized sentence chunks and merges PCM into a genuine WAV or WEBM file.
 */
export async function exportViaPiperVoice({
  speechChunks,
  voice,
  rate = 1.0,
  sentenceDelayMs = 300,
  format = 'wav',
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
  let targetSampleRate = 22050;

  for (let i = 0; i < speechChunks.length; i++) {
    if (abortSignal?.aborted) {
      throw new Error('Export cancelled.');
    }

    const chunkText = speechChunks[i]?.trim();
    if (!chunkText) continue;

    const pct = Math.round(5 + (i / speechChunks.length) * 80);
    onProgress?.({
      stage: 'synthesizing',
      message: `Synthesizing sentence ${i + 1}/${speechChunks.length} with Piper WASM...`,
      percent: pct,
    });

    const res = await piperTtsClient.synthesize(voice, chunkText, rate, (prog) => {
      if (prog?.file) {
        onProgress?.({
          stage: 'downloading',
          message: `Downloading ${prog.file} (${prog.percent || 0}%)...`,
          percent: Math.min(85, pct),
        });
      }
    });

    if (abortSignal?.aborted) {
      throw new Error('Export cancelled.');
    }

    const pcm = new Float32Array(res.samplesBuffer);
    if (pcm.length > 0) {
      targetSampleRate = res.sampleRate || targetSampleRate;
      chunkArrays.push(pcm);

      if (sentenceDelayMs > 0 && i < speechChunks.length - 1) {
        const padSamples = Math.round((sentenceDelayMs / 1000) * targetSampleRate);
        chunkArrays.push(new Float32Array(padSamples));
      }
    }
  }

  const totalLength = chunkArrays.reduce((acc, arr) => acc + arr.length, 0);
  if (totalLength === 0) {
    throw new Error('AI voice synthesis produced empty audio.');
  }

  const merged = new Float32Array(totalLength);
  let cursor = 0;
  for (const arr of chunkArrays) {
    merged.set(arr, cursor);
    cursor += arr.length;
  }

  onProgress?.({ stage: 'encoding', message: `Encoding ${format.toUpperCase()} file...`, percent: 94 });
  const wavBlob = encodeFloat32SamplesToWav(merged, targetSampleRate);

  if (format === 'wav') {
    onProgress?.({ stage: 'done', message: 'WAV audio ready for download.', percent: 100 });
    return wavBlob;
  }

  // Convert WAV buffer to WEBM using AudioContext + MediaStreamDestination + MediaRecorder
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx || typeof MediaRecorder === 'undefined') {
    throw new Error('Browser does not support WEBM encoding; try WAV export instead.');
  }

  const ctx = new AudioCtx();
  try {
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
      source.onended = resolve;
    });
    if (recorder.state !== 'inactive') recorder.stop();
    await donePromise;

    const webmBlob = new Blob(parts, { type: mime });
    onProgress?.({ stage: 'done', message: 'WEBM audio ready for download.', percent: 100 });
    return webmBlob;
  } finally {
    await ctx.close().catch(() => {});
  }
}
