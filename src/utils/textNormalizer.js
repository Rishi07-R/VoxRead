/**
 * Speech Normalization Engine for VoxRead.
 *
 * Normalizes text ONLY for speech synthesis while producing an exact character-span
 * alignment map back to the original display words in each sentence so that
 * expanding abbreviations, URLs, tables, or acronyms never causes highlight drift.
 */

export const DEFAULT_NORMALIZATION_SETTINGS = {
  enabled: true,
  normalizeUrls: true,
  stripMarkdown: true,
  expandAbbreviations: true,
  expandAcronyms: true,
  normalizeStemNotation: true,
  convertTables: true,
  useCustomDictionary: true,
};

export const DEFAULT_ACRONYMS = {
  API: 'A P I',
  DBMS: 'Database Management System',
  SQL: 'S Q L',
  HTTP: 'H T T P',
  HTTPS: 'H T T P S',
  SDK: 'S D K',
  CPU: 'C P U',
  RAM: 'RAM',
  URL: 'U R L',
  JSON: 'JSON',
  REST: 'REST',
  OLTP: 'O L T P',
  ACID: 'ACID',
  LRU: 'L R U',
  TTL: 'T T L',
  UI: 'U I',
  UX: 'U X',
  PDF: 'P D F',
  TTS: 'Text to Speech',
  IST: 'I S T',
  COE: 'Controller of Examinations',
  CGPA: 'C G P A',
  SGPA: 'S G P A',
  HOD: 'Head of Department',
};

const ABBREVIATION_MAP = [
  { pattern: /^e\.g\.,?$/i, replacement: 'for example' },
  { pattern: /^i\.e\.,?$/i, replacement: 'that is' },
  { pattern: /^w\.r\.t\.?$/i, replacement: 'with respect to' },
  { pattern: /^w\.e\.f\.?$/i, replacement: 'with effect from' },
  { pattern: /^dept\.?$/i, replacement: 'Department' },
  { pattern: /^approx\.?$/i, replacement: 'approximately' },
  { pattern: /^vs\.?$/i, replacement: 'versus' },
  { pattern: /^etc\.?$/i, replacement: 'et cetera' },
  { pattern: /^dr\.?$/i, replacement: 'Doctor' },
  { pattern: /^prof\.?$/i, replacement: 'Professor' },
];

/**
 * Normalizes a single display token (which may contain leading/trailing punctuation,
 * markdown wrappers, URLs, abbreviations, acronyms, or custom dictionary entries).
 */
function normalizeSingleToken(rawToken, settings, customDictMap, acronymMap) {
  if (!settings.enabled) {
    return rawToken;
  }

  let text = rawToken;

  // 1. Strip standalone markdown symbols (headings like ###, bullets like -, *, •)
  if (settings.stripMarkdown) {
    if (/^#{1,6}$/.test(text)) {
      return '';
    }
    if (/^[-*•]$/.test(text)) {
      return '';
    }
    if (/^[-*_]{3,}$/.test(text)) {
      return '';
    }
    // Strip markdown wrappers around token: **bold**, __under__, `code`, ~~strike~~
    // Preserve internal single underscores inside identifiers like BASE_URL
    text = text
      .replace(/[*`~]{1,3}/g, '')
      .replace(/_{2,3}/g, '')
      .replace(/^_+|_+$/g, '')
      .replace(/^\[([^\]]+)\]\(([^)]+)\)$/, '$1');
  }

  if (!text) return '';

  // Separate leading and trailing punctuation so we preserve sentence rhythm
  // while keeping URLs and abbreviations intact before stripping trailing punctuation.
  const leadingMatch = text.match(/^([("'“‘\[{<]+)(.*)$/);
  let leading = '';
  let core = text;
  if (leadingMatch && leadingMatch[2]) {
    leading = leadingMatch[1];
    core = leadingMatch[2];
  }

  // 2. URL normalization: convert raw URLs into "Link to domain.com"
  const urlCandidateMatch = core.match(/^((?:https?:\/\/|www\.)\S+)$/i);
  if (settings.normalizeUrls && urlCandidateMatch) {
    let rawUrl = urlCandidateMatch[1];
    let trailingPunct = '';
    while (rawUrl.length > 0 && /[),.;!?\]}>"”’]/.test(rawUrl[rawUrl.length - 1])) {
      trailingPunct = rawUrl[rawUrl.length - 1] + trailingPunct;
      rawUrl = rawUrl.slice(0, -1);
    }
    try {
      const normalizedUrl = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
      const parsed = new URL(normalizedUrl);
      const hostname = parsed.hostname.replace(/^www\./i, '');
      return `${leading}Link to ${hostname}${trailingPunct}`.trim();
    } catch {
      const cleaned = rawUrl.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0];
      return `${leading}Link to ${cleaned}${trailingPunct}`.trim();
    }
  }

  // 3. Check custom pronunciation dictionary (exact core match, case-insensitive)
  const coreTrailingMatch = core.match(/^(.*?)([),:;!?.'"”’\]}>]*)$/);
  const coreWordOnly = coreTrailingMatch ? coreTrailingMatch[1] : core;
  const trailing = coreTrailingMatch ? coreTrailingMatch[2] : '';

  if (settings.useCustomDictionary && customDictMap.size > 0) {
    const fullLower = core.toLowerCase();
    const wordLower = coreWordOnly.toLowerCase();
    if (customDictMap.has(fullLower)) {
      return `${leading}${customDictMap.get(fullLower)}`.trim();
    }
    if (wordLower && customDictMap.has(wordLower)) {
      return `${leading}${customDictMap.get(wordLower)}${trailing}`.trim();
    }
  }

  // 4. Expand common abbreviations (e.g., i.e., w.r.t., w.e.f., Dept., Approx., vs.)
  if (settings.expandAbbreviations) {
    // Handle trailing comma/paren after abbreviation like "(e.g.,"
    const abbrMatch = core.match(/^([A-Za-z.]+?)([),;:!?]*)$/);
    if (abbrMatch) {
      const candidate = abbrMatch[1];
      const extraPunct = abbrMatch[2] || '';
      for (const rule of ABBREVIATION_MAP) {
        if (rule.pattern.test(candidate)) {
          return `${leading}${rule.replacement}${extraPunct}`.trim();
        }
      }
    }
  }

  // 5. Expand configurable technical acronyms (exact uppercase or configured key)
  if (settings.expandAcronyms && coreWordOnly && acronymMap[coreWordOnly]) {
    return `${leading}${acronymMap[coreWordOnly]}${trailing}`.trim();
  }

  // Also check pluralized acronyms like "APIs"
  if (
    settings.expandAcronyms &&
    coreWordOnly.endsWith('s') &&
    coreWordOnly.length > 2 &&
    acronymMap[coreWordOnly.slice(0, -1)]
  ) {
    return `${leading}${acronymMap[coreWordOnly.slice(0, -1)]}s${trailing}`.trim();
  }

  // 6. Normalize STEM notation (Big-O complexity, exponents, comparison operators)
  if (settings.normalizeStemNotation !== false) {
    const speakExponent = (expr) =>
      expr
        .replace(/([A-Za-z0-9]+)\^2\b/g, '$1 squared')
        .replace(/([A-Za-z0-9]+)\^3\b/g, '$1 cubed')
        .replace(/([A-Za-z0-9]+)\^([A-Za-z0-9]+)/g, '$1 to the power of $2')
        .replace(/sqrt\(([^)]+)\)/gi, 'square root of $1');

    if (coreWordOnly === '<=' || core === '≤') return `${leading}less than or equal to${trailing}`.trim();
    if (coreWordOnly === '>=' || core === '≥') return `${leading}greater than or equal to${trailing}`.trim();
    if (coreWordOnly === '!=' || core === '≠') return `${leading}not equal to${trailing}`.trim();
    if (coreWordOnly === '->' || core === '→') return `${leading}maps to${trailing}`.trim();
    if (coreWordOnly === '=>' || core === '⇒') return `${leading}implies${trailing}`.trim();

    const bigOMatch = core.match(/^O\(([^)]+)\)([),:;!?.'"”’]*)$/i);
    if (bigOMatch) {
      const inner = speakExponent(bigOMatch[1]);
      return `${leading}big O of ${inner}${bigOMatch[2]}`.trim();
    }

    if (/^(?:[A-Za-z0-9]+\^[A-Za-z0-9]+|sqrt\([^)]+\))$/i.test(coreWordOnly)) {
      return `${leading}${speakExponent(coreWordOnly)}${trailing}`.trim();
    }
  }

  return `${leading}${core}`.trim();
}

function buildCustomDictMap(customDictionary = []) {
  const map = new Map();
  for (const entry of customDictionary) {
    if (entry?.term?.trim() && entry?.pronunciation?.trim()) {
      map.set(entry.term.trim().toLowerCase(), entry.pronunciation.trim());
    }
  }
  return map;
}

/**
 * Builds the normalized speech text and a span map linking every character range
 * in `speechText` back to a `localWordIndex` in the sentence's `words` array.
 *
 * Returns:
 * {
 *   speechText: string,
 *   spans: Array<{ start: number, end: number, localWordIndex: number, globalWordIndex: number }>
 * }
 */
export function buildNormalizedSentenceSpeech(
  sentence,
  settings = DEFAULT_NORMALIZATION_SETTINGS,
  customDictionary = [],
  acronymOverrides = DEFAULT_ACRONYMS
) {
  if (!sentence) {
    return { speechText: '', spans: [] };
  }

  const customDictMap = buildCustomDictMap(customDictionary);
  const acronymMap = { ...DEFAULT_ACRONYMS, ...(acronymOverrides || {}) };
  const words = sentence.words || [];

  // Special handling for structured pipe/tab tables when table conversion is active
  if (sentence.tableMeta?.isTableRow && settings.enabled && settings.convertTables) {
    const { isHeader, isSeparator, rowNumber, headers, cells } = sentence.tableMeta;

    // Skip reading Markdown separator rows (| --- | --- |) and header rows separately
    // because headers are spoken inline with every data row for clarity.
    if (isSeparator || isHeader) {
      return { speechText: '', spans: [] };
    }

    // Build cell-to-word-index mapping across the sentence's display words
    const cellWordRanges = [];
    let wordCursor = 0;
    for (const cellText of cells) {
      const cellTokens = cellText.split(/\s+/).filter(Boolean);
      const startWordIdx = Math.min(wordCursor, Math.max(0, words.length - 1));
      let matchedCount = 0;

      for (const ct of cellTokens) {
        while (wordCursor < words.length) {
          const wText = words[wordCursor].text;
          if (wText === '|') {
            wordCursor++;
            continue;
          }
          if (wText.includes(ct) || ct.includes(wText.replace(/\|/g, ''))) {
            matchedCount++;
            wordCursor++;
            break;
          }
          wordCursor++;
        }
      }

      const endWordIdx = matchedCount > 0 ? wordCursor - 1 : startWordIdx;
      cellWordRanges.push({
        cellText,
        cellTokens,
        startWordIdx,
        endWordIdx,
      });
    }

    let speechText = '';
    const spans = [];

    const appendChunk = (chunkText, wordObj) => {
      if (!chunkText) return;
      if (speechText.length > 0) {
        speechText += ' ';
      }
      const start = speechText.length;
      speechText += chunkText;
      const end = speechText.length;
      if (wordObj) {
        spans.push({
          start,
          end,
          localWordIndex: wordObj.localWordIndex,
          globalWordIndex: wordObj.globalWordIndex,
        });
      }
    };

    const firstWord = words[0];
    appendChunk(`Row ${rowNumber}:`, firstWord);

    cells.forEach((cellText, idx) => {
      const headerLabel = (headers[idx] || `Column ${idx + 1}`).trim();
      const range = cellWordRanges[idx];
      const anchorWord = words[range?.startWordIdx ?? 0] || firstWord;

      if (!cellText) return;

      // Normalize the header label softly too
      const normalizedHeader = headerLabel
        .split(/\s+/)
        .map((t) => normalizeSingleToken(t, settings, customDictMap, acronymMap))
        .filter(Boolean)
        .join(' ');

      appendChunk(`${normalizedHeader},`, anchorWord);

      const cellWords = cellText.split(/\s+/).filter(Boolean);
      cellWords.forEach((cw, cwIdx) => {
        const mappedWordIdx = Math.min(
          (range?.startWordIdx ?? 0) + cwIdx,
          words.length - 1
        );
        const mappedWord = words[mappedWordIdx] || anchorWord;
        const normalizedCw = normalizeSingleToken(cw, settings, customDictMap, acronymMap);
        const isLastCellWord = cwIdx === cellWords.length - 1;
        if (normalizedCw) {
          appendChunk(isLastCellWord ? `${normalizedCw}.` : normalizedCw, mappedWord);
        }
      });
    });

    return { speechText, spans };
  }

  // Standard prose / non-normalized sentence path
  let speechText = '';
  const spans = [];

  for (const word of words) {
    // In tables when table conversion is turned off, ignore bare pipe characters
    if (sentence.tableMeta?.isTableRow && word.text === '|' && settings.enabled) {
      continue;
    }

    const spokenPiece = normalizeSingleToken(word.text, settings, customDictMap, acronymMap);
    if (!spokenPiece) continue;

    if (speechText.length > 0) {
      speechText += ' ';
    }
    const start = speechText.length;
    speechText += spokenPiece;
    const end = speechText.length;

    spans.push({
      start,
      end,
      localWordIndex: word.localWordIndex,
      globalWordIndex: word.globalWordIndex,
    });
  }

  return { speechText, spans };
}

/**
 * Maps a character index from SpeechSynthesisUtterance `onboundary` back to the
 * matching display word span. Uses nearest preceding/containing span so expanded
 * phrases stay locked onto their source word without drifting.
 */
export function resolveWordFromCharIndex(spans, charIndex) {
  if (!spans || spans.length === 0) return null;

  // Exact or containing span
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i];
    if (charIndex >= s.start && charIndex < s.end) {
      return s;
    }
    // If charIndex falls in whitespace right before the next span, snap to the next or current
    if (charIndex < s.start) {
      return i > 0 ? spans[i - 1] : s;
    }
  }

  return spans[spans.length - 1];
}
