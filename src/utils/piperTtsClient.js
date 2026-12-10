/**
 * Client wrapper for the Tier 2 Piper VITS Web Worker.
 *
 * Implements automatic worker recycling:
 * - Terminates & recreates the WASM worker after 25 synthesized sentences
 *   OR after 2 minutes of inactivity so browser RAM remains bounded.
 */

const MAX_SENTENCES_PER_WORKER = 25;
const INACTIVITY_RECYCLE_MS = 2 * 60 * 1000;

class PiperWorkerClient {
  constructor() {
    this.worker = null;
    this.nextRequestId = 1;
    this.pending = new Map();
    this.sentencesProcessed = 0;
    this.idleTimer = null;
  }

  ensureWorker() {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../workers/piper.worker.js', import.meta.url),
        { type: 'module' }
      );
      this.sentencesProcessed = 0;
      this.worker.onmessage = (event) => {
        const { type, requestId, data, progress, error, aborted } = event.data || {};
        const entry = this.pending.get(requestId);
        if (!entry) return;

        if (type === 'progress') {
          entry.onProgress?.(progress);
          return;
        }

        this.pending.delete(requestId);
        if (type === 'error') {
          const err = new Error(error || 'Piper worker error');
          if (aborted) err.name = 'AbortError';
          entry.reject(err);
        } else {
          entry.resolve(data);
        }
      };
      this.worker.onerror = (event) => {
        const err = new Error(event?.message || 'Piper worker crashed.');
        for (const entry of this.pending.values()) {
          entry.reject(err);
        }
        this.pending.clear();
        this.recycleWorker();
      };
    }
    return this.worker;
  }

  scheduleIdleRecycle() {
    if (this.idleTimer) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.idleTimer = window.setTimeout(() => {
      if (this.pending.size === 0) {
        this.recycleWorker();
      }
    }, INACTIVITY_RECYCLE_MS);
  }

  recycleWorker() {
    if (this.idleTimer) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
      this.sentencesProcessed = 0;
    }
  }

  sendRequest(type, payload, onProgress) {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, onProgress });
      worker.postMessage({ type, requestId, payload });
    });
  }

  async downloadVoice(voiceMeta, onProgress) {
    const res = await this.sendRequest('download', { voiceMeta }, onProgress);
    this.scheduleIdleRecycle();
    return res;
  }

  async cancelDownload() {
    if (!this.worker) return;
    let timer = null;
    try {
      await Promise.race([
        this.sendRequest('cancel_download', {}).catch(() => {}),
        new Promise((resolve) => {
          timer = window.setTimeout(() => {
            // Force-terminate worker if it does not ack cancel cleanly within 500ms
            for (const entry of this.pending.values()) {
              const err = new Error('Download cancelled.');
              err.name = 'AbortError';
              entry.reject(err);
            }
            this.pending.clear();
            this.recycleWorker();
            resolve();
          }, 500);
        }),
      ]);
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  async synthesize(voiceMeta, text, rate = 1.0, onProgress) {
    if (this.sentencesProcessed >= MAX_SENTENCES_PER_WORKER && this.pending.size === 0) {
      this.recycleWorker();
    }

    try {
      const result = await this.sendRequest(
        'synthesize',
        { voiceMeta, text, rate },
        onProgress
      );
      this.sentencesProcessed += 1;
      if (this.sentencesProcessed >= MAX_SENTENCES_PER_WORKER && this.pending.size === 0) {
        this.recycleWorker();
      } else {
        this.scheduleIdleRecycle();
      }
      return result;
    } catch (err) {
      this.scheduleIdleRecycle();
      throw err;
    }
  }

  async disposeSession() {
    if (!this.worker) return;
    await this.sendRequest('dispose', {}).catch(() => {});
  }
}

export const piperTtsClient = new PiperWorkerClient();
