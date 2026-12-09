import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';

// Configure PDF.js worker explicitly using Vite's ?url asset import
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const SUPPORTED_EXTENSIONS = ['txt', 'md', 'markdown', 'pdf', 'docx'];

export function getFileExtension(filename = '') {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

export function isSupportedFile(file) {
  if (!file) return false;
  const ext = getFileExtension(file.name);
  return SUPPORTED_EXTENSIONS.includes(ext);
}

function normalizeHeaderFooterCandidate(line = '') {
  return String(line || '')
    .trim()
    .replace(/\bpage\s+\d+(?:\s*(?:of|\/)\s*\d+)?\b/gi, 'PAGE')
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function isStandalonePageNumberLine(line = '') {
  const t = String(line || '').trim();
  return (
    /^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(t) ||
    /^[-–—]\s*\d+\s*[-–—]$/.test(t)
  );
}

/**
 * Strips repeated running headers, footers, and standalone page-number lines across
 * multi-page extracted PDF page line arrays.
 */
export function stripRunningHeadersAndFooters(pageLineArrays = []) {
  if (!Array.isArray(pageLineArrays) || pageLineArrays.length < 2) {
    return pageLineArrays;
  }

  const numPages = pageLineArrays.length;
  const threshold = Math.max(2, Math.ceil(numPages * 0.5));
  const topCounts = new Map();
  const bottomCounts = new Map();

  for (const lines of pageLineArrays) {
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    if (!nonEmpty.length) continue;
    const topKey = normalizeHeaderFooterCandidate(nonEmpty[0]);
    const bottomKey = normalizeHeaderFooterCandidate(nonEmpty[nonEmpty.length - 1]);
    if (topKey && nonEmpty[0].length <= 120) {
      topCounts.set(topKey, (topCounts.get(topKey) || 0) + 1);
    }
    if (bottomKey && nonEmpty[nonEmpty.length - 1].length <= 120) {
      bottomCounts.set(bottomKey, (bottomCounts.get(bottomKey) || 0) + 1);
    }
  }

  return pageLineArrays.map((lines) => {
    const copy = [...lines];
    // Strip leading blank lines, repeated running header, or standalone page number
    while (copy.length > 0 && !copy[0].trim()) copy.shift();
    if (copy.length > 1) {
      const topKey = normalizeHeaderFooterCandidate(copy[0]);
      if (
        (topKey && (topCounts.get(topKey) || 0) >= threshold) ||
        isStandalonePageNumberLine(copy[0])
      ) {
        copy.shift();
      }
    }

    // Strip trailing blank lines, repeated running footer, or standalone page number
    while (copy.length > 0 && !copy[copy.length - 1].trim()) copy.pop();
    if (copy.length > 1) {
      const bottomKey = normalizeHeaderFooterCandidate(copy[copy.length - 1]);
      if (
        (bottomKey && (bottomCounts.get(bottomKey) || 0) >= threshold) ||
        isStandalonePageNumberLine(copy[copy.length - 1])
      ) {
        copy.pop();
      }
    }
    return copy;
  });
}

/**
 * Extracts text from a PDF ArrayBuffer while reconstructing line breaks and paragraphs
 * and stripping repeated running headers/footers across multi-page documents.
 */
async function extractPdfText(arrayBuffer) {
  let pdfDoc = null;
  try {
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    pdfDoc = await loadingTask.promise;

    const rawPageLineArrays = [];
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();

      let lines = [];
      let currentLine = '';
      let lastY = null;

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = item.transform?.[5];

        if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) {
            lines.push(currentLine.trimEnd());
          }
          // Larger vertical gap suggests paragraph break
          if (Math.abs(y - lastY) > 16) {
            lines.push('');
          }
          currentLine = item.str;
        } else {
          if (currentLine && item.str && !currentLine.endsWith(' ') && !item.str.startsWith(' ')) {
            currentLine += ' ';
          }
          currentLine += item.str;
        }

        if (item.hasEOL) {
          if (currentLine.trim()) {
            lines.push(currentLine.trimEnd());
          }
          currentLine = '';
        }

        if (y !== undefined) {
          lastY = y;
        }
      }

      if (currentLine.trim()) {
        lines.push(currentLine.trimEnd());
      }

      rawPageLineArrays.push(lines);
    }

    const cleanedPages = stripRunningHeadersAndFooters(rawPageLineArrays);
    const pageTexts = cleanedPages
      .map((lines) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim())
      .filter(Boolean);

    return pageTexts.join('\n\n');
  } finally {
    if (pdfDoc && typeof pdfDoc.destroy === 'function') {
      await pdfDoc.destroy().catch(() => {});
    }
  }
}

/**
 * Extracts raw text from a DOCX file via Mammoth.
 */
async function extractDocxText(arrayBuffer) {
  const result = await mammoth.extractRawText({ arrayBuffer });
  return (result?.value || '').replace(/\r\n/g, '\n').trim();
}

/**
 * Parses an uploaded TXT, MD, PDF, or DOCX file into clean readable text and metadata.
 */
export async function parseUploadedFile(file) {
  if (!file) {
    throw new Error('No file was provided.');
  }

  const ext = getFileExtension(file.name);
  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new Error(
      `Unsupported file type ".${ext || 'unknown'}". Please upload a TXT, MD, PDF, or DOCX file.`
    );
  }

  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }

  let extractedText = '';

  try {
    if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
      extractedText = await file.text();
    } else if (ext === 'pdf') {
      const buffer = await file.arrayBuffer();
      extractedText = await extractPdfText(buffer);
    } else if (ext === 'docx') {
      const buffer = await file.arrayBuffer();
      extractedText = await extractDocxText(buffer);
    }
  } catch (err) {
    const detail = err?.message ? ` (${err.message})` : '';
    throw new Error(
      `Unable to extract text from "${file.name}". The file may be corrupted, encrypted, or image-only${detail}.`
    );
  }

  const normalized = (extractedText || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    throw new Error(
      `"${file.name}" contains no extractable text. Note that scanned image-only PDFs require selectable text.`
    );
  }

  const baseTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();

  return {
    title: baseTitle || file.name,
    text: normalized,
    fileName: file.name,
    fileType: ext.toUpperCase(),
  };
}
