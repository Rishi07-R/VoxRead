/**
 * IndexedDB storage manager for VoxRead's optional Tier 2 Piper VITS WASM models.
 * Models (.onnx + .onnx.json) are downloaded only on explicit user demand and verified
 * before being marked ready. No Cache Storage or Kokoro dependencies exist.
 */

const DB_NAME = 'voxread_piper_models_v1';
const DB_VERSION = 1;
const STORE_PIPER = 'piper_models';
const STORE_CATALOG = 'catalog_cache';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PIPER)) {
        db.createObjectStore(STORE_PIPER, { keyPath: 'voiceId' });
      }
      if (!db.objectStoreNames.contains(STORE_CATALOG)) {
        db.createObjectStore(STORE_CATALOG, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

export async function getCachedPiperModel(voiceId) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PIPER, 'readonly');
      const store = tx.objectStore(STORE_PIPER);
      const req = store.get(voiceId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function savePiperModel({
  voiceId,
  label,
  languageCode,
  languageLabel,
  quality,
  onnxBuffer,
  configJsonText,
}) {
  if (!onnxBuffer || onnxBuffer.byteLength === 0) {
    throw new Error('Cannot store an empty Piper ONNX model.');
  }
  const parsedConfig = JSON.parse(configJsonText);
  if (!parsedConfig?.audio?.sample_rate) {
    throw new Error('Invalid Piper model config JSON (missing audio.sample_rate).');
  }

  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PIPER, 'readwrite');
      const store = tx.objectStore(STORE_PIPER);
      store.put({
        voiceId,
        label,
        languageCode,
        languageLabel,
        quality,
        onnxBuffer,
        configJsonText,
        sizeBytes: onnxBuffer.byteLength + configJsonText.length,
        cachedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed.'));
    });
  } finally {
    db.close();
  }
}

export async function listCachedPiperModels() {
  if (typeof indexedDB === 'undefined') return [];
  try {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PIPER, 'readonly');
        const store = tx.objectStore(STORE_PIPER);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = (req.result || []).map((row) => ({
            voiceId: row.voiceId,
            label: row.label,
            languageCode: row.languageCode,
            languageLabel: row.languageLabel,
            quality: row.quality,
            sizeBytes: row.sizeBytes || 0,
            cachedAt: row.cachedAt || 0,
          }));
          resolve(rows);
        };
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function deleteCachedPiperModel(voiceId) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PIPER, 'readwrite');
      tx.objectStore(STORE_PIPER).delete(voiceId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function clearAllPiperModels() {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PIPER, 'readwrite');
      tx.objectStore(STORE_PIPER).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getCatalogCache() {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_CATALOG, 'readonly');
        const req = tx.objectStore(STORE_CATALOG).get('piper_voices_v1');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function saveCatalogCache(voices) {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_CATALOG, 'readwrite');
        tx.objectStore(STORE_CATALOG).put({
          key: 'piper_voices_v1',
          voices,
          cachedAt: Date.now(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  } catch {
    // non-fatal
  }
}
