/**
 * Tokenizes raw document text into paragraphs, sentences, and word tokens
 * while preserving exact display text and detecting pipe/tab structured tables.
 */

const NON_TERMINATING_ABBREVS = [
  'e.g.',
  'i.e.',
  'w.r.t.',
  'w.e.f.',
  'dept.',
  'approx.',
  'vs.',
  'dr.',
  'prof.',
  'mr.',
  'mrs.',
  'ms.',
  'sr.',
  'jr.',
  'etc.',
  'fig.',
  'eq.',
  'no.',
  'vol.',
  'inc.',
  'ltd.',
];

/**
 * Checks whether a block of lines looks like a pipe-delimited Markdown table
 * or a tab-separated table.
 */
export function detectTableBlock(paragraphText) {
  const lines = paragraphText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) return null;

  // Pipe-delimited table: at least 2 lines containing '|' with >= 2 cells
  const pipeLines = lines.filter((l) => l.includes('|') && l.split('|').length >= 3);
  if (pipeLines.length >= 2 && pipeLines.length >= lines.length - 1) {
    // Verify majority are pipe lines
    const isAllPipe = lines.every((l) => l.includes('|'));
    if (isAllPipe) {
      return { type: 'pipe', lines };
    }
  }

  // Tab-separated table: at least 2 lines containing '\t' with consistent tab count
  const tabCounts = lines.map((l) => (l.match(/\t/g) || []).length);
  if (tabCounts.every((c) => c >= 1)) {
    return { type: 'tab', lines };
  }

  return null;
}

export function isPipeSeparatorRow(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return false;
  const stripped = trimmed.replace(/[|\s:-]/g, '');
  return stripped.length === 0 && trimmed.includes('-');
}

export function splitTableCells(line, type) {
  if (type === 'tab') {
    return line.split('\t').map((cell) => cell.trim());
  }
  // Pipe table: strip optional leading and trailing pipe
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

/**
 * Splits a single prose line/paragraph into sentence strings without breaking
 * on URLs, decimals, or common abbreviations.
 */
function splitProseIntoSentences(text) {
  const sentences = [];
  let current = '';

  const len = text.length;
  let i = 0;

  while (i < len) {
    const ch = text[i];
    current += ch;

    // Check if we are inside a URL starting recently in `current`
    const tail = current.slice(-80);
    const inUrl = /https?:\/\/[^\s]+$/i.test(tail);

    const isTerminator = ch === '.' || ch === '!' || ch === '?' || ch === '।';

    if (isTerminator && !inUrl) {
      const nextChar = text[i + 1];
      const prevChar = text[i - 1];

      // Decimal number check (e.g. 1.0, 9.30)
      if (ch === '.' && /\d/.test(prevChar || '') && /\d/.test(nextChar || '')) {
        i++;
        continue;
      }

      // Ellipsis check (...)
      if (ch === '.' && nextChar === '.') {
        i++;
        continue;
      }

      // Check abbreviations ending at current position
      const lowerCurrent = current.toLowerCase();
      const isAbbrev = NON_TERMINATING_ABBREVS.some((abbr) => {
        if (!lowerCurrent.endsWith(abbr)) return false;
        const beforeIdx = lowerCurrent.length - abbr.length - 1;
        return beforeIdx < 0 || /[\s(\["'“‘,;:]/.test(lowerCurrent[beforeIdx]);
      });

      // Also avoid breaking on single uppercase initials like "A." followed by space + capitalized name, or multi-dot acronyms like "U.S."
      const isMultiDotAcronym =
        ch === '.' && /\b[A-Za-z]\.$/.test(current) && nextChar && /[A-Za-z]/.test(nextChar);

      if (!isAbbrev && !isMultiDotAcronym) {
        // Consume any closing quote/bracket directly attached to terminator
        while (i + 1 < len && /["')\]”’]/.test(text[i + 1])) {
          i++;
          current += text[i];
        }

        // Only split if end of text or followed by whitespace/newline
        if (i + 1 >= len || /\s/.test(text[i + 1])) {
          const trimmed = current.trim();
          if (trimmed) sentences.push(trimmed);
          current = '';
          // Skip leading whitespace for next sentence
          while (i + 1 < len && /\s/.test(text[i + 1])) {
            i++;
          }
        }
      }
    }

    i++;
  }

  const remaining = current.trim();
  if (remaining) {
    sentences.push(remaining);
  }

  return sentences;
}

/**
 * Splits a sentence string into display tokens (alternating non-whitespace words and whitespace).
 */
function tokenizeDisplayWords(sentenceText, sentenceIndex, paragraphIndex, startGlobalWordIndex) {
  const parts = sentenceText.split(/(\s+)/);
  const tokens = [];
  let globalWordIndex = startGlobalWordIndex;
  let localWordIndex = 0;

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      tokens.push({
        type: 'space',
        text: part,
      });
    } else {
      tokens.push({
        type: 'word',
        text: part,
        localWordIndex,
        globalWordIndex,
        sentenceIndex,
        paragraphIndex,
      });
      localWordIndex++;
      globalWordIndex++;
    }
  }

  return { tokens, nextGlobalWordIndex: globalWordIndex };
}

/**
 * Tokenizes a full document string into structured paragraphs, sentences, and words.
 */
export function tokenizeDocument(rawText) {
  const text = (rawText || '').replace(/\r\n/g, '\n');
  if (!text.trim()) {
    return {
      paragraphs: [],
      sentences: [],
      totalWords: 0,
      totalChars: text.length,
    };
  }

  const rawParagraphs = text.split(/\n\s*\n/);
  const paragraphs = [];
  const sentences = [];
  let globalWordIndex = 0;
  let sentenceIndex = 0;

  rawParagraphs.forEach((rawPara, paragraphIndex) => {
    const trimmedPara = rawPara.trim();
    if (!trimmedPara) return;

    const tableInfo = detectTableBlock(trimmedPara);
    const paraSentenceIndices = [];

    if (tableInfo) {
      const headers = splitTableCells(tableInfo.lines[0], tableInfo.type);
      let dataRowNumber = 0;

      tableInfo.lines.forEach((line, lineIdx) => {
        const isHeader = lineIdx === 0;
        const isSeparator = tableInfo.type === 'pipe' && isPipeSeparatorRow(line);
        const cells = splitTableCells(line, tableInfo.type);

        if (!isHeader && !isSeparator) {
          dataRowNumber++;
        }

        const { tokens, nextGlobalWordIndex } = tokenizeDisplayWords(
          line,
          sentenceIndex,
          paragraphIndex,
          globalWordIndex
        );
        globalWordIndex = nextGlobalWordIndex;

        const sentenceObj = {
          index: sentenceIndex,
          paragraphIndex,
          text: line,
          tokens,
          words: tokens.filter((t) => t.type === 'word'),
          tableMeta: {
            isTableRow: true,
            tableType: tableInfo.type,
            isHeader,
            isSeparator,
            rowNumber: isHeader || isSeparator ? 0 : dataRowNumber,
            headers,
            cells,
          },
        };

        sentences.push(sentenceObj);
        paraSentenceIndices.push(sentenceIndex);
        sentenceIndex++;
      });

      paragraphs.push({
        index: paragraphIndex,
        isTable: true,
        tableType: tableInfo.type,
        sentenceIndices: paraSentenceIndices,
        rawText: trimmedPara,
      });
      return;
    }

    // Prose / bullet list paragraph: split line-by-line if markdown headings or bullet points exist,
    // otherwise join soft line breaks within the paragraph before splitting sentences.
    const lines = trimmedPara.split('\n').map((l) => l.trim()).filter(Boolean);
    const lineChunks = [];
    let buffer = '';

    for (const line of lines) {
      const isStructuralLine =
        /^#{1,6}\s+/.test(line) ||
        /^[-*•]\s+/.test(line) ||
        /^\d+[.)]\s+/.test(line);

      if (isStructuralLine) {
        if (buffer) {
          lineChunks.push(buffer);
          buffer = '';
        }
        lineChunks.push(line);
      } else {
        buffer = buffer ? `${buffer} ${line}` : line;
      }
    }
    if (buffer) lineChunks.push(buffer);

    for (const chunk of lineChunks) {
      const chunkSentences = splitProseIntoSentences(chunk);
      for (const sText of chunkSentences) {
        const { tokens, nextGlobalWordIndex } = tokenizeDisplayWords(
          sText,
          sentenceIndex,
          paragraphIndex,
          globalWordIndex
        );
        globalWordIndex = nextGlobalWordIndex;

        sentences.push({
          index: sentenceIndex,
          paragraphIndex,
          text: sText,
          tokens,
          words: tokens.filter((t) => t.type === 'word'),
          tableMeta: null,
        });
        paraSentenceIndices.push(sentenceIndex);
        sentenceIndex++;
      }
    }

    paragraphs.push({
      index: paragraphIndex,
      isTable: false,
      sentenceIndices: paraSentenceIndices,
      rawText: trimmedPara,
    });
  });

  return {
    paragraphs,
    sentences,
    totalWords: globalWordIndex,
    totalChars: text.length,
  };
}
