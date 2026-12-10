/**
 * Zero-API-Key Client-Side Document & Text Translator for VoxRead.
 *
 * Tier 1: Built-in Browser AI (`self.Translator` in Chrome 138+ / Edge 148+,
 *         plus `self.translation` fallback).
 * Tier 2: Universal keyless HTTPS fallback via `translate.googleapis.com/translate_a/single`.
 *
 * Preserves paragraph breaks, Markdown headings, bullet prefixes, and table separators
 * so translated text tokenizes cleanly for synchronized karaoke word highlighting.
 */

export const TRANSLATION_TARGET_LANGUAGES = [
  { code: 'original', locale: '', label: 'Original (No Translation)' },
  { code: 'te', locale: 'te-IN', label: 'Telugu' },
  { code: 'ta', locale: 'ta-IN', label: 'Tamil' },
  { code: 'hi', locale: 'hi-IN', label: 'Hindi' },
  { code: 'kn', locale: 'kn-IN', label: 'Kannada' },
  { code: 'ml', locale: 'ml-IN', label: 'Malayalam' },
  { code: 'en', locale: 'en-US', label: 'English' },
  { code: 'es', locale: 'es-ES', label: 'Spanish' },
  { code: 'fr', locale: 'fr-FR', label: 'French' },
  { code: 'de', locale: 'de-DE', label: 'German' },
];

const MAX_CHUNK_CHARS = 1200;
const THROTTLE_DELAY_MS = 120;

const translationCache = new Map();

function hashText(str = '') {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${str.length}_${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

export function normalizeTranslatorLangCode(localeOrCode = 'en-US') {
  const clean = String(localeOrCode || '').trim().replace('_', '-');
  if (!clean) return 'en';
  if (clean.toLowerCase() === 'auto') return 'auto';
  const [base] = clean.split('-');
  return base.toLowerCase();
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Translation cancelled.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Translation cancelled.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function splitLongText(text, maxLen = MAX_CHUNK_CHARS) {
  if (text.length <= maxLen) return [text];
  const parts = [];
  const sentences = text.split(/(?<=[.!?।])\s+/);
  let current = '';

  for (const s of sentences) {
    if ((current ? `${current} ${s}` : s).length <= maxLen) {
      current = current ? `${current} ${s}` : s;
    } else {
      if (current) parts.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        let wordChunk = '';
        for (const word of s.split(/\s+/)) {
          if ((wordChunk ? `${wordChunk} ${word}` : word).length <= maxLen) {
            wordChunk = wordChunk ? `${wordChunk} ${word}` : word;
          } else {
            if (wordChunk) parts.push(wordChunk);
            wordChunk = word.length > maxLen ? word.slice(0, maxLen) : word;
          }
        }
        current = wordChunk;
      }
    }
  }
  if (current) parts.push(current);
  return parts;
}

const HEADING_OR_BULLET_RE = /^(\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s+))(.*)$/;
const TABLE_SEPARATOR_RE = /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/;

/**
 * Splits a document into atomic translatable line segments while retaining
 * paragraph gaps, Markdown heading/bullet prefixes, and table separator rows.
 */
function parseStructuredLines(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  return lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || TABLE_SEPARATOR_RE.test(trimmed)) {
      return { translatable: false, prefix: '', body: line };
    }
    const match = line.match(HEADING_OR_BULLET_RE);
    if (match) {
      return {
        translatable: Boolean(match[2].trim()),
        prefix: match[1],
        body: match[2],
      };
    }
    return { translatable: true, prefix: '', body: line };
  });
}

async function withTimeout(promise, ms, onTimeout) {
  let timer = null;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          onTimeout?.();
          reject(new Error(`Operation timed out after ${ms}ms`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function tryCreateBrowserTranslator(sourceLang, targetLang, signal, onDownloadProgress) {
  if (typeof self === 'undefined' || sourceLang === 'auto' || sourceLang === targetLang) {
    return null;
  }

  // Modern Chrome 138+ / Edge 148+ Translator API (`self.Translator`)
  // Only use built-in AI Translator when the pack is already 'available' (with 2.5s guard);
  // never stall waiting for multi-hundred-MB on-device model downloads.
  if ('Translator' in self && typeof self.Translator?.availability === 'function') {
    try {
      const availability = await withTimeout(
        self.Translator.availability({
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
        }),
        1500
      );
      if (availability === 'available') {
        const instance = await withTimeout(
          self.Translator.create({
            sourceLanguage: sourceLang,
            targetLanguage: targetLang,
            signal,
            monitor(m) {
              m?.addEventListener?.('downloadprogress', (e) => {
                if (e && typeof e.loaded === 'number') {
                  onDownloadProgress?.(Math.round(e.loaded * 100));
                }
              });
            },
          }),
          2500
        );
        return {
          engineUsed: 'browser-ai',
          engineLabel: 'Built-in Browser AI Translator',
          translate: (chunk) => withTimeout(instance.translate(chunk), 4000),
          destroy: () => instance.destroy?.(),
        };
      }
    } catch {
      // Fall through cleanly to legacy or GTX fallback
    }
  }

  // Legacy experimental window.translation / self.translation API
  if (typeof self.translation?.canTranslate === 'function' && typeof self.translation?.createTranslator === 'function') {
    try {
      const status = await withTimeout(
        self.translation.canTranslate({
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
        }),
        1500
      );
      if (status === 'readily') {
        const instance = await withTimeout(
          self.translation.createTranslator({
            sourceLanguage: sourceLang,
            targetLanguage: targetLang,
          }),
          2500
        );
        return {
          engineUsed: 'browser-ai',
          engineLabel: 'Built-in Browser AI Translator',
          translate: (chunk) => withTimeout(instance.translate(chunk), 4000),
          destroy: () => instance.destroy?.(),
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  return null;
}

async function translateChunkViaGtx(chunk, sourceLang, targetLang, signal) {
  const sl = sourceLang || 'auto';
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx` +
    `&sl=${encodeURIComponent(sl)}` +
    `&tl=${encodeURIComponent(targetLang)}` +
    `&dt=t&q=${encodeURIComponent(chunk)}`;

  const timeoutController = new AbortController();
  const forwardAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });
  const timeoutId = setTimeout(() => timeoutController.abort(), 8000);

  let res;
  try {
    res = await fetch(url, { signal: timeoutController.signal });
  } catch (err) {
    if (signal?.aborted) {
      throw new DOMException('Translation cancelled.', 'AbortError');
    }
    throw new Error(
      err?.name === 'AbortError'
        ? 'Translation request timed out. Please try again.'
        : err?.message || 'Unable to reach translation endpoint.'
    );
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', forwardAbort);
  }

  if (!res.ok) {
    throw new Error(`Translation service returned HTTP ${res.status}.`);
  }
  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Unexpected response format from translation endpoint.');
  }
  return data[0].map((seg) => (Array.isArray(seg) ? seg[0] || '' : '')).join('');
}

/**
 * Translates document text while preserving paragraphs, headings, bullets, and tables.
 * Uses in-memory cache first, then Tier 1 (`self.Translator`), then Tier 2 (`gtx` keyless endpoint).
 */
export async function translateDocumentText({
  text,
  sourceLanguage = 'en',
  targetLanguage = 'te',
  onProgress,
  signal,
}) {
  const cleanSource = normalizeTranslatorLangCode(sourceLanguage);
  const cleanTarget = normalizeTranslatorLangCode(targetLanguage);

  if (!text || !text.trim()) {
    return {
      translatedText: '',
      sourceLang: cleanSource,
      targetLang: cleanTarget,
      engineUsed: 'none',
      engineLabel: 'No text',
      fromCache: false,
    };
  }

  if (cleanSource !== 'auto' && cleanSource === cleanTarget) {
    return {
      translatedText: text,
      sourceLang: cleanSource,
      targetLang: cleanTarget,
      engineUsed: 'passthrough',
      engineLabel: 'Same language',
      fromCache: true,
    };
  }

  const cacheKey = `${cleanSource}->${cleanTarget}:${hashText(text)}`;
  const cached = translationCache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const structuredLines = parseStructuredLines(text);
  const translatableIndices = [];
  for (let i = 0; i < structuredLines.length; i++) {
    if (structuredLines[i].translatable) {
      translatableIndices.push(i);
    }
  }

  if (translatableIndices.length === 0) {
    return {
      translatedText: text,
      sourceLang: cleanSource,
      targetLang: cleanTarget,
      engineUsed: 'passthrough',
      engineLabel: 'No translatable text',
      fromCache: false,
    };
  }

  let browserTranslator = await tryCreateBrowserTranslator(
    cleanSource,
    cleanTarget,
    signal
  );

  let engineUsed = browserTranslator ? browserTranslator.engineUsed : 'gtx-fallback';
  let engineLabel = browserTranslator
    ? browserTranslator.engineLabel
    : 'Keyless Web Translator';

  const totalUnits = translatableIndices.length;
  const outputLines = structuredLines.map((l) => `${l.prefix}${l.body}`);

  try {
    for (let idxPos = 0; idxPos < totalUnits; idxPos++) {
      if (signal?.aborted) {
        throw new DOMException('Translation cancelled.', 'AbortError');
      }

      const lineIdx = translatableIndices[idxPos];
      const item = structuredLines[lineIdx];
      onProgress?.({
        current: idxPos + 1,
        total: totalUnits,
        engineLabel,
      });

      const subChunks = splitLongText(item.body, MAX_CHUNK_CHARS);
      const translatedParts = [];

      for (let cIdx = 0; cIdx < subChunks.length; cIdx++) {
        const sub = subChunks[cIdx];
        let translatedPart = '';

        if (browserTranslator) {
          try {
            translatedPart = await browserTranslator.translate(sub);
          } catch (err) {
            if (err?.name === 'AbortError') throw err;
            // Fallback seamlessly to Tier 2 if Browser AI fails mid-run
            browserTranslator.destroy?.();
            browserTranslator = null;
            engineUsed = 'gtx-fallback';
            engineLabel = 'Keyless Web Translator';
            translatedPart = await translateChunkViaGtx(sub, cleanSource, cleanTarget, signal);
          }
        } else {
          translatedPart = await translateChunkViaGtx(sub, cleanSource, cleanTarget, signal);
          if (idxPos < totalUnits - 1 || cIdx < subChunks.length - 1) {
            await sleep(THROTTLE_DELAY_MS, signal);
          }
        }

        translatedParts.push(translatedPart.trim());
      }

      outputLines[lineIdx] = `${item.prefix}${translatedParts.join(' ')}`;
    }
  } finally {
    browserTranslator?.destroy?.();
  }

  const translatedText = outputLines.join('\n');
  const result = {
    translatedText,
    sourceLang: cleanSource,
    targetLang: cleanTarget,
    engineUsed,
    engineLabel,
    fromCache: false,
  };

  translationCache.set(cacheKey, result);
  return result;
}

/**
 * Convenience helper translating text (e.g., summaries or snippets) into targetLang
 * while preserving line breaks and bullet formatting.
 */
export async function translateText(
  rawText,
  sourceLang = 'auto',
  targetLang = 'en',
  options = {}
) {
  return translateDocumentText({
    text: rawText,
    sourceLanguage: sourceLang,
    targetLanguage: targetLang,
    onProgress: options.onProgress,
    signal: options.signal,
  });
}

export function clearTranslationCache() {
  translationCache.clear();
}
