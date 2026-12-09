/**
 * Grounded 3-Tier "Ask Doubts" Document Chat Engine for VoxRead.
 *
 * Retrieval: Splits the active document into ~600-character paragraph segments
 * (`[Para 1]`, `[Para 2]`, ...) and ranks top-K segments via Unicode-safe BM25.
 *
 * Inference Tiers:
 *   Tier 1: Zero-Key On-Device AI (`self.LanguageModel` Chrome Prompt API, streaming)
 *   Tier 2: Optional Free Cloud LLM (`VITE_GEMINI_API_KEY` or `VITE_GROQ_API_KEY` / user key)
 *   Tier 3: Zero-Key Smart Grounded Fallback (best matching paragraphs + Dictionary / Wikipedia REST)
 */

import { detectTextLanguage } from './languageDetector.js';
import { summarizeDocumentText } from './summarizer.js';

const MAX_CHUNK_CHARS = 600;

const CHAT_STOPWORDS = new Set([
  'what', 'is', 'are', 'was', 'were', 'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for',
  'with', 'on', 'by', 'how', 'why', 'when', 'where', 'who', 'which', 'this', 'that', 'these',
  'those', 'about', 'explain', 'simply', 'tell', 'me', 'does', 'do', 'did', 'can', 'could',
  'would', 'should', 'from', 'into', 'it', 'its', 'please', 'give', 'el', 'la', 'los', 'las',
  'de', 'que', 'en', 'y', 'por', 'para', 'con', 'है', 'हैं', 'की', 'का', 'के', 'में', 'क्या',
]);

function extractTermsForRetrieval(text = '') {
  const lower = String(text || '').toLowerCase();
  const words = lower.match(/[\p{L}\p{N}]{2,}/gu) || [];
  const tokens = [];
  for (const w of words) {
    if (!CHAT_STOPWORDS.has(w)) {
      tokens.push(w);
      if (w.length >= 5) {
        for (let i = 0; i <= w.length - 3; i++) {
          tokens.push(w.slice(i, i + 3));
        }
      }
    }
  }
  return tokens;
}

/**
 * Splits text into ~600-char paragraph-grounded chunks labeled [Para 1], [Para 2], ...
 */
export function chunkDocumentForChat(text = '') {
  const rawParas = String(text || '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks = [];
  let seq = 1;

  rawParas.forEach((paraText, paragraphIndex) => {
    if (paraText.length <= MAX_CHUNK_CHARS) {
      chunks.push({
        id: `para-${seq}`,
        paraLabel: `[Para ${seq}]`,
        paraNumber: seq,
        paragraphIndex,
        text: paraText,
      });
      seq += 1;
      return;
    }

    // Split long paragraphs on sentence boundaries while tracking original paragraphIndex
    const sentences = paraText.split(/(?<=[.!?।])\s+/);
    let current = '';
    for (const s of sentences) {
      if ((current ? `${current} ${s}` : s).length <= MAX_CHUNK_CHARS) {
        current = current ? `${current} ${s}` : s;
      } else {
        if (current) {
          chunks.push({
            id: `para-${seq}`,
            paraLabel: `[Para ${seq}]`,
            paraNumber: seq,
            paragraphIndex,
            text: current,
          });
          seq += 1;
        }
        current = s.length > MAX_CHUNK_CHARS ? s.slice(0, MAX_CHUNK_CHARS) : s;
      }
    }
    if (current) {
      chunks.push({
        id: `para-${seq}`,
        paraLabel: `[Para ${seq}]`,
        paraNumber: seq,
        paragraphIndex,
        text: current,
      });
      seq += 1;
    }
  });

  return chunks;
}

function findBestSentenceInChunk(chunkText, queryTokens) {
  const sentences = String(chunkText || '')
    .split(/(?<=[.!?।\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return chunkText;
  if (!queryTokens.length) return sentences[0];

  const qSet = new Set(queryTokens);
  let best = sentences[0];
  let bestHits = -1;

  for (const s of sentences) {
    const terms = extractTermsForRetrieval(s);
    let hits = 0;
    for (const t of terms) {
      if (qSet.has(t)) hits += t.length >= 4 ? 2 : 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = s;
    }
  }
  return best;
}

/**
 * Ranks chunks against the user question using BM25 + Unicode subword overlap.
 */
export function retrieveRelevantChunks(query, chunks = [], topK = 4) {
  if (!chunks.length) return [];

  const qTokens = extractTermsForRetrieval(query);
  if (!qTokens.length) {
    return chunks.slice(0, topK).map((c) => ({
      ...c,
      score: 1,
      bestSentence: findBestSentenceInChunk(c.text, []),
    }));
  }

  const N = chunks.length;
  const df = new Map();
  const tokenizedDocs = chunks.map((c) => {
    const terms = extractTermsForRetrieval(c.text);
    const tf = new Map();
    const seen = new Set();
    for (const t of terms) {
      tf.set(t, (tf.get(t) || 0) + 1);
      if (!seen.has(t)) {
        seen.add(t);
        df.set(t, (df.get(t) || 0) + 1);
      }
    }
    return { tf, len: Math.max(1, terms.length) };
  });

  const avgdl =
    tokenizedDocs.reduce((acc, d) => acc + d.len, 0) / Math.max(1, tokenizedDocs.length);
  const k1 = 1.4;
  const b = 0.75;

  const scored = chunks.map((chunk, i) => {
    const doc = tokenizedDocs[i];
    let score = 0;
    for (const qt of qTokens) {
      const f = doc.tf.get(qt) || 0;
      if (f === 0) continue;
      const docFreq = df.get(qt) || 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const tfNorm = (f * (k1 + 1)) / (f + k1 * (1 - b + b * (doc.len / avgdl)));
      score += idf * tfNorm;
    }
    return {
      ...chunk,
      score,
      bestSentence: findBestSentenceInChunk(chunk.text, qTokens),
    };
  });

  scored.sort((a, b) => b.score - a.score || a.paraNumber - b.paraNumber);
  const positive = scored.filter((c) => c.score > 0);
  const chosen = positive.length > 0 ? positive.slice(0, topK) : scored.slice(0, Math.min(3, topK));
  return chosen;
}

function buildGroundedSystemPrompt(docLangLabel) {
  return [
    'You are VoxRead AI Tutor, a clear, concise assistive study companion.',
    'Answer the student strictly using the provided document excerpts ([Para N]).',
    'Cite supporting paragraphs inline like [Para 1], [Para 2].',
    `Respond in ${docLangLabel || 'the same language as the document or question'} in plain, accessible sentences suitable for reading aloud.`,
    'If the excerpts do not cover the question, say so honestly and explain what the document does cover.',
  ].join(' ');
}

function buildContextPrompt({ question, retrievedChunks, history, selectionContext }) {
  const parts = [];
  if (selectionContext) {
    parts.push(`Highlighted selection from user:\n"${selectionContext}"`);
  }
  parts.push(
    'Relevant document excerpts:\n' +
      retrievedChunks.map((c) => `${c.paraLabel} ${c.text}`).join('\n\n')
  );
  if (Array.isArray(history) && history.length > 0) {
    const recent = history
      .slice(-4)
      .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
      .join('\n');
    parts.push(`Recent conversation:\n${recent}`);
  }
  parts.push(`Student question: ${question}`);
  return parts.join('\n\n');
}

async function tryTier1LanguageModel({
  systemPrompt,
  prompt,
  signal,
  onToken,
}) {
  if (typeof self === 'undefined' || !('LanguageModel' in self)) {
    return null;
  }
  if (typeof self.LanguageModel?.availability !== 'function') {
    return null;
  }

  try {
    const avail = await Promise.race([
      self.LanguageModel.availability(),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 600)),
    ]);
    if (avail !== 'available') {
      return null;
    }

    const session = await self.LanguageModel.create({
      initialPrompts: [{ role: 'system', content: systemPrompt }],
      signal,
    });

    try {
      if (typeof session.promptStreaming === 'function') {
        let full = '';
        const stream = session.promptStreaming(prompt, { signal });
        for await (const chunk of stream) {
          full = typeof chunk === 'string' && chunk.startsWith(full) ? chunk : full + chunk;
          onToken?.(full);
        }
        if (full.trim()) {
          return {
            answer: full.trim(),
            engineUsed: 'browser-ai',
            engineLabel: 'Tier 1 · On-Device Chrome AI',
          };
        }
      } else if (typeof session.prompt === 'function') {
        const res = await session.prompt(prompt, { signal });
        if (res && String(res).trim()) {
          return {
            answer: String(res).trim(),
            engineUsed: 'browser-ai',
            engineLabel: 'Tier 1 · On-Device Chrome AI',
          };
        }
      }
    } finally {
      session?.destroy?.();
    }
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
  }
  return null;
}

async function tryTier2CloudLlm({
  systemPrompt,
  prompt,
  geminiKey,
  groqKey,
  signal,
}) {
  const gKey = (geminiKey || '').trim();
  const grKey = (groqKey || '').trim();

  if (gKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(gKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 512 },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const txt = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
        if (txt) {
          return {
            answer: txt,
            engineUsed: 'gemini-free',
            engineLabel: 'Tier 2 · Gemini Free Tier',
          };
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) throw err;
    }
  }

  if (grKey) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${grKey}`,
        },
        signal,
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          temperature: 0.3,
          max_tokens: 512,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const txt = data?.choices?.[0]?.message?.content?.trim();
        if (txt) {
          return {
            answer: txt,
            engineUsed: 'groq-free',
            engineLabel: 'Tier 2 · Groq Free Tier',
          };
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) throw err;
    }
  }

  return null;
}

function extractLookupTerms(question, retrievedChunks) {
  const combined = `${question} ${retrievedChunks.map((c) => c.bestSentence || '').join(' ')}`;
  const acronyms = combined.match(/\b[A-Z]{2,6}\b/g) || [];
  const qWords = (question.match(/[A-Za-z]{4,}/g) || []).filter(
    (w) => !CHAT_STOPWORDS.has(w.toLowerCase())
  );

  const unique = [];
  const seen = new Set();
  for (const t of [...acronyms, ...qWords]) {
    const k = t.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(t);
    }
    if (unique.length >= 2) break;
  }
  return unique;
}

async function fetchPublicTermDefinitions(terms = [], parentSignal) {
  if (!terms.length) return [];

  const results = [];
  for (const term of terms.slice(0, 2)) {
    if (parentSignal?.aborted) break;
    const timeoutCtrl = new AbortController();
    const timer = setTimeout(() => timeoutCtrl.abort(), 2200);
    const onParentAbort = () => timeoutCtrl.abort();
    parentSignal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      // Try Wikipedia REST summary for concepts/acronyms first, then dictionaryapi.dev for vocabulary
      const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(term)}`;
      const wikiRes = await fetch(wikiUrl, { signal: timeoutCtrl.signal });
      if (wikiRes.ok) {
        const data = await wikiRes.json();
        if (data?.extract && data.type !== 'disambiguation') {
          const firstSentence = data.extract.split(/(?<=[.!?])\s+/)[0];
          results.push({
            term: data.title || term,
            definition: firstSentence,
            source: 'Wikipedia',
          });
          continue;
        }
      }

      const dictUrl = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.toLowerCase())}`;
      const dictRes = await fetch(dictUrl, { signal: timeoutCtrl.signal });
      if (dictRes.ok) {
        const data = await dictRes.json();
        const def = data?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
        if (def) {
          results.push({
            term,
            definition: def,
            source: 'Dictionary API',
          });
        }
      }
    } catch {
      // Offline / blocked / timeout — continue silently without failing answer
    } finally {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    }
  }
  return results;
}

async function buildTier3GroundedResponse({
  question,
  documentText,
  retrievedChunks,
  selectionContext,
  locale,
  signal,
}) {
  const qLower = question.toLowerCase();
  const isDatesOrFormulas = /\b(date|dates|year|formula|formulas|number|numbers|time|schedule|deadline|percentage)\b/i.test(qLower);
  const isPracticeQuestions = /\b(practice|question|questions|quiz|test|mcq)\b/i.test(qLower);
  const isKeyTakeaways = /\b(key takeaway|takeaways|summary|summarize|overview|main point)\b/i.test(qLower);

  let answerLines = [];

  if (isKeyTakeaways) {
    const sum = await summarizeDocumentText({
      text: documentText,
      mode: 'key-points',
      locale,
      signal,
    });
    answerLines.push('Key takeaways from your document:');
    sum.bullets.forEach((b, i) => {
      const cit = retrievedChunks[Math.min(i, Math.max(0, retrievedChunks.length - 1))];
      answerLines.push(`${i + 1}. ${b} ${cit ? cit.paraLabel : ''}`.trim());
    });
  } else if (isDatesOrFormulas) {
    const allLines = String(documentText || '').split(/\r?\n/);
    const matchedFacts = allLines
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length > 8 &&
          (/\b(19|20)\d{2}\b|\d{1,2}:\d{2}\s*(AM|PM)?|\d+%|[=≠≈≤≥]|₹|\$/i.test(l) ||
            /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)\b/i.test(l))
      )
      .slice(0, 5);

    if (matchedFacts.length > 0) {
      answerLines.push('Important dates, times, figures, or formulas found in your document:');
      matchedFacts.forEach((fact, idx) => {
        const cit = retrievedChunks[Math.min(idx, Math.max(0, retrievedChunks.length - 1))];
        answerLines.push(`- ${fact} ${cit ? cit.paraLabel : ''}`.trim());
      });
    }
  } else if (isPracticeQuestions) {
    const sum = await summarizeDocumentText({
      text: documentText,
      mode: 'key-points',
      locale,
      signal,
    });
    answerLines.push('3 practice revision questions grounded in your document:');
    sum.bullets.slice(0, 3).forEach((b, idx) => {
      const cit = retrievedChunks[Math.min(idx, Math.max(0, retrievedChunks.length - 1))];
      const cleanPoint = b.replace(/[.!?।]+$/, '');
      answerLines.push(
        `Q${idx + 1}: Explain the core idea behind "${cleanPoint.slice(0, 95)}${cleanPoint.length > 95 ? '...' : ''}"? ${cit ? cit.paraLabel : ''}`.trim()
      );
    });
  }

  if (answerLines.length === 0) {
    if (selectionContext) {
      answerLines.push(`Regarding "${selectionContext.slice(0, 120)}${selectionContext.length > 120 ? '...' : ''}":`);
    } else {
      answerLines.push('Based on the closest sections of your document:');
    }
    retrievedChunks.slice(0, 3).forEach((chunk) => {
      answerLines.push(`${chunk.paraLabel} ${chunk.bestSentence || chunk.text}`);
    });
  }

  // Only look up English Wikipedia / Dictionary terms when active text/question is Latin script
  const qDet = detectTextLanguage(question);
  const terms =
    qDet.locale.startsWith('en') || /^[a-zA-Z0-9\s?.,'"()-]+$/.test(question)
      ? extractLookupTerms(question, retrievedChunks)
      : [];
  const definitions = await fetchPublicTermDefinitions(terms, signal);

  return {
    answer: answerLines.join('\n\n'),
    definitions,
    engineUsed: 'grounded-fallback',
    engineLabel: 'Tier 3 · Document Retrieval + Term Definitions',
  };
}

/**
 * Answers a student doubt grounded in the active document across 3 free tiers.
 */
export async function askDocumentQuestion({
  question,
  documentText,
  activeLocale = 'en-US',
  history = [],
  selectionContext = '',
  apiKeys = {},
  signal,
  onToken,
}) {
  const cleanQuestion = String(question || '').trim();
  const cleanDoc = String(documentText || '').trim();
  if (!cleanQuestion) {
    throw new Error('Please enter a question to ask about the document.');
  }
  if (!cleanDoc) {
    throw new Error('Load or paste a document first before asking doubts.');
  }

  const docLang = detectTextLanguage(cleanDoc);
  const chunks = chunkDocumentForChat(cleanDoc);
  const retrievalQuery = selectionContext ? `${cleanQuestion} ${selectionContext}` : cleanQuestion;
  const retrievedChunks = retrieveRelevantChunks(retrievalQuery, chunks, 4);

  const systemPrompt = buildGroundedSystemPrompt(docLang.label);
  const prompt = buildContextPrompt({
    question: cleanQuestion,
    retrievedChunks,
    history,
    selectionContext,
  });

  const citations = retrievedChunks.map((c) => ({
    paraLabel: c.paraLabel,
    paraNumber: c.paraNumber,
    paragraphIndex: c.paragraphIndex,
    snippet: c.bestSentence || c.text.slice(0, 160),
  }));

  // Tier 1: Chrome On-Device AI (`self.LanguageModel`)
  const tier1 = await tryTier1LanguageModel({
    systemPrompt,
    prompt,
    signal,
    onToken,
  });
  if (tier1) {
    return {
      ...tier1,
      citations,
      definitions: [],
      replyLocale: docLang.locale || activeLocale,
    };
  }

  // Tier 2: Optional Free Cloud LLM (Gemini / Groq from env or user key)
  const geminiKey = apiKeys.geminiKey || import.meta?.env?.VITE_GEMINI_API_KEY || '';
  const groqKey = apiKeys.groqKey || import.meta?.env?.VITE_GROQ_API_KEY || '';
  if (geminiKey || groqKey) {
    const tier2 = await tryTier2CloudLlm({
      systemPrompt,
      prompt,
      geminiKey,
      groqKey,
      signal,
    });
    if (tier2) {
      return {
        ...tier2,
        citations,
        definitions: [],
        replyLocale: docLang.locale || activeLocale,
      };
    }
  }

  // Tier 3: Zero-Key Grounded Document Retrieval + Public Dictionary/Wiki definitions
  const tier3 = await buildTier3GroundedResponse({
    question: cleanQuestion,
    documentText: cleanDoc,
    retrievedChunks,
    selectionContext,
    locale: docLang.locale || activeLocale,
    signal,
  });

  return {
    ...tier3,
    citations,
    replyLocale: docLang.locale || activeLocale,
  };
}
