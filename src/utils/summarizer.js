/**
 * Two-Tier Client-Side Document & PDF Summarizer for VoxRead.
 *
 * Tier 1: Built-in Browser AI (`self.Summarizer` in Chrome 138+ / Edge).
 * Tier 2: Universal Multilingual Extractive TF-IDF + TextRank Summarizer
 *         (works across English, Telugu, Tamil, Hindi, Kannada, Spanish, etc. with 0 KB download).
 */

export const SUMMARY_MODES = [
  {
    id: 'tldr',
    label: 'Quick TL;DR',
    description: '2–3 sentence high-level takeaway',
    targetCount: 3,
  },
  {
    id: 'key-points',
    label: 'Key Bullet Points',
    description: '4–6 core concepts & takeaways',
    targetCount: 5,
  },
  {
    id: 'detailed',
    label: 'Detailed Brief',
    description: 'Exam revision notes, definitions & numbers',
    targetCount: 7,
  },
];

const MULTILINGUAL_STOPWORDS = new Set([
  // English
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'while', 'where',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'of', 'in', 'to', 'for', 'with', 'on', 'at', 'from', 'by', 'about', 'as', 'into', 'like',
  'through', 'after', 'over', 'between', 'out', 'against', 'during', 'without', 'before',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'their', 'them', 'we', 'our', 'you', 'your',
  'not', 'no', 'nor', 'so', 'such', 'only', 'own', 'same', 'than', 'too', 'very',
  // Spanish / French / German common function words
  'el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'que', 'en', 'y', 'por', 'para', 'con', 'se',
  'su', 'es', 'son', 'como', 'más', 'pero', 'le', 'les', 'des', 'est', 'et', 'dans', 'une', 'pour',
  'der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'zu', 'mit', 'von', 'für',
  // Hindi / Devanagari high-frequency particles
  'है', 'हैं', 'था', 'थे', 'की', 'का', 'के', 'को', 'में', 'से', 'पर', 'और', 'या', 'यह', 'वह', 'एक', 'कि', 'जो', 'नहीं',
  // Telugu high-frequency particles
  'మరియు', 'ఈ', 'ఆ', 'ఒక', 'లో', 'కు', 'నుండి', 'ద్వారా', 'కోసం', 'అని', 'ఉంది', 'ఉన్నాయి', 'కాదు',
  // Tamil high-frequency particles
  'மற்றும்', 'இந்த', 'அந்த', 'ஒரு', 'என்று', 'உள்ளது', 'இல்லை', 'ஆகும்', 'இது', 'அது',
  // Kannada high-frequency particles
  'ಮತ್ತು', 'ಈ', 'ಆ', 'ಒಂದು', 'ಎಂದು', 'ಇದೆ', 'ಇವೆ', 'ಅಲ್ಲ', 'ಆಗಿದೆ',
]);

function segmentSentencesMultilingual(text, locale = 'en') {
  const normalized = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\|(?:\s*:?-{2,}:?\s*\|)+/g, ' ')
    .trim();

  if (!normalized) return [];

  const blocks = normalized
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(?:#{1,6}|[-*+]|\d+[.)]|>)\s+/, '').trim())
    .filter((line) => line.length >= 12 && !/^https?:\/\/\S+$/i.test(line));

  const langBase = (locale || 'en').split('-')[0];
  const segmenter =
    typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter(langBase, { granularity: 'sentence' })
      : null;

  const sentences = [];
  for (const rawBlock of blocks) {
    const isHeading =
      rawBlock.length <= 90 && !/[.!?।\n]$/.test(rawBlock) && rawBlock.split(/\s+/).length <= 12;

    if (segmenter) {
      for (const seg of segmenter.segment(rawBlock)) {
        const s = seg.segment.trim();
        if (s.length >= 16) {
          sentences.push({ text: s, isNearHeading: isHeading });
        }
      }
    } else {
      const parts = rawBlock.split(/(?<=[.!?।])\s+/);
      for (const p of parts) {
        const s = p.trim();
        if (s.length >= 16) {
          sentences.push({ text: s, isNearHeading: isHeading });
        }
      }
    }
  }

  return sentences;
}

function extractFeatureTerms(sentenceText) {
  const lower = String(sentenceText || '').toLowerCase();
  const terms = [];

  const words = lower.match(/[\p{L}\p{N}]{2,}/gu) || [];
  for (const w of words) {
    if (!MULTILINGUAL_STOPWORDS.has(w)) {
      terms.push(`w:${w}`);
    }
    // Add character 3-grams for morphologically rich / agglutinative scripts (Telugu, Tamil, Kannada, German, etc.)
    if (w.length >= 5) {
      for (let i = 0; i <= w.length - 3; i++) {
        terms.push(`g:${w.slice(i, i + 3)}`);
      }
    }
  }

  return terms;
}

function cosineSimilaritySparse(vecA, normA, vecB, normB) {
  if (!normA || !normB) return 0;
  let dot = 0;
  const [smaller, larger] = vecA.size <= vecB.size ? [vecA, vecB] : [vecB, vecA];
  for (const [k, v] of smaller.entries()) {
    const other = larger.get(k);
    if (other) dot += v * other;
  }
  return dot / (normA * normB);
}

function computeSentenceBoost(text, idx, total) {
  let boost = 1.0;

  if (idx === 0) boost += 0.35;
  else if (idx <= 2) boost += 0.15;
  else if (idx === total - 1 && total > 4) boost += 0.08;

  // Definition / academic phrasing boost (English + Indic/Latin equivalents)
  if (
    /\b(is defined as|refers to|known as|means|consists of|formula|equation|theorem|note|important|must|deadline|exam|principle|architecture)\b/i.test(
      text
    ) ||
    /(అనగా|అంటే|ముఖ్యమైన|నిర్వచనం|என்பது|முக்கியம்|अर्थात|परिभाषा|महत्वपूर्ण|ಅಂದರೆ|ಪ್ರಮುಖ)/.test(
      text
    ) ||
    /[:—=]/.test(text)
  ) {
    boost += 0.25;
  }

  // Dates, numbers, percentages, currency, acronyms
  if (/\b(19|20)\d{2}\b|\d+%|\d+\.\d+|[₹$€£]|\b[A-Z]{2,6}\b/.test(text)) {
    boost += 0.2;
  }

  // Penalize overly short fragments or noisy super-long walls
  const len = text.length;
  if (len < 30) boost *= 0.72;
  else if (len > 380) boost *= 0.85;

  return boost;
}

function summarizeExtractiveMultilingual(text, mode = 'key-points', locale = 'en') {
  const modeMeta = SUMMARY_MODES.find((m) => m.id === mode) || SUMMARY_MODES[1];
  const sentences = segmentSentencesMultilingual(text, locale);

  if (sentences.length === 0) {
    const clean = String(text || '').trim();
    return {
      summaryText: clean,
      bullets: clean ? [clean] : [],
      mode,
      engineUsed: 'extractive-textrank',
      engineLabel: 'Multilingual TF-IDF + TextRank (0 KB Offline)',
      sentenceCount: clean ? 1 : 0,
      wordCount: clean ? clean.split(/\s+/).filter(Boolean).length : 0,
    };
  }

  const targetCount = Math.min(modeMeta.targetCount, sentences.length);
  if (sentences.length <= targetCount) {
    const bullets = sentences.map((s) => s.text);
    const summaryText =
      mode === 'tldr' ? bullets.join(' ') : bullets.map((b) => `- ${b}`).join('\n');
    return {
      summaryText,
      bullets,
      mode,
      engineUsed: 'extractive-textrank',
      engineLabel: 'Multilingual TF-IDF + TextRank (0 KB Offline)',
      sentenceCount: bullets.length,
      wordCount: summaryText.split(/\s+/).filter(Boolean).length,
    };
  }

  // Build TF-IDF vectors
  const df = new Map();
  const tokenized = sentences.map((s) => {
    const terms = extractFeatureTerms(s.text);
    const seen = new Set();
    const tf = new Map();
    for (const t of terms) {
      tf.set(t, (tf.get(t) || 0) + 1);
      if (!seen.has(t)) {
        seen.add(t);
        df.set(t, (df.get(t) || 0) + 1);
      }
    }
    return tf;
  });

  const N = sentences.length;
  const vectors = tokenized.map((tf) => {
    const vec = new Map();
    let sumSq = 0;
    for (const [term, count] of tf.entries()) {
      const idf = Math.log(1 + N / (1 + (df.get(term) || 1)));
      const weight = (1 + Math.log(count)) * idf;
      vec.set(term, weight);
      sumSq += weight * weight;
    }
    return { vec, norm: Math.sqrt(sumSq) };
  });

  // Compute similarity matrix & TextRank scores (10 iterations)
  const simMatrix = Array.from({ length: N }, () => new Float64Array(N));
  const rowSums = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const sim = cosineSimilaritySparse(
        vectors[i].vec,
        vectors[i].norm,
        vectors[j].vec,
        vectors[j].norm
      );
      simMatrix[i][j] = sim;
      simMatrix[j][i] = sim;
      rowSums[i] += sim;
      rowSums[j] += sim;
    }
  }

  let ranks = new Float64Array(N).fill(1 / N);
  const damping = 0.85;
  for (let iter = 0; iter < 12; iter++) {
    const nextRanks = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let acc = 0;
      for (let j = 0; j < N; j++) {
        if (i !== j && rowSums[j] > 0) {
          acc += (simMatrix[j][i] / rowSums[j]) * ranks[j];
        }
      }
      nextRanks[i] = (1 - damping) / N + damping * acc;
    }
    ranks = nextRanks;
  }

  // Combine TextRank + TF-IDF density + structural boosts
  const scored = sentences.map((s, idx) => {
    const tfidfAvg =
      vectors[idx].vec.size > 0 ? vectors[idx].norm / Math.sqrt(vectors[idx].vec.size) : 0;
    const boost = computeSentenceBoost(s.text, idx, N);
    const totalScore = (ranks[idx] * 10 + tfidfAvg * 0.45) * boost;
    return { idx, text: s.text, score: totalScore };
  });

  // Greedy MMR selection to avoid redundant sentences
  const sortedCandidates = [...scored].sort((a, b) => b.score - a.score);
  const picked = [];
  for (const cand of sortedCandidates) {
    if (picked.length >= targetCount) break;
    const isTooSimilar = picked.some((p) => simMatrix[cand.idx][p.idx] > 0.72);
    if (!isTooSimilar) {
      picked.push(cand);
    }
  }

  // Fill remaining slots if strict MMR skipped too many
  if (picked.length < targetCount) {
    for (const cand of sortedCandidates) {
      if (picked.length >= targetCount) break;
      if (!picked.some((p) => p.idx === cand.idx)) {
        picked.push(cand);
      }
    }
  }

  // Restore original document reading order
  picked.sort((a, b) => a.idx - b.idx);
  const bullets = picked.map((p) => p.text);
  const summaryText =
    mode === 'tldr' ? bullets.join(' ') : bullets.map((b) => `- ${b}`).join('\n');

  return {
    summaryText,
    bullets,
    mode,
    engineUsed: 'extractive-textrank',
    engineLabel: 'Multilingual TF-IDF + TextRank (0 KB Offline)',
    sentenceCount: bullets.length,
    wordCount: summaryText.split(/\s+/).filter(Boolean).length,
  };
}

function parseMarkdownBullets(raw = '', mode = 'key-points') {
  const lines = String(raw || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);

  if (mode === 'tldr') {
    const joined = lines.join(' ').trim();
    return { summaryText: joined, bullets: joined ? [joined] : [] };
  }

  const bullets = lines.length > 0 ? lines : [String(raw || '').trim()].filter(Boolean);
  return {
    summaryText: bullets.map((b) => `- ${b}`).join('\n'),
    bullets,
  };
}

/**
 * Summarizes the active document using Tier 1 (`self.Summarizer`) when available,
 * falling back cleanly to Tier 2 multilingual TF-IDF + TextRank.
 */
export async function summarizeDocumentText({
  text,
  mode = 'key-points',
  locale = 'en',
  signal,
  onDownloadProgress,
}) {
  const clean = String(text || '').trim();
  if (!clean) {
    throw new Error('Add or load some text before generating a summary.');
  }

  // Tier 1: Built-in Browser AI Summarizer API (`self.Summarizer`)
  if (
    typeof self !== 'undefined' &&
    'Summarizer' in self &&
    typeof self.Summarizer?.availability === 'function'
  ) {
    const type = mode === 'tldr' ? 'tl;dr' : 'key-points';
    const length = mode === 'tldr' ? 'short' : mode === 'detailed' ? 'long' : 'medium';
    const format = mode === 'tldr' ? 'plain-text' : 'markdown';

    try {
      const avail = await Promise.race([
        self.Summarizer.availability({ type, length, format }),
        new Promise((resolve) => setTimeout(() => resolve('timeout'), 600)),
      ]);
      if (avail === 'available') {
        const instance = await self.Summarizer.create({
          type,
          length,
          format,
          signal,
          sharedContext:
            mode === 'detailed'
              ? 'Create structured exam revision notes highlighting definitions, key concepts, dates, and formulas.'
              : 'Summarize clearly for assistive reading.',
          monitor(m) {
            m?.addEventListener?.('downloadprogress', (e) => {
              if (e && typeof e.loaded === 'number') {
                onDownloadProgress?.(Math.round(e.loaded * 100));
              }
            });
          },
        });

        try {
          const inputSlice = clean.length > 24000 ? clean.slice(0, 24000) : clean;
          const rawOut = await instance.summarize(inputSlice, { signal });
          const parsed = parseMarkdownBullets(rawOut, mode);
          if (parsed.summaryText) {
            return {
              ...parsed,
              mode,
              engineUsed: 'browser-ai',
              engineLabel: 'Tier 1 · Built-in Browser AI Summarizer',
              sentenceCount: parsed.bullets.length,
              wordCount: parsed.summaryText.split(/\s+/).filter(Boolean).length,
            };
          }
        } finally {
          instance?.destroy?.();
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) throw err;
      // Fall through silently to universal extractive summarizer
    }
  }

  // Tier 2: Universal Multilingual Extractive TF-IDF + TextRank
  return summarizeExtractiveMultilingual(clean, mode, locale);
}
