/**
 * Dedicated Web Worker for Tier 2 Piper VITS WASM synthesis & IndexedDB model caching.
 *
 * - Forces single-threaded WASM (`ort.env.wasm.numThreads = 1`) for low RAM and
 *   universal static hosting without COOP/COEP headers.
 * - Enforces single-session eviction: releases any previous ONNX InferenceSession
 *   before loading a new voice model.
 */

import * as ort from 'onnxruntime-web/wasm';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import { createPiperPhonemize } from './piperPhonemize';
import {
  getCachedPiperModel,
  savePiperModel,
} from '../utils/piperModelStorage';

const PIPER_PHONEMIZE_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = {
  wasm: ortWasmUrl,
  mjs: ortMjsUrl,
};

let activeVoiceKey = null;
let activeSession = null;
let activeConfig = null;
let activeDownloadController = null;

async function evictActiveSession() {
  if (activeSession) {
    try {
      await activeSession.release?.();
    } catch {
      // ignore release failure
    }
  }
  activeSession = null;
  activeVoiceKey = null;
  activeConfig = null;
}

async function fetchWithProgress(url, onProgress, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
  }

  const total = Number(res.headers.get('Content-Length') || 0);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onProgress?.(buf.byteLength, buf.byteLength);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.(loaded, total);
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

async function downloadAndCacheVoice(voiceMeta, requestId) {
  if (activeDownloadController) {
    activeDownloadController.abort();
  }
  const controller = new AbortController();
  activeDownloadController = controller;

  try {
    const existing = await getCachedPiperModel(voiceMeta.voiceKey);
    if (existing?.onnxBuffer && existing?.configJsonText) {
      return existing;
    }

    self.postMessage({
      type: 'progress',
      requestId,
      progress: {
        file: `${voiceMeta.voiceKey}.onnx.json`,
        loaded: 0,
        total: 100,
        percent: 2,
      },
    });

    const configRes = await fetch(voiceMeta.configUrl, { signal: controller.signal });
    if (!configRes.ok) {
      throw new Error(`Failed to fetch Piper config (HTTP ${configRes.status})`);
    }
    const configJsonText = await configRes.text();
    const parsedCfg = JSON.parse(configJsonText);
    if (!parsedCfg?.audio?.sample_rate) {
      throw new Error('Downloaded Piper config JSON is invalid.');
    }

    const onnxBuffer = await fetchWithProgress(
      voiceMeta.onnxUrl,
      (loaded, total) => {
        const expectedTotal = total || voiceMeta.estimatedBytes || loaded;
        const percent = expectedTotal
          ? Math.min(99, Math.max(2, Math.round((loaded / expectedTotal) * 100)))
          : 50;
        self.postMessage({
          type: 'progress',
          requestId,
          progress: {
            file: `${voiceMeta.name} (${voiceMeta.voiceKey}.onnx)`,
            loaded,
            total: expectedTotal,
            percent,
          },
        });
      },
      controller.signal
    );

    await savePiperModel({
      voiceId: voiceMeta.voiceKey,
      label: voiceMeta.name,
      languageCode: voiceMeta.languageCode,
      languageLabel: voiceMeta.languageLabel,
      quality: voiceMeta.quality,
      onnxBuffer,
      configJsonText,
    });

    return await getCachedPiperModel(voiceMeta.voiceKey);
  } finally {
    if (activeDownloadController === controller) {
      activeDownloadController = null;
    }
  }
}

async function ensureSession(voiceMeta, requestId) {
  if (activeSession && activeVoiceKey === voiceMeta.voiceKey && activeConfig) {
    return { session: activeSession, config: activeConfig };
  }

  // Single-session eviction: free previous model BEFORE loading next
  await evictActiveSession();

  let cached = await getCachedPiperModel(voiceMeta.voiceKey);
  if (!cached?.onnxBuffer || !cached?.configJsonText) {
    cached = await downloadAndCacheVoice(voiceMeta, requestId);
  }

  const config = JSON.parse(cached.configJsonText);
  const session = await ort.InferenceSession.create(cached.onnxBuffer, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });

  activeVoiceKey = voiceMeta.voiceKey;
  activeSession = session;
  activeConfig = config;
  return { session, config };
}

async function phonemizeText(text, espeakVoice) {
  const cleaned = String(text || '')
    .replace(/[#*`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const input = JSON.stringify([{ text: cleaned }]);
  return new Promise((resolve, reject) => {
    let settled = false;
    let lastErrMsg = '';
    createPiperPhonemize({
      print: (data) => {
        if (settled) return;
        try {
          const parsed = JSON.parse(data);
          settled = true;
          resolve(parsed.phoneme_ids || []);
        } catch (err) {
          settled = true;
          reject(err);
        }
      },
      printErr: (msg) => {
        if (msg) lastErrMsg = String(msg);
      },
      locateFile: (url) => {
        if (url.endsWith('.wasm')) return `${PIPER_PHONEMIZE_WASM_BASE}.wasm`;
        if (url.endsWith('.data')) return `${PIPER_PHONEMIZE_WASM_BASE}.data`;
        return url;
      },
    })
      .then((module) => {
        module.callMain([
          '-l',
          espeakVoice,
          '--input',
          input,
          '--espeak_data',
          '/espeak-ng-data',
        ]);
        if (!settled) {
          settled = true;
          if (lastErrMsg && lastErrMsg.toLowerCase().includes('fatal')) {
            reject(new Error(lastErrMsg));
          } else {
            resolve([]);
          }
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      });
  });
}

self.onmessage = async (event) => {
  const { type, requestId, payload } = event.data || {};

  try {
    if (type === 'cancel_download') {
      activeDownloadController?.abort();
      activeDownloadController = null;
      self.postMessage({ type: 'result', requestId, data: { cancelled: true } });
      return;
    }

    if (type === 'dispose') {
      await evictActiveSession();
      self.postMessage({ type: 'result', requestId, data: { disposed: true } });
      return;
    }

    if (type === 'download') {
      await downloadAndCacheVoice(payload.voiceMeta, requestId);
      self.postMessage({ type: 'result', requestId, data: { downloaded: true } });
      return;
    }

    if (type === 'synthesize') {
      const { voiceMeta, text, rate = 1.0 } = payload;
      const clean = (text || '').trim();
      if (!clean) {
        self.postMessage({
          type: 'result',
          requestId,
          data: { samplesBuffer: new ArrayBuffer(0), sampleRate: 22050 },
        });
        return;
      }

      const { session, config } = await ensureSession(voiceMeta, requestId);
      const espeakVoice = config?.espeak?.voice || voiceMeta.languageCode || 'en-us';
      const phonemeIds = await phonemizeText(clean, espeakVoice);

      if (!phonemeIds || phonemeIds.length === 0) {
        self.postMessage({
          type: 'result',
          requestId,
          data: { samplesBuffer: new ArrayBuffer(0), sampleRate: config?.audio?.sample_rate || 22050 },
        });
        return;
      }

      const noiseScale = config?.inference?.noise_scale ?? 0.667;
      const baseLengthScale = config?.inference?.length_scale ?? 1.0;
      const noiseW = config?.inference?.noise_w ?? 0.8;
      const clampedRate = Math.max(0.5, Math.min(2.5, Number(rate) || 1.0));
      const adjustedLengthScale = baseLengthScale / clampedRate;

      const phonemeInt64 = BigInt64Array.from(phonemeIds.map((id) => BigInt(id)));
      const feeds = {
        input: new ort.Tensor('int64', phonemeInt64, [1, phonemeIds.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(phonemeIds.length)]), [1]),
        scales: new ort.Tensor('float32', new Float32Array([noiseScale, adjustedLengthScale, noiseW]), [3]),
      };

      if (config?.speaker_id_map && Object.keys(config.speaker_id_map).length > 0) {
        feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
      }

      const outputMap = await session.run(feeds);
      const pcm = outputMap?.output?.data
        ? new Float32Array(outputMap.output.data)
        : new Float32Array(0);
      const sampleRate = Number(config?.audio?.sample_rate || 22050);

      self.postMessage(
        {
          type: 'result',
          requestId,
          data: {
            samplesBuffer: pcm.buffer,
            sampleRate,
          },
        },
        [pcm.buffer]
      );
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId,
      error: err?.name === 'AbortError' ? 'Download cancelled.' : err?.message || 'Piper synthesis failed.',
      aborted: err?.name === 'AbortError',
    });
  }
};
