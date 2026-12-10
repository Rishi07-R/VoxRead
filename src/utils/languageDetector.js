/**
 * Zero-dependency client-side Unicode script & Latin language detector for VoxRead.
 * Analyzes up to the first ~1,500 non-whitespace characters to detect dominant
 * writing scripts and Latin-script languages quickly and offline.
 */

const SCRIPT_RULES = [
  { locale: 'kn-IN', label: 'Kannada', regex: /[\u0C80-\u0CFF]/g },
  { locale: 'hi-IN', label: 'Hindi', regex: /[\u0900-\u097F]/g },
  { locale: 'ta-IN', label: 'Tamil', regex: /[\u0B80-\u0BFF]/g },
  { locale: 'te-IN', label: 'Telugu', regex: /[\u0C00-\u0C7F]/g },
  { locale: 'ml-IN', label: 'Malayalam', regex: /[\u0D00-\u0D7F]/g },
  { locale: 'bn-IN', label: 'Bengali', regex: /[\u0980-\u09FF]/g },
  { locale: 'gu-IN', label: 'Gujarati', regex: /[\u0A80-\u0AFF]/g },
  { locale: 'pa-IN', label: 'Punjabi', regex: /[\u0A00-\u0A7F]/g },
  { locale: 'ar-JO', label: 'Arabic', regex: /[\u0600-\u06FF]/g },
  { locale: 'zh-CN', label: 'Chinese', regex: /[\u4E00-\u9FFF]/g },
  { locale: 'ru-RU', label: 'Russian', regex: /[\u0400-\u04FF]/g },
];

const LATIN_PROFILES = [
  {
    locale: 'es-ES',
    label: 'Spanish',
    stopwords: ['el', 'la', 'los', 'las', 'de', 'del', 'que', 'en', 'una', 'por', 'para', 'con', 'como', 'pero', 'más', 'también', 'está', 'son', 'esto', 'muy'],
    diacritics: /[áéíóúñü¿¡]/g,
  },
  {
    locale: 'fr-FR',
    label: 'French',
    stopwords: ['le', 'la', 'les', 'des', 'du', 'de', 'est', 'avec', 'pour', 'dans', 'sur', 'que', 'qui', 'une', 'pas', 'vous', 'nous', 'cette', 'mais', 'être'],
    diacritics: /[àâçéèêëîïôûùüÿœæ]/g,
  },
  {
    locale: 'de-DE',
    label: 'German',
    stopwords: ['der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'mit', 'für', 'auf', 'nicht', 'zu', 'von', 'im', 'den', 'des', 'auch', 'als', 'werden', 'sind'],
    diacritics: /[äöüß]/g,
  },
  {
    locale: 'pt-BR',
    label: 'Portuguese',
    stopwords: ['não', 'para', 'com', 'uma', 'que', 'dos', 'das', 'por', 'como', 'mais', 'também', 'está', 'são', 'você', 'isso', 'pela', 'pelo', 'entre'],
    diacritics: /[ãõçáéíóúâêô]/g,
  },
  {
    locale: 'it-IT',
    label: 'Italian',
    stopwords: ['il', 'lo', 'la', 'gli', 'che', 'per', 'con', 'una', 'sono', 'nel', 'della', 'anche', 'più', 'questo', 'questa', 'come', 'dalla'],
    diacritics: /[àèéìòù]/g,
  },
];

const INDIAN_ENGLISH_MARKERS = [
  /₹/,
  /\blakhs?\b/i,
  /\bcrores?\b/i,
  /\bw\.e\.f\./i,
  /\bhod\b/i,
  /\binr\b/i,
  /\brs\.?\s*\d/i,
  /\baadhaar\b/i,
  /\bcbsc\b|\bcbse\b|\bicse\b/i,
];

function extractNonWhitespaceSample(text, limit = 1500) {
  if (!text) return '';
  let sample = '';
  let nonWsCount = 0;
  for (let i = 0; i < text.length && nonWsCount < limit; i++) {
    const ch = text[i];
    sample += ch;
    if (!/\s/.test(ch)) {
      nonWsCount++;
    }
  }
  return sample;
}

function getFirstSignificantScript(text, counts) {
  // Scan early portion of text to determine which active script block appears first
  const earlySlice = extractNonWhitespaceSample(text, 400);
  let best = null;
  let earliestIdx = Infinity;

  for (const item of counts) {
    const rule = SCRIPT_RULES.find((r) => r.locale === item.locale);
    if (!rule) continue;
    const singleRegex = new RegExp(rule.regex.source);
    const match = earlySlice.match(singleRegex);
    if (match && match.index !== undefined && match.index < earliestIdx) {
      earliestIdx = match.index;
      best = item;
    }
  }

  return best || counts[0];
}

function detectLatinLanguage(sample) {
  const tokens = sample.toLowerCase().match(/[a-z\u00C0-\u024F']+/g) || [];
  if (tokens.length === 0) {
    return { locale: 'en-US', label: 'English (US)', confidence: 0.55 };
  }

  const tokenCounts = new Map();
  for (const tok of tokens) {
    tokenCounts.set(tok, (tokenCounts.get(tok) || 0) + 1);
  }

  // English anchor stopword check so neutral/technical English never misclassifies on shared words like "de"
  const englishStopwords = ['the', 'and', 'is', 'in', 'to', 'of', 'for', 'with', 'that', 'this', 'are', 'from', 'by', 'as', 'an', 'be', 'or', 'on'];
  let enScore = 0;
  for (const sw of englishStopwords) {
    enScore += (tokenCounts.get(sw) || 0) * 1.6;
  }

  let bestLang = null;
  let bestScore = enScore;

  for (const profile of LATIN_PROFILES) {
    let score = 0;
    for (const sw of profile.stopwords) {
      score += (tokenCounts.get(sw) || 0) * 1.6;
    }
    const diacriticMatches = sample.match(profile.diacritics) || [];
    score += diacriticMatches.length * 1.4;

    if (score > bestScore) {
      bestScore = score;
      bestLang = profile;
    }
  }

  if (bestLang && bestScore > enScore + 2 && bestScore >= 3) {
    const confidence = Math.min(0.95, 0.65 + (bestScore - enScore) / Math.max(10, tokens.length));
    return {
      locale: bestLang.locale,
      label: bestLang.label,
      confidence: Number(confidence.toFixed(2)),
    };
  }

  // Check Indian English cues
  let indianHits = 0;
  for (const pat of INDIAN_ENGLISH_MARKERS) {
    if (pat.test(sample)) indianHits++;
  }
  if (indianHits >= 2 || /₹|\blakhs?\b|\bcrores?\b/i.test(sample)) {
    return {
      locale: 'en-IN',
      label: 'English (India)',
      confidence: 0.82,
    };
  }

  const enConfidence = Math.min(0.96, Math.max(0.78, 0.78 + enScore / Math.max(12, tokens.length * 1.5)));
  return {
    locale: 'en-US',
    label: 'English (US)',
    confidence: Number(enConfidence.toFixed(2)),
  };
}

/**
 * Detects the dominant language/script of a document or paragraph.
 * Returns { locale, label, confidence, isMixedScript, detectedScripts }.
 */
export function detectTextLanguage(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) {
    return {
      locale: 'en-US',
      label: 'English (US)',
      confidence: 0.5,
      isMixedScript: false,
      detectedScripts: [],
    };
  }

  const sample = extractNonWhitespaceSample(trimmed, 1500);
  const nonWsLen = sample.replace(/\s+/g, '').length || 1;

  const scriptHits = [];
  let totalNonLatinChars = 0;

  for (const rule of SCRIPT_RULES) {
    const matches = sample.match(rule.regex);
    const count = matches ? matches.length : 0;
    if (count > 0) {
      totalNonLatinChars += count;
      scriptHits.push({
        locale: rule.locale,
        label: rule.label,
        count,
        ratio: count / nonWsLen,
      });
    }
  }

  scriptHits.sort((a, b) => b.count - a.count);

  const latinMatches = sample.match(/[A-Za-z\u00C0-\u024F]/g);
  const latinCount = latinMatches ? latinMatches.length : 0;

  // Check if multiple distinct non-Latin scripts OR Latin + non-Latin scripts are meaningfully present
  const significantNonLatin = scriptHits.filter((s) => s.count >= 4 && s.ratio >= 0.05);
  const hasMeaningfulLatin = latinCount >= 12 && latinCount / nonWsLen >= 0.15;
  const isMixedScript =
    significantNonLatin.length >= 2 ||
    (significantNonLatin.length >= 1 && hasMeaningfulLatin);

  const latinResult = hasMeaningfulLatin || latinCount >= 4 ? detectLatinLanguage(sample) : null;

  // Find which script/language block appears first in mixed-script documents (e.g. English Para 1 + Telugu Para 2)
  if (isMixedScript) {
    let firstNonLatinIdx = Infinity;
    let firstNonLatin = significantNonLatin[0] || scriptHits[0];
    const earlySlice = extractNonWhitespaceSample(trimmed, 500);
    for (const item of significantNonLatin.length ? significantNonLatin : scriptHits) {
      const rule = SCRIPT_RULES.find((r) => r.locale === item.locale);
      if (!rule) continue;
      const m = earlySlice.match(new RegExp(rule.regex.source));
      if (m && m.index !== undefined && m.index < firstNonLatinIdx) {
        firstNonLatinIdx = m.index;
        firstNonLatin = item;
      }
    }

    const latinWordMatch = earlySlice.match(/[A-Za-z\u00C0-\u024F]{2,}/);
    const firstLatinIdx = hasMeaningfulLatin && latinWordMatch ? latinWordMatch.index : Infinity;

    const detectedScripts = [];
    if (firstLatinIdx < firstNonLatinIdx && latinResult) {
      detectedScripts.push(latinResult.locale);
      for (const s of scriptHits) {
        if (!detectedScripts.includes(s.locale)) detectedScripts.push(s.locale);
      }
      return {
        ...latinResult,
        isMixedScript: true,
        detectedScripts,
      };
    }

    if (firstNonLatin) {
      for (const s of scriptHits) {
        if (!detectedScripts.includes(s.locale)) detectedScripts.push(s.locale);
      }
      if (latinResult && !detectedScripts.includes(latinResult.locale)) {
        detectedScripts.push(latinResult.locale);
      }
      const confidence = Math.min(0.99, Math.max(0.78, 0.72 + firstNonLatin.ratio * 0.28));
      return {
        locale: firstNonLatin.locale,
        label: firstNonLatin.label,
        confidence: Number(confidence.toFixed(2)),
        isMixedScript: true,
        detectedScripts,
      };
    }
  }

  if (scriptHits.length > 0 && (totalNonLatinChars >= 4 || totalNonLatinChars >= latinCount * 0.35)) {
    const chosen = getFirstSignificantScript(
      trimmed,
      significantNonLatin.length ? significantNonLatin : scriptHits
    );
    const confidence = Math.min(0.99, Math.max(0.78, 0.72 + chosen.ratio * 0.28));
    return {
      locale: chosen.locale,
      label: chosen.label,
      confidence: Number(confidence.toFixed(2)),
      isMixedScript: false,
      detectedScripts: scriptHits.map((s) => s.locale),
    };
  }

  const resolvedLatin = latinResult || detectLatinLanguage(sample);
  return {
    ...resolvedLatin,
    isMixedScript: false,
    detectedScripts: [resolvedLatin.locale],
  };
}

/**
 * Scans across paragraphs/lines (up to 25 blocks) to discover every distinct
 * language/script present in a multilingual document, in order of appearance.
 */
export function detectAllDocumentLanguages(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return [];

  const blocks = trimmed
    .split(/\n+/)
    .map((b) => b.trim())
    .filter((b) => /[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u0900-\u0D7F\u4E00-\u9FFF]/.test(b))
    .slice(0, 25);

  const seenBase = new Set();
  const langs = [];

  for (const block of blocks) {
    const res = detectTextLanguage(block);
    const base = (res.locale || 'en-US').toLowerCase().split('-')[0];
    if (!seenBase.has(base)) {
      seenBase.add(base);
      langs.push({ locale: res.locale, label: res.label });
    }
  }

  return langs;
}
