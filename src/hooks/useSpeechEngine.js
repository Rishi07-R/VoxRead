import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  buildNormalizedSentenceSpeech,
  resolveWordFromCharIndex,
} from '../utils/textNormalizer';
import { tokenizeDocument } from '../utils/textTokenizer';
import { detectTextLanguage } from '../utils/languageDetector';
import { piperTtsClient } from '../utils/piperTtsClient';

function encodePcmToWavBlob(samples, sampleRate) {
  const bytesPerSample = 2;
  const dataByteLength = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

const PIPER_SYNTH_TIMEOUT_MS = 4000;
const SYSTEM_START_WATCHDOG_MS = 3000;

const SENTENCE_SCRIPT_RANGES = [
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

function detectSentenceScript(sentenceText, fallbackParagraphText = '') {
  const raw = (sentenceText || '').trim();
  const hasLetters = /[\p{L}]/u.test(raw);
  const textToCheck = hasLetters ? raw : fallbackParagraphText || raw;
  if (!textToCheck) return null;

  let topScript = null;
  let topCount = 0;
  for (const rule of SENTENCE_SCRIPT_RANGES) {
    const m = textToCheck.match(rule.regex);
    const count = m ? m.length : 0;
    if (count > topCount) {
      topCount = count;
      topScript = rule;
    }
  }

  const latinCount = (textToCheck.match(/[A-Za-z\u00C0-\u024F]/g) || []).length;
  // Route sentence directly to non-Latin regional script if >= 3 script chars and either
  // dominant or meaningful compared to Latin wrapper words (e.g. "Note: ಕನ್ನಡ...")
  if (topScript && topCount >= 3 && (topCount >= latinCount || latinCount < 16)) {
    return {
      locale: topScript.locale,
      label: topScript.label,
      confidence: 0.95,
    };
  }

  return detectTextLanguage(textToCheck);
}

function sanitizeSpeechTextPreservingOffsets(text = '') {
  return String(text || '').replace(/[#*`]+/g, (m) => ' '.repeat(m.length));
}

function rankSystemVoicesForTarget(voices, targetLocale) {
  const targetLower = (targetLocale || '').toLowerCase().replace('_', '-');
  const targetBase = targetLower.split('-')[0];
  return [...voices].sort((a, b) => {
    const rank = (v) => {
      const n = (v.name || '').toLowerCase();
      const vLang = (v.lang || '').toLowerCase().replace('_', '-');
      let s = 0;
      if (vLang === targetLower) s += 140;
      else if (vLang.split('-')[0] === targetBase) s += 65;
      if (n.includes('natural')) s += 300;
      if (n.includes('neural')) s += 260;
      if (n.includes('online')) s += 220;
      if (n.includes('google')) s += 40;
      if (n.includes('microsoft')) s += 30;
      if (v.localService) s += 10;
      if (v.default) s += 5;
      return s;
    };
    return rank(b) - rank(a);
  });
}

export function bindUtteranceVoiceAndLang(utterance, voiceObj, fallbackLocale = 'en-US') {
  const targetLocale = voiceObj?.languageCode || fallbackLocale || 'en-US';
  const targetLower = targetLocale.toLowerCase().replace('_', '-');
  const targetBase = targetLower.split('-')[0];
  let rawSysVoice =
    voiceObj?.engine === 'system' && voiceObj.rawVoice ? voiceObj.rawVoice : null;

  const liveVoices =
    typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis.getVoices?.() || []
      : [];

  const matchedVoiceBasePre = (rawSysVoice?.lang || '')
    .toLowerCase()
    .replace('_', '-')
    .split('-')[0];
  if (rawSysVoice && matchedVoiceBasePre !== targetBase) {
    rawSysVoice = null;
  }

  if (!rawSysVoice && liveVoices.length > 0) {
    const matching = liveVoices.filter((v) => {
      const langNorm = (v.lang || '').toLowerCase().replace('_', '-');
      return langNorm === targetLower || langNorm.split('-')[0] === targetBase;
    });
    if (matching.length > 0) {
      rawSysVoice = rankSystemVoicesForTarget(matching, targetLocale)[0];
    }
  }

  // Root-cause guard: never bind a mismatched SpeechSynthesisVoice object or pass an
  // unsupported non-English utterance.lang without an installed voice (Chrome/Edge may drop onend).
  const matchedVoiceBase = (rawSysVoice?.lang || '')
    .toLowerCase()
    .replace('_', '-')
    .split('-')[0];

  if (rawSysVoice && matchedVoiceBase === targetBase) {
    utterance.voice = rawSysVoice;
    utterance.lang = rawSysVoice.lang || targetLocale;
    return { matchedNativeVoice: true, targetLocale, voice: rawSysVoice };
  }

  if (liveVoices.length > 0) {
    const isIndic = ['kn', 'hi', 'ta', 'te', 'ml', 'bn', 'gu', 'pa'].includes(targetBase);
    const fallbackPref = isIndic ? 'en-in' : 'en-us';
    const fallbackVoice =
      rankSystemVoicesForTarget(
        liveVoices.filter((v) => (v.lang || '').toLowerCase().startsWith('en')),
        fallbackPref
      )[0] ||
      liveVoices.find((v) => v.localService && v.default) ||
      liveVoices.find((v) => v.localService) ||
      liveVoices[0];

    utterance.voice = fallbackVoice;
    utterance.lang = fallbackVoice.lang || 'en-US';
    return { matchedNativeVoice: false, targetLocale, voice: fallbackVoice };
  }

  utterance.voice = null;
  utterance.lang = targetBase === 'en' ? targetLocale : 'en-US';
  return {
    matchedNativeVoice: targetBase === 'en',
    targetLocale,
    voice: null,
  };
}

function isHeadingSentence(sentence, paragraph) {
  const raw = (sentence?.text || '').trim();
  if (!raw) return false;
  if (/^#{1,6}\s+/.test(raw)) return true;
  if (
    paragraph &&
    paragraph.sentenceIndices?.length === 1 &&
    !paragraph.isTable &&
    raw.length <= 85 &&
    !/[.!?।]$/.test(raw) &&
    raw.split(/\s+/).length <= 12
  ) {
    return true;
  }
  return false;
}

export function getSkimmableSentenceSet(sentences = [], paragraphs = [], skimMode = 'full', flaggedSentences = []) {
  if (!skimMode || skimMode === 'full') return null;

  if (skimMode === 'flagged') {
    const flagged = new Set(Array.isArray(flaggedSentences) ? flaggedSentences : []);
    return flagged;
  }

  const paraMap = new Map();
  for (const p of paragraphs || []) {
    paraMap.set(p.index, p);
  }

  const result = new Set();
  if (skimMode === 'headings') {
    for (const s of sentences) {
      if (s?.tableMeta?.isSeparator) continue;
      if (isHeadingSentence(s, paraMap.get(s.paragraphIndex))) {
        result.add(s.index);
      }
    }
    // Graceful fallback to paragraph openings if document lacks explicit headings
    if (result.size === 0) {
      for (const p of paragraphs || []) {
        const firstIdx = p.sentenceIndices?.find((idx) => !sentences[idx]?.tableMeta?.isSeparator);
        if (typeof firstIdx === 'number') result.add(firstIdx);
      }
    }
    return result;
  }

  if (skimMode === 'topics') {
    for (const p of paragraphs || []) {
      const firstIdx = p.sentenceIndices?.find((idx) => !sentences[idx]?.tableMeta?.isSeparator);
      if (typeof firstIdx === 'number') result.add(firstIdx);
    }
    return result;
  }

  return null;
}

function validateAudiblePcm(samples) {
  if (!samples || samples.length === 0) return false;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (!Number.isNaN(v) && Math.abs(v) > 1e-6) return true;
  }
  return false;
}

/**
 * Two-Tier Free Client-Side Synchronized Speech Engine:
 * - Tier 1 (Default): Instant Browser / OS TTS via window.speechSynthesis (30ms cancel->speak guard)
 * - Tier 2 (Optional): Client-side Piper VITS WASM via Web Worker + IndexedDB + Web Audio
 */
export function useSpeechEngine({
  documentData,
  selectedVoice,
  activeLocale = 'en-US',
  skimMode = 'full',
  flaggedSentences = [],
  rate = 1.0,
  pitch = 1.0,
  sentenceDelayMs = 300,
  normalizationSettings,
  customDictionary,
  acronymOverrides,
  onSentenceChange,
  onPiperDownloadProgress,
  onPiperStatusChange,
  onPiperCacheUpdated,
  onVoiceFallback,
  autoSwitchParagraphVoice = false,
  resolveVoiceForLocale,
  switchToSystemFallback,
}) {
  const systemSpeechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const audioContextSupported =
    typeof window !== 'undefined' &&
    Boolean(window.AudioContext || window.webkitAudioContext);

  const isSupported =
    selectedVoice?.engine === 'system'
      ? systemSpeechSupported
      : systemSpeechSupported || audioContextSupported;

  const sentences = documentData?.sentences || [];
  const paragraphs = documentData?.paragraphs || [];
  const totalSentences = sentences.length;
  const totalWords = documentData?.totalWords || 0;

  const [status, setStatus] = useState('idle'); // 'idle' | 'playing' | 'paused'
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(0);
  const [activeLocalWordIndex, setActiveLocalWordIndex] = useState(-1);
  const [speechError, setSpeechError] = useState(null);

  const utteranceRef = useRef(null);
  const delayTimerRef = useRef(null);
  const speakDelayTimerRef = useRef(null);
  const fallbackTimerRef = useRef(null);
  const chromeKeepaliveRef = useRef(null);
  const synthWatchdogRef = useRef(null);
  const sessionIdRef = useRef(0);
  const boundarySeenRef = useRef(false);
  const statusRef = useRef(status);
  const activeSentenceRef = useRef(activeSentenceIndex);
  const activeLocalWordRef = useRef(activeLocalWordIndex);
  const suppressNextVoiceRestartRef = useRef(false);
  const notifiedMissingLocalesRef = useRef(new Set());

  // Web Audio & HTMLAudio fallback refs
  const audioCtxRef = useRef(null);
  const gainNodeRef = useRef(null);
  const analyserRef = useRef(null);
  const [analyserNode, setAnalyserNode] = useState(null);
  const [isSystemSpeechActive, setIsSystemSpeechActive] = useState(false);
  const audioSourceRef = useRef(null);
  const htmlAudioRef = useRef(null);
  const htmlAudioUrlRef = useRef(null);
  const activeAudioBufferRef = useRef(null);
  const activeSamplesRef = useRef(null);
  const activeAudioMetaRef = useRef(null);
  const pausedOffsetSecRef = useRef(0);
  const prefetchCacheRef = useRef(null);
  const summaryHighlightCbRef = useRef(null);

  statusRef.current = status;
  activeSentenceRef.current = activeSentenceIndex;
  activeLocalWordRef.current = activeLocalWordIndex;

  const configRef = useRef({
    sentences,
    paragraphs,
    selectedVoice,
    activeLocale,
    skimMode,
    flaggedSentences,
    rate,
    pitch,
    sentenceDelayMs,
    normalizationSettings,
    customDictionary,
    acronymOverrides,
    onSentenceChange,
    onPiperDownloadProgress,
    onPiperStatusChange,
    onPiperCacheUpdated,
    onVoiceFallback,
    autoSwitchParagraphVoice,
    resolveVoiceForLocale,
    switchToSystemFallback,
  });

  configRef.current = {
    sentences,
    paragraphs,
    selectedVoice,
    activeLocale,
    skimMode,
    flaggedSentences,
    rate,
    pitch,
    sentenceDelayMs,
    normalizationSettings,
    customDictionary,
    acronymOverrides,
    onSentenceChange,
    onPiperDownloadProgress,
    onPiperStatusChange,
    onPiperCacheUpdated,
    onVoiceFallback,
    autoSwitchParagraphVoice,
    resolveVoiceForLocale,
    switchToSystemFallback,
  };

  const findEligibleSentenceIndex = useCallback((startIdx, direction = 1, modeOverride = null) => {
    const cfg = configRef.current;
    const modeToUse = modeOverride || cfg.skimMode || 'full';
    const eligible = getSkimmableSentenceSet(
      cfg.sentences,
      cfg.paragraphs,
      modeToUse,
      cfg.flaggedSentences
    );
    let idx = startIdx;
    while (idx >= 0 && idx < cfg.sentences.length) {
      const s = cfg.sentences[idx];
      if (!s?.tableMeta?.isSeparator && (!eligible || eligible.has(idx))) {
        return idx;
      }
      idx += direction;
    }
    return -1;
  }, []);

  const ensureAudioNodes = useCallback((ctx) => {
    if (!analyserRef.current) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
      setAnalyserNode(analyser);
    }
    if (!gainNodeRef.current) {
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      gain.connect(analyserRef.current);
      gainNodeRef.current = gain;
    }
  }, []);

  const unlockAudioContext = useCallback(() => {
    if (!audioContextSupported) return null;
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
        gainNodeRef.current = null;
        analyserRef.current = null;
      }
      const ctx = audioCtxRef.current;
      ensureAudioNodes(ctx);
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(gainNodeRef.current);
      src.start(0);
      return ctx;
    } catch {
      return null;
    }
  }, [audioContextSupported, ensureAudioNodes]);

  const clearTimers = useCallback(() => {
    if (delayTimerRef.current) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (speakDelayTimerRef.current) {
      window.clearTimeout(speakDelayTimerRef.current);
      speakDelayTimerRef.current = null;
    }
    if (fallbackTimerRef.current) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (chromeKeepaliveRef.current) {
      window.clearInterval(chromeKeepaliveRef.current);
      chromeKeepaliveRef.current = null;
    }
    if (synthWatchdogRef.current) {
      window.clearTimeout(synthWatchdogRef.current);
      synthWatchdogRef.current = null;
    }
  }, []);

  const stopAudioSource = useCallback(() => {
    if (audioSourceRef.current) {
      audioSourceRef.current.onended = null;
      try {
        audioSourceRef.current.stop();
      } catch {
        // ignore
      }
      try {
        audioSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      audioSourceRef.current = null;
    }
    if (htmlAudioRef.current) {
      htmlAudioRef.current.onended = null;
      htmlAudioRef.current.onerror = null;
      try {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.src = '';
      } catch {
        // ignore
      }
      htmlAudioRef.current = null;
    }
    if (htmlAudioUrlRef.current) {
      URL.revokeObjectURL(htmlAudioUrlRef.current);
      htmlAudioUrlRef.current = null;
    }
  }, []);

  const stopSystemSpeechIfActive = useCallback(() => {
    if (!systemSpeechSupported) return;
    if (
      window.speechSynthesis.speaking ||
      window.speechSynthesis.pending ||
      window.speechSynthesis.paused
    ) {
      window.speechSynthesis.cancel();
    }
  }, [systemSpeechSupported]);

  const stopAllSpeech = useCallback(
    (resetPosition = false) => {
      sessionIdRef.current += 1;
      clearTimers();
      stopAudioSource();
      activeAudioBufferRef.current = null;
      activeSamplesRef.current = null;
      activeAudioMetaRef.current = null;
      pausedOffsetSecRef.current = 0;
      prefetchCacheRef.current = null;
      setIsGeneratingAudio(false);
      configRef.current.onPiperDownloadProgress?.(null);

      if (utteranceRef.current) {
        utteranceRef.current.onstart = null;
        utteranceRef.current.onboundary = null;
        utteranceRef.current.onend = null;
        utteranceRef.current.onerror = null;
        utteranceRef.current = null;
      }
      stopSystemSpeechIfActive();
      setIsSystemSpeechActive(false);
      setStatus('idle');
      setActiveLocalWordIndex(-1);
      if (summaryHighlightCbRef.current) {
        summaryHighlightCbRef.current({ isPlaying: false, sentenceIdx: -1, wordIdx: -1 });
        summaryHighlightCbRef.current = null;
      }
      if (resetPosition) {
        setActiveSentenceIndex(0);
      }
    },
    [clearTimers, stopAudioSource, stopSystemSpeechIfActive]
  );

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      clearTimers();
      stopAudioSource();
      stopSystemSpeechIfActive();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearTimers, stopAudioSource, stopSystemSpeechIfActive]);

  useEffect(() => {
    if (totalSentences === 0) {
      stopAllSpeech(true);
      return;
    }
    if (activeSentenceIndex >= totalSentences) {
      setActiveSentenceIndex(0);
      setActiveLocalWordIndex(-1);
    }
  }, [totalSentences, activeSentenceIndex, stopAllSpeech]);

  const getOrCreateAudioContext = useCallback(async () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is unavailable in this browser.');
    }
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
      gainNodeRef.current = null;
      analyserRef.current = null;
    }
    const ctx = audioCtxRef.current;
    ensureAudioNodes(ctx);
    if (ctx.state === 'suspended') {
      await Promise.race([
        ctx.resume(),
        new Promise((resolve) => window.setTimeout(resolve, 400)),
      ]).catch(() => {});
    }
    return ctx;
  }, [ensureAudioNodes]);

  const buildSentenceSlice = useCallback((sentenceIdx, startLocalWordIdx = 0) => {
    const cfg = configRef.current;
    let targetIdx = Math.max(0, sentenceIdx);
    let built = null;

    while (targetIdx < cfg.sentences.length) {
      const candidate = cfg.sentences[targetIdx];
      const candidateBuilt = buildNormalizedSentenceSpeech(
        candidate,
        cfg.normalizationSettings,
        cfg.customDictionary,
        cfg.acronymOverrides
      );
      if (candidateBuilt.speechText.trim().length > 0) {
        built = candidateBuilt;
        break;
      }
      targetIdx++;
    }

    if (targetIdx >= cfg.sentences.length || !built) {
      return null;
    }

    let speechToSpeak = built.speechText;
    let activeSpans = built.spans;
    let initialWordIdx = activeSpans[0]?.localWordIndex ?? 0;

    if (startLocalWordIdx > 0 && built.spans.length > 0) {
      const startSpan = built.spans.find((sp) => sp.localWordIndex >= startLocalWordIdx);
      if (startSpan) {
        speechToSpeak = built.speechText.slice(startSpan.start);
        activeSpans = built.spans
          .filter((sp) => sp.start >= startSpan.start)
          .map((sp) => ({
            ...sp,
            start: sp.start - startSpan.start,
            end: sp.end - startSpan.start,
          }));
        initialWordIdx = startSpan.localWordIndex;
      }
    }

    return { targetIdx, speechToSpeak, activeSpans, initialWordIdx };
  }, []);

  const resolveSentenceVoice = useCallback((sentenceIdx) => {
    const cfg = configRef.current;
    const baseVoice = cfg.selectedVoice;
    const baseLocale = baseVoice?.languageCode || cfg.activeLocale || 'en-US';

    if (!cfg.autoSwitchParagraphVoice || !cfg.resolveVoiceForLocale) {
      return { voiceObj: baseVoice, sentenceLocale: baseLocale, detectedLabel: '' };
    }
    const sentence = cfg.sentences?.[sentenceIdx];
    if (!sentence) {
      return { voiceObj: baseVoice, sentenceLocale: baseLocale, detectedLabel: '' };
    }
    const para = cfg.paragraphs?.find((p) => p.index === sentence.paragraphIndex);
    const detected = detectSentenceScript(sentence.text, para?.rawText || '');
    if (!detected) {
      return { voiceObj: baseVoice, sentenceLocale: baseLocale, detectedLabel: '' };
    }

    const detectedBase = (detected.locale || '').toLowerCase().replace('_', '-').split('-')[0];
    const baseLang = baseLocale.toLowerCase().replace('_', '-').split('-')[0];

    if (detected.confidence >= 0.72 && detectedBase && detectedBase !== baseLang) {
      const resolved = cfg.resolveVoiceForLocale(detected.locale, detected.label);
      if (resolved?.voice && !resolved.missingNativeVoice) {
        return {
          voiceObj: resolved.voice,
          sentenceLocale: resolved.voice.languageCode || detected.locale,
          detectedLabel: detected.label || '',
        };
      }
      // Never force an unrelated primary voice (e.g. English) onto another script's sentence
      return {
        voiceObj: null,
        sentenceLocale: detected.locale,
        detectedLabel: detected.label || '',
      };
    }

    return {
      voiceObj: baseVoice,
      sentenceLocale: baseLocale,
      detectedLabel: detected.label || '',
    };
  }, []);

  const speakViaSystemBrowser = useCallback(
    ({
      speechToSpeak,
      activeSpans,
      targetIdx,
      voiceObj,
      targetLocaleOverride,
      detectedLabel,
      mySession,
      speakNextFn,
    }) => {
      if (!systemSpeechSupported) {
        setIsGeneratingAudio(false);
        setStatus('idle');
        setSpeechError('Web Speech API (window.speechSynthesis) is not supported in this browser.');
        return;
      }

      const cleanedSpeech = sanitizeSpeechTextPreservingOffsets(speechToSpeak);
      if (!cleanedSpeech.trim()) {
        setIsGeneratingAudio(false);
        const nextIdx = findEligibleSentenceIndex(targetIdx + 1, 1);
        if (nextIdx >= 0 && nextIdx < configRef.current.sentences.length) {
          speakNextFn(nextIdx, 0);
        } else {
          setIsSystemSpeechActive(false);
          setStatus('idle');
          setActiveLocalWordIndex(-1);
        }
        return;
      }

      setIsSystemSpeechActive(true);
      const effectiveTargetLocale = targetLocaleOverride || configRef.current.activeLocale;
      const utterance = new SpeechSynthesisUtterance(cleanedSpeech);
      const binding = bindUtteranceVoiceAndLang(utterance, voiceObj, effectiveTargetLocale);

      if (!binding.matchedNativeVoice) {
        const missingBase = (effectiveTargetLocale || '').toLowerCase().split('-')[0];
        if (missingBase && !notifiedMissingLocalesRef.current.has(missingBase)) {
          notifiedMissingLocalesRef.current.add(missingBase);
          const friendly =
            detectedLabel ||
            (missingBase === 'kn'
              ? 'Kannada'
              : missingBase === 'hi'
                ? 'Hindi'
                : missingBase === 'ta'
                  ? 'Tamil'
                  : missingBase === 'te'
                    ? 'Telugu'
                    : effectiveTargetLocale);
          configRef.current.onVoiceFallback?.(
            `${friendly} OS speech pack not installed in this browser — using fallback voice`
          );
        }
      }

      utterance.rate = configRef.current.rate;
      utterance.pitch = configRef.current.pitch;
      utterance.volume = 1.0;

      utteranceRef.current = utterance;
      boundarySeenRef.current = false;
      let started = false;
      let startedAt = 0;
      let silentTicks = 0;
      let settled = false;

      const charsPerSec = 14.5 * Math.max(0.5, configRef.current.rate);
      const estimatedDurationMs = Math.max(450, (cleanedSpeech.length / charsPerSec) * 1000);
      let activeElapsedMs = 0;
      let lastTickAt = Date.now();

      const clearWatchdog = () => {
        if (synthWatchdogRef.current) {
          window.clearTimeout(synthWatchdogRef.current);
          synthWatchdogRef.current = null;
        }
      };

      const advanceToNextSentence = (reasonMsg = null) => {
        if (settled || sessionIdRef.current !== mySession) return;
        settled = true;
        clearTimers();
        setIsGeneratingAudio(false);
        if (reasonMsg) {
          configRef.current.onVoiceFallback?.(reasonMsg);
        }

        const nextIdx = findEligibleSentenceIndex(targetIdx + 1, 1);
        if (nextIdx < 0 || nextIdx >= configRef.current.sentences.length) {
          setIsSystemSpeechActive(false);
          setStatus('idle');
          setActiveLocalWordIndex(-1);
          return;
        }

        const delay = configRef.current.sentenceDelayMs || 0;
        if (delay > 0) {
          delayTimerRef.current = window.setTimeout(() => {
            if (sessionIdRef.current !== mySession || statusRef.current !== 'playing') return;
            speakNextFn(nextIdx, 0);
          }, delay);
        } else {
          speakNextFn(nextIdx, 0);
        }
      };

      const startFallbackTimer = () => {
        if (fallbackTimerRef.current) {
          window.clearInterval(fallbackTimerRef.current);
        }
        lastTickAt = Date.now();
        fallbackTimerRef.current = window.setInterval(() => {
          if (settled || sessionIdRef.current !== mySession) {
            clearTimers();
            return;
          }
          if (statusRef.current !== 'playing') {
            lastTickAt = Date.now();
            return;
          }

          // Detect silent Chromium/Edge onend drop cleanly once speaking stops after onstart
          if (started && !window.speechSynthesis.paused) {
            const synthBusy =
              Boolean(window.speechSynthesis.speaking) || Boolean(window.speechSynthesis.pending);
            if (!synthBusy && Date.now() - startedAt > 500) {
              silentTicks += 1;
              if (silentTicks >= 6) {
                advanceToNextSentence();
                return;
              }
            } else {
              silentTicks = 0;
            }
            if (Date.now() - startedAt > estimatedDurationMs + 5000 && !synthBusy) {
              advanceToNextSentence();
              return;
            }
          }

          if (boundarySeenRef.current || activeSpans.length === 0) {
            return;
          }
          const now = Date.now();
          activeElapsedMs += now - lastTickAt;
          lastTickAt = now;

          const ratio = Math.min(0.98, activeElapsedMs / estimatedDurationMs);
          const estCharIndex = Math.floor(ratio * cleanedSpeech.length);
          const matchedSpan = resolveWordFromCharIndex(activeSpans, estCharIndex);
          if (matchedSpan) {
            setActiveLocalWordIndex(matchedSpan.localWordIndex);
          }
        }, 85);
      };

      const attachHandlers = (utt) => {
        utt.onstart = () => {
          if (settled || sessionIdRef.current !== mySession) return;
          if (!started) {
            started = true;
            startedAt = Date.now();
          }
          silentTicks = 0;
          clearWatchdog();
          setIsGeneratingAudio(false);
          setStatus('playing');
          startFallbackTimer();
          if (chromeKeepaliveRef.current) {
            window.clearInterval(chromeKeepaliveRef.current);
          }
          chromeKeepaliveRef.current = window.setInterval(() => {
            if (
              sessionIdRef.current === mySession &&
              statusRef.current === 'playing' &&
              window.speechSynthesis.speaking &&
              !window.speechSynthesis.paused
            ) {
              window.speechSynthesis.pause();
              window.speechSynthesis.resume();
            }
          }, 10000);
        };

        utt.onboundary = (event) => {
          if (settled || sessionIdRef.current !== mySession) return;
          if (!started) {
            started = true;
            startedAt = Date.now();
            clearWatchdog();
            setIsGeneratingAudio(false);
            setStatus('playing');
          }
          silentTicks = 0;
          if (typeof event.charIndex === 'number') {
            boundarySeenRef.current = true;
            const matchedSpan = resolveWordFromCharIndex(activeSpans, event.charIndex);
            if (matchedSpan) {
              setActiveLocalWordIndex(matchedSpan.localWordIndex);
            }
          }
        };

        utt.onend = () => {
          advanceToNextSentence();
        };

        utt.onerror = (event) => {
          if (settled || sessionIdRef.current !== mySession) return;
          if (event.error === 'interrupted' || event.error === 'canceled') {
            return;
          }
          advanceToNextSentence(
            `Skipped unavailable speech segment (${event.error || 'synthesis error'}) — continuing playback.`
          );
        };
      };

      attachHandlers(utterance);

      const triggerLocalVoiceFallback = () => {
        if (settled || sessionIdRef.current !== mySession || started) return;
        window.speechSynthesis.cancel();
        setIsGeneratingAudio(false);

        const rawVoices = window.speechSynthesis.getVoices?.() || [];
        const localFallback =
          rawVoices.find((v) => v.localService && v.default) ||
          rawVoices.find((v) => v.localService) ||
          rawVoices[0] ||
          null;

        if (localFallback && localFallback !== utterance.voice) {
          const retryUtt = new SpeechSynthesisUtterance(cleanedSpeech);
          retryUtt.voice = localFallback;
          retryUtt.lang = localFallback.lang || 'en-US';
          retryUtt.rate = configRef.current.rate;
          retryUtt.pitch = configRef.current.pitch;
          retryUtt.volume = 1.0;
          utteranceRef.current = retryUtt;
          attachHandlers(retryUtt);

          configRef.current.onVoiceFallback?.(
            'Voice timed out — switched to default Browser/OS voice.'
          );

          speakDelayTimerRef.current = window.setTimeout(() => {
            if (settled || sessionIdRef.current !== mySession) return;
            window.speechSynthesis.speak(retryUtt);
            synthWatchdogRef.current = window.setTimeout(() => {
              if (settled || sessionIdRef.current !== mySession || started) return;
              window.speechSynthesis.cancel();
              advanceToNextSentence('Fallback voice timed out — advancing to next sentence.');
            }, 2500);
          }, 50);
          return;
        }

        advanceToNextSentence('Browser voice did not start within 3s — advancing to next sentence.');
      };

      const dispatchSpeak = () => {
        if (settled || sessionIdRef.current !== mySession) return;
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        clearWatchdog();
        synthWatchdogRef.current = window.setTimeout(
          triggerLocalVoiceFallback,
          SYSTEM_START_WATCHDOG_MS
        );
        window.speechSynthesis.speak(utterance);
        startFallbackTimer();
      };

      // Always cancel stale queued utterances and wait 50ms so Chromium never drops or wedges speak()
      window.speechSynthesis.cancel();
      speakDelayTimerRef.current = window.setTimeout(dispatchSpeak, 50);
    },
    [clearTimers, findEligibleSentenceIndex, systemSpeechSupported]
  );

  const playPiperBufferFromOffset = useCallback(
    async (audioBuffer, rawSampleData, meta, offsetSec, mySession, speakNextFn) => {
      if (sessionIdRef.current !== mySession) return;
      const cfg = configRef.current;
      const ctx = await getOrCreateAudioContext();
      if (sessionIdRef.current !== mySession) return;

      stopAudioSource();
      clearTimers();

      const safeOffset = Math.max(0, Math.min(offsetSec, Math.max(0, audioBuffer.duration - 0.02)));

      const updateHighlightForElapsedSec = (elapsedSec) => {
        if (!meta.activeSpans.length || audioBuffer.duration <= 0) return;
        const ratio = Math.min(0.995, elapsedSec / audioBuffer.duration);
        const charIdx = Math.floor(ratio * meta.speechToSpeak.length);
        const matched = resolveWordFromCharIndex(meta.activeSpans, charIdx);
        if (matched) {
          setActiveLocalWordIndex(matched.localWordIndex);
        }
      };

      const scheduleNextSentence = () => {
        if (sessionIdRef.current !== mySession) return;
        if (statusRef.current !== 'playing') return;
        clearTimers();
        pausedOffsetSecRef.current = 0;

        const nextIdx = findEligibleSentenceIndex(meta.targetIdx + 1, 1);
        if (nextIdx < 0 || nextIdx >= configRef.current.sentences.length) {
          setStatus('idle');
          setActiveLocalWordIndex(-1);
          return;
        }

        const delay = configRef.current.sentenceDelayMs || 0;
        if (delay > 0) {
          delayTimerRef.current = window.setTimeout(() => {
            if (sessionIdRef.current !== mySession || statusRef.current !== 'playing') return;
            speakNextFn(nextIdx, 0);
          }, delay);
        } else {
          speakNextFn(nextIdx, 0);
        }
      };

      activeAudioBufferRef.current = audioBuffer;
      activeSamplesRef.current = rawSampleData;
      pausedOffsetSecRef.current = safeOffset;

      if (ctx.state !== 'running' && rawSampleData?.samples) {
        const wavBlob = encodePcmToWavBlob(rawSampleData.samples, rawSampleData.sampleRate);
        const url = URL.createObjectURL(wavBlob);
        const audio = new Audio(url);
        audio.volume = 1.0;
        audio.currentTime = safeOffset;
        htmlAudioRef.current = audio;
        htmlAudioUrlRef.current = url;

        activeAudioMetaRef.current = {
          ...meta,
          isHtmlAudio: true,
          startCtxTime: performance.now() / 1000 - safeOffset,
        };

        fallbackTimerRef.current = window.setInterval(() => {
          if (sessionIdRef.current !== mySession || statusRef.current !== 'playing') return;
          updateHighlightForElapsedSec(audio.currentTime || 0);
        }, 45);

        audio.onended = scheduleNextSentence;
        audio.onerror = () => {
          if (sessionIdRef.current !== mySession) return;
          setStatus('idle');
          setSpeechError('Browser blocked audio playback. Click Listen Now again.');
        };

        await audio.play().catch(() => {
          if (sessionIdRef.current !== mySession) return;
          setStatus('idle');
          setSpeechError('Audio playback was blocked by autoplay policy. Click Listen Now again.');
        });
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      if (cfg.pitch !== 1.0 && 'detune' in source) {
        source.detune.value = (cfg.pitch - 1.0) * 350;
      }
      source.connect(gainNodeRef.current || ctx.destination);

      const startCtxTime = ctx.currentTime - safeOffset;
      activeAudioMetaRef.current = {
        ...meta,
        isHtmlAudio: false,
        startCtxTime,
      };
      audioSourceRef.current = source;

      fallbackTimerRef.current = window.setInterval(() => {
        if (sessionIdRef.current !== mySession || statusRef.current !== 'playing') return;
        updateHighlightForElapsedSec(Math.max(0, ctx.currentTime - startCtxTime));
      }, 45);

      source.onended = scheduleNextSentence;
      source.start(0, safeOffset);
    },
    [clearTimers, getOrCreateAudioContext, stopAudioSource]
  );

  const speakSentenceAt = useCallback(
    async (sentenceIdx, startLocalWordIdx = 0, voiceOverride = null) => {
      const cfg = configRef.current;

      if (!cfg.sentences || cfg.sentences.length === 0) {
        stopAllSpeech(true);
        return;
      }

      const slice = buildSentenceSlice(sentenceIdx, startLocalWordIdx);
      if (!slice) {
        stopAllSpeech(false);
        setActiveSentenceIndex(Math.max(0, cfg.sentences.length - 1));
        setActiveLocalWordIndex(-1);
        return;
      }

      const { targetIdx, speechToSpeak, activeSpans, initialWordIdx } = slice;
      const { voiceObj, sentenceLocale, detectedLabel } = voiceOverride
        ? {
            voiceObj: voiceOverride,
            sentenceLocale: voiceOverride.languageCode || cfg.activeLocale,
            detectedLabel: '',
          }
        : resolveSentenceVoice(targetIdx);

      sessionIdRef.current += 1;
      const mySession = sessionIdRef.current;
      clearTimers();
      stopAudioSource();
      pausedOffsetSecRef.current = 0;

      if (utteranceRef.current) {
        utteranceRef.current.onstart = null;
        utteranceRef.current.onboundary = null;
        utteranceRef.current.onend = null;
        utteranceRef.current.onerror = null;
      }

      setSpeechError(null);
      setStatus('playing');
      setActiveSentenceIndex(targetIdx);
      setActiveLocalWordIndex(initialWordIdx);
      cfg.onSentenceChange?.(targetIdx, cfg.sentences.length);

      // Tier 2: Piper VITS WASM — strictly only when verified as cached in IndexedDB
      if (voiceObj && voiceObj.engine === 'piper') {
        if (!voiceObj.isCached) {
          // Never stall playback on un-downloaded Piper models; fall back immediately to Tier 1 OS voice
          setIsGeneratingAudio(false);
          cfg.onPiperStatusChange?.('Tier 1 · Browser Ready');
          const isPrimarySelectedVoice = voiceObj.id === cfg.selectedVoice?.id;
          let fallbackVoice = null;
          if (isPrimarySelectedVoice) {
            suppressNextVoiceRestartRef.current = true;
            fallbackVoice = cfg.switchToSystemFallback?.(voiceObj.languageCode) || null;
          }
          cfg.onVoiceFallback?.(
            'Selected Piper voice is not downloaded yet — using instant Browser/OS voice.'
          );
          speakViaSystemBrowser({
            speechToSpeak,
            activeSpans,
            targetIdx,
            voiceObj: fallbackVoice,
            targetLocaleOverride: sentenceLocale,
            detectedLabel,
            mySession,
            speakNextFn: speakSentenceAt,
          });
          return;
        }

        setIsSystemSpeechActive(false);
        stopSystemSpeechIfActive();

        try {
          if (!audioContextSupported) {
            throw new Error('Web Audio API is required for Piper WASM playback.');
          }

          const cacheKey = `${voiceObj.id}|${cfg.rate}|${targetIdx}|${speechToSpeak}`;
          let synthPromise = null;

          if (prefetchCacheRef.current?.key === cacheKey) {
            synthPromise = prefetchCacheRef.current.promise;
            prefetchCacheRef.current = null;
          } else {
            setIsGeneratingAudio(true);
            cfg.onPiperStatusChange?.('Synthesizing (Piper)...');
            synthPromise = piperTtsClient.synthesize(
              voiceObj,
              speechToSpeak,
              cfg.rate
            );
          }

          const timeoutPromise = new Promise((_, reject) => {
            synthWatchdogRef.current = window.setTimeout(() => {
              reject(new Error('Synthesis timed out after 4s'));
            }, PIPER_SYNTH_TIMEOUT_MS);
          });

          const result = await Promise.race([synthPromise, timeoutPromise]).finally(() => {
            if (synthWatchdogRef.current) {
              window.clearTimeout(synthWatchdogRef.current);
              synthWatchdogRef.current = null;
            }
          });
          if (sessionIdRef.current !== mySession) return;

          setIsGeneratingAudio(false);
          cfg.onPiperDownloadProgress?.(null);
          cfg.onPiperCacheUpdated?.();
          cfg.onPiperStatusChange?.('Tier 2 · Piper Cached');

          const samples = new Float32Array(result.samplesBuffer);
          if (!validateAudiblePcm(samples)) {
            throw new Error('Piper synthesis produced empty audio samples.');
          }

          const ctx = await getOrCreateAudioContext();
          if (sessionIdRef.current !== mySession) return;

          const audioBuffer = ctx.createBuffer(1, samples.length, result.sampleRate || 22050);
          audioBuffer.copyToChannel(samples, 0);

          // Prefetch next sentence if still using cached Piper
          const nextSlice = buildSentenceSlice(targetIdx + 1, 0);
          if (nextSlice) {
            const { voiceObj: nextVoice } = resolveSentenceVoice(nextSlice.targetIdx);
            if (nextVoice && nextVoice.engine === 'piper' && nextVoice.isCached) {
              const nextKey = `${nextVoice.id}|${cfg.rate}|${nextSlice.targetIdx}|${nextSlice.speechToSpeak}`;
              prefetchCacheRef.current = {
                key: nextKey,
                promise: piperTtsClient
                  .synthesize(nextVoice, nextSlice.speechToSpeak, cfg.rate)
                  .catch(() => null),
              };
            }
          }

          await playPiperBufferFromOffset(
            audioBuffer,
            { samples, sampleRate: result.sampleRate || 22050 },
            { targetIdx, activeSpans, speechToSpeak },
            0,
            mySession,
            speakSentenceAt
          );
          return;
        } catch (err) {
          if (sessionIdRef.current !== mySession) return;
          piperTtsClient.recycleWorker();
          prefetchCacheRef.current = null;
          setIsGeneratingAudio(false);
          cfg.onPiperDownloadProgress?.(null);
          cfg.onPiperStatusChange?.('Tier 1 · Browser Ready');

          if (systemSpeechSupported) {
            const isPrimarySelectedVoice = voiceObj?.id === cfg.selectedVoice?.id;
            let fallbackVoice = null;
            if (isPrimarySelectedVoice) {
              suppressNextVoiceRestartRef.current = true;
              fallbackVoice = cfg.switchToSystemFallback?.(voiceObj?.languageCode) || null;
            }
            cfg.onVoiceFallback?.(
              err?.message
                ? `Piper WASM fallback (${err.message}) — switched to Browser/OS voice.`
                : 'Switched to instant Browser/OS voice.'
            );
            speakViaSystemBrowser({
              speechToSpeak,
              activeSpans,
              targetIdx,
              voiceObj: fallbackVoice,
              targetLocaleOverride: sentenceLocale,
              detectedLabel,
              mySession,
              speakNextFn: speakSentenceAt,
            });
            return;
          }

          setStatus('idle');
          setActiveLocalWordIndex(-1);
          setSpeechError(err?.message || 'Piper synthesis failed.');
          return;
        }
      }

      // Tier 1: Zero-download Browser / OS Speech Synthesis (Default)
      speakViaSystemBrowser({
        speechToSpeak,
        activeSpans,
        targetIdx,
        voiceObj,
        targetLocaleOverride: sentenceLocale,
        detectedLabel,
        mySession,
        speakNextFn: speakSentenceAt,
      });
    },
    [
      audioContextSupported,
      buildSentenceSlice,
      clearTimers,
      getOrCreateAudioContext,
      playPiperBufferFromOffset,
      resolveSentenceVoice,
      speakViaSystemBrowser,
      stopAllSpeech,
      stopAudioSource,
      stopSystemSpeechIfActive,
      systemSpeechSupported,
    ]
  );

  const play = useCallback((options = {}) => {
    unlockAudioContext();
    notifiedMissingLocalesRef.current.clear();
    if (options?.skimModeOverride) {
      configRef.current.skimMode = options.skimModeOverride;
    }
    if (options?.voiceOverride) {
      configRef.current.selectedVoice = options.voiceOverride;
      suppressNextVoiceRestartRef.current = true;
    }
    const voiceObj = options?.voiceOverride || configRef.current.selectedVoice;

    if (statusRef.current === 'paused' && !options?.skimModeOverride) {
      if (voiceObj && voiceObj.engine === 'piper') {
        if (activeAudioBufferRef.current && activeAudioMetaRef.current) {
          const mySession = sessionIdRef.current;
          setStatus('playing');
          playPiperBufferFromOffset(
            activeAudioBufferRef.current,
            activeSamplesRef.current,
            activeAudioMetaRef.current,
            pausedOffsetSecRef.current,
            mySession,
            speakSentenceAt
          );
          return;
        }
      } else if (
        systemSpeechSupported &&
        window.speechSynthesis.paused &&
        window.speechSynthesis.speaking
      ) {
        window.speechSynthesis.resume();
        setStatus('playing');
        return;
      }

      speakSentenceAt(
        activeSentenceRef.current,
        Math.max(0, activeLocalWordRef.current)
      );
      return;
    }

    const baseStart =
      options?.skimModeOverride
        ? 0
        : activeSentenceRef.current >= 0 && activeSentenceRef.current < sentences.length
          ? activeSentenceRef.current
          : 0;
    let eligibleStart = findEligibleSentenceIndex(baseStart, 1, options?.skimModeOverride || null);
    if (eligibleStart < 0 && baseStart > 0) {
      eligibleStart = findEligibleSentenceIndex(0, 1, options?.skimModeOverride || null);
    }
    if (eligibleStart < 0) {
      stopAllSpeech(false);
      return;
    }
    speakSentenceAt(eligibleStart, 0, options?.voiceOverride || null);
  }, [
    findEligibleSentenceIndex,
    playPiperBufferFromOffset,
    sentences.length,
    speakSentenceAt,
    stopAllSpeech,
    systemSpeechSupported,
    unlockAudioContext,
  ]);

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    if (delayTimerRef.current) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }

    const voiceObj = configRef.current.selectedVoice;
    if (voiceObj && voiceObj.engine === 'piper' && !isSystemSpeechActive) {
      if (activeAudioMetaRef.current?.isHtmlAudio && htmlAudioRef.current) {
        pausedOffsetSecRef.current = htmlAudioRef.current.currentTime || 0;
      } else if (audioCtxRef.current && activeAudioMetaRef.current) {
        pausedOffsetSecRef.current = Math.max(
          0,
          audioCtxRef.current.currentTime - activeAudioMetaRef.current.startCtxTime
        );
      }
      if (fallbackTimerRef.current) {
        window.clearInterval(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      stopAudioSource();
      setIsGeneratingAudio(false);
    } else if (systemSpeechSupported) {
      window.speechSynthesis.pause();
    }

    setStatus('paused');
  }, [isSystemSpeechActive, stopAudioSource, systemSpeechSupported]);

  const speakCustomSnippet = useCallback(
    async (rawSnippet, options = {}) => {
      const clean = (rawSnippet || '').trim();
      if (!clean) return;
      unlockAudioContext();

      const cfg = configRef.current;
      const detected = detectTextLanguage(clean);
      const explicitLocale = options?.explicitLocale || null;
      const targetLocale =
        explicitLocale ||
        (detected.confidence >= 0.72 ? detected.locale : null) ||
        cfg.selectedVoice?.languageCode ||
        cfg.activeLocale;

      const voiceRes = cfg.resolveVoiceForLocale
        ? cfg.resolveVoiceForLocale(targetLocale, detected.label)
        : null;

      // When explicitLocale is supplied, never fall back to a voice from a different language (e.g. main Spanish doc voice)
      const explicitBase = targetLocale?.toLowerCase().replace('_', '-').split('-')[0];
      const currentVoiceBase = cfg.selectedVoice?.languageCode
        ?.toLowerCase()
        .replace('_', '-')
        .split('-')[0];
      const voiceObj = explicitLocale
        ? voiceRes?.voice || null
        : (cfg.autoSwitchParagraphVoice && voiceRes?.voice) ||
          (currentVoiceBase === explicitBase ? cfg.selectedVoice : voiceRes?.voice) ||
          cfg.selectedVoice;

      const parsedSnippet = tokenizeDocument(clean);
      const spokenText = parsedSnippet.sentences
        .map(
          (s) =>
            buildNormalizedSentenceSpeech(
              s,
              cfg.normalizationSettings,
              cfg.customDictionary,
              cfg.acronymOverrides
            ).speechText
        )
        .filter(Boolean)
        .join(' ');

      if (!spokenText.trim()) return;

      sessionIdRef.current += 1;
      const mySession = sessionIdRef.current;
      clearTimers();
      stopAudioSource();
      stopSystemSpeechIfActive();
      pausedOffsetSecRef.current = 0;

      setSpeechError(null);
      setStatus('playing');

      if (voiceObj && voiceObj.engine === 'piper' && voiceObj.isCached) {
        setIsSystemSpeechActive(false);
        try {
          setIsGeneratingAudio(true);
          const timeoutPromise = new Promise((_, reject) => {
            synthWatchdogRef.current = window.setTimeout(() => {
              reject(new Error('Synthesis timed out after 4s'));
            }, PIPER_SYNTH_TIMEOUT_MS);
          });
          const result = await Promise.race([
            piperTtsClient.synthesize(voiceObj, spokenText, cfg.rate),
            timeoutPromise,
          ]).finally(() => {
            if (synthWatchdogRef.current) {
              window.clearTimeout(synthWatchdogRef.current);
              synthWatchdogRef.current = null;
            }
          });
          if (sessionIdRef.current !== mySession) return;
          setIsGeneratingAudio(false);
          cfg.onPiperCacheUpdated?.();

          const samples = new Float32Array(result.samplesBuffer);
          if (!validateAudiblePcm(samples)) {
            setStatus('idle');
            return;
          }

          const ctx = await getOrCreateAudioContext();
          if (sessionIdRef.current !== mySession) return;

          const audioBuffer = ctx.createBuffer(1, samples.length, result.sampleRate || 22050);
          audioBuffer.copyToChannel(samples, 0);

          const src = ctx.createBufferSource();
          src.buffer = audioBuffer;
          if (cfg.pitch !== 1.0 && 'detune' in src) {
            src.detune.value = (cfg.pitch - 1.0) * 350;
          }
          src.connect(gainNodeRef.current || ctx.destination);
          audioSourceRef.current = src;
          src.onended = () => {
            if (sessionIdRef.current === mySession) {
              setStatus('idle');
            }
          };
          src.start(0);
          return;
        } catch (err) {
          if (sessionIdRef.current !== mySession) return;
          piperTtsClient.recycleWorker();
          setIsGeneratingAudio(false);
          if (!systemSpeechSupported) {
            setStatus('idle');
            setSpeechError(err?.message || 'Unable to speak selected text.');
            return;
          }
        }
      }

      if (!systemSpeechSupported) {
        setIsGeneratingAudio(false);
        setStatus('idle');
        return;
      }

      const cleanedSnippetSpeech = sanitizeSpeechTextPreservingOffsets(spokenText);
      if (!cleanedSnippetSpeech.trim()) {
        setIsGeneratingAudio(false);
        setStatus('idle');
        return;
      }

      setIsSystemSpeechActive(true);
      const utterance = new SpeechSynthesisUtterance(cleanedSnippetSpeech);
      const fallbackLocale =
        explicitLocale ||
        (detected.confidence >= 0.72 ? detected.locale : null) ||
        voiceObj?.languageCode ||
        cfg.activeLocale;
      bindUtteranceVoiceAndLang(utterance, voiceObj, fallbackLocale);
      utterance.rate = cfg.rate;
      utterance.pitch = cfg.pitch;
      utterance.volume = 1.0;
      utterance.onstart = () => {
        if (sessionIdRef.current !== mySession) return;
        if (synthWatchdogRef.current) {
          window.clearTimeout(synthWatchdogRef.current);
          synthWatchdogRef.current = null;
        }
        setIsGeneratingAudio(false);
        setStatus('playing');
      };
      utterance.onend = () => {
        if (sessionIdRef.current === mySession) {
          if (synthWatchdogRef.current) {
            window.clearTimeout(synthWatchdogRef.current);
            synthWatchdogRef.current = null;
          }
          setIsGeneratingAudio(false);
          setIsSystemSpeechActive(false);
          setStatus('idle');
        }
      };
      utterance.onerror = (ev) => {
        if (ev?.error === 'interrupted' || ev?.error === 'canceled') return;
        if (sessionIdRef.current === mySession) {
          if (synthWatchdogRef.current) {
            window.clearTimeout(synthWatchdogRef.current);
            synthWatchdogRef.current = null;
          }
          setIsGeneratingAudio(false);
          setIsSystemSpeechActive(false);
          setStatus('idle');
        }
      };

      window.speechSynthesis.cancel();
      speakDelayTimerRef.current = window.setTimeout(() => {
        if (sessionIdRef.current !== mySession) return;
        synthWatchdogRef.current = window.setTimeout(() => {
          if (sessionIdRef.current !== mySession) return;
          window.speechSynthesis.cancel();
          setIsGeneratingAudio(false);
          setIsSystemSpeechActive(false);
          setStatus('idle');
        }, SYSTEM_START_WATCHDOG_MS);
        window.speechSynthesis.speak(utterance);
      }, 50);
    },
    [
      clearTimers,
      getOrCreateAudioContext,
      stopAudioSource,
      stopSystemSpeechIfActive,
      systemSpeechSupported,
      unlockAudioContext,
    ]
  );

  /**
   * Reads a generated or translated summary aloud using an explicit target-language voice
   * resolved via `resolveVoiceForLocale` (cached Piper WASM first, then live OS voices),
   * while driving synchronized sentence & word highlighting inside the Summary modal.
   */
  const readSummaryAloud = useCallback(
    async ({ summaryText, targetLocale = 'en-US', onHighlight }) => {
      const clean = (summaryText || '').trim();
      if (!clean) return;
      unlockAudioContext();

      const cfg = configRef.current;
      const parsedSummary = tokenizeDocument(clean);
      const sumSentences = parsedSummary.sentences || [];
      if (!sumSentences.length) return;

      sessionIdRef.current += 1;
      const mySession = sessionIdRef.current;
      clearTimers();
      stopAudioSource();
      stopSystemSpeechIfActive();
      pausedOffsetSecRef.current = 0;

      summaryHighlightCbRef.current = typeof onHighlight === 'function' ? onHighlight : null;
      setSpeechError(null);
      setStatus('playing');

      // Resolve voice strictly for the summary's explicit target locale
      const resolved = cfg.resolveVoiceForLocale?.(targetLocale) || null;
      const voiceObj = resolved?.voice || null;

      const speakSumSentenceAt = async (idx) => {
        if (sessionIdRef.current !== mySession) return;
        if (idx >= sumSentences.length) {
          setIsSystemSpeechActive(false);
          setStatus('idle');
          summaryHighlightCbRef.current?.({ isPlaying: false, sentenceIdx: -1, wordIdx: -1 });
          summaryHighlightCbRef.current = null;
          return;
        }

        const sentence = sumSentences[idx];
        const spokenRaw = sanitizeSpeechTextPreservingOffsets(sentence.text || '')
          .replace(/^[-*•]\s+/, '')
          .trim();
        const wordTokens = (sentence.tokens || []).filter((t) => t.type !== 'space');
        const firstWordIdx = wordTokens.length > 0 ? wordTokens[0].localWordIndex : -1;

        summaryHighlightCbRef.current?.({
          isPlaying: true,
          sentenceIdx: idx,
          wordIdx: firstWordIdx,
        });

        if (!spokenRaw) {
          speakSumSentenceAt(idx + 1);
          return;
        }

        // Branch 1: Cached Piper WASM voice matching targetLocale
        if (voiceObj && voiceObj.engine === 'piper' && voiceObj.isCached) {
          setIsSystemSpeechActive(false);
          try {
            setIsGeneratingAudio(true);
            const timeoutPromise = new Promise((_, reject) => {
              synthWatchdogRef.current = window.setTimeout(() => {
                reject(new Error('Synthesis timed out after 4s'));
              }, PIPER_SYNTH_TIMEOUT_MS);
            });
            const res = await Promise.race([
              piperTtsClient.synthesize(voiceObj, spokenRaw, cfg.rate),
              timeoutPromise,
            ]).finally(() => {
              if (synthWatchdogRef.current) {
                window.clearTimeout(synthWatchdogRef.current);
                synthWatchdogRef.current = null;
              }
            });
            if (sessionIdRef.current !== mySession) return;
            setIsGeneratingAudio(false);

            const samples = new Float32Array(res.samplesBuffer);
            if (validateAudiblePcm(samples)) {
              const ctx = await getOrCreateAudioContext();
              if (sessionIdRef.current !== mySession) return;

              const buf = ctx.createBuffer(1, samples.length, res.sampleRate || 22050);
              buf.copyToChannel(samples, 0);

              const src = ctx.createBufferSource();
              src.buffer = buf;
              if (cfg.pitch !== 1.0 && 'detune' in src) {
                src.detune.value = (cfg.pitch - 1.0) * 350;
              }
              src.connect(gainNodeRef.current || ctx.destination);
              audioSourceRef.current = src;

              const startT = ctx.currentTime;
              const dur = Math.max(0.2, buf.duration);
              if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
              fallbackTimerRef.current = window.setInterval(() => {
                if (sessionIdRef.current !== mySession || !wordTokens.length) return;
                const ratio = Math.min(0.99, Math.max(0, (ctx.currentTime - startT) / dur));
                const wPos = Math.min(
                  wordTokens.length - 1,
                  Math.floor(ratio * wordTokens.length)
                );
                summaryHighlightCbRef.current?.({
                  isPlaying: true,
                  sentenceIdx: idx,
                  wordIdx: wordTokens[wPos].localWordIndex,
                });
              }, 55);

              src.onended = () => {
                if (sessionIdRef.current !== mySession) return;
                if (fallbackTimerRef.current) {
                  window.clearInterval(fallbackTimerRef.current);
                  fallbackTimerRef.current = null;
                }
                speakSumSentenceAt(idx + 1);
              };
              src.start(0);
              return;
            }
          } catch {
            if (sessionIdRef.current !== mySession) return;
            piperTtsClient.recycleWorker();
            setIsGeneratingAudio(false);
          }
        }

        // Branch 2: Browser OS Speech Synthesis explicitly bound to targetLocale
        if (!systemSpeechSupported) {
          setStatus('idle');
          summaryHighlightCbRef.current?.({ isPlaying: false, sentenceIdx: -1, wordIdx: -1 });
          summaryHighlightCbRef.current = null;
          return;
        }

        setIsSystemSpeechActive(true);
        const utterance = new SpeechSynthesisUtterance(spokenRaw);
        bindUtteranceVoiceAndLang(utterance, voiceObj, targetLocale);
        utterance.rate = cfg.rate;
        utterance.pitch = cfg.pitch;
        utterance.volume = 1.0;

        let boundarySeen = false;
        const estMs = Math.max(500, (spokenRaw.length / (14.5 * Math.max(0.5, cfg.rate))) * 1000);
        const startT = Date.now();

        if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
        fallbackTimerRef.current = window.setInterval(() => {
          if (sessionIdRef.current !== mySession || boundarySeen || !wordTokens.length) return;
          const ratio = Math.min(0.98, (Date.now() - startT) / estMs);
          const wPos = Math.min(wordTokens.length - 1, Math.floor(ratio * wordTokens.length));
          summaryHighlightCbRef.current?.({
            isPlaying: true,
            sentenceIdx: idx,
            wordIdx: wordTokens[wPos].localWordIndex,
          });
        }, 85);

        utterance.onboundary = (ev) => {
          if (sessionIdRef.current !== mySession || typeof ev.charIndex !== 'number') return;
          boundarySeen = true;
          let acc = 0;
          for (const wt of wordTokens) {
            acc += wt.text.length + 1;
            if (acc >= ev.charIndex) {
              summaryHighlightCbRef.current?.({
                isPlaying: true,
                sentenceIdx: idx,
                wordIdx: wt.localWordIndex,
              });
              break;
            }
          }
        };

        utterance.onstart = () => {
          if (sessionIdRef.current !== mySession) return;
          if (synthWatchdogRef.current) {
            window.clearTimeout(synthWatchdogRef.current);
            synthWatchdogRef.current = null;
          }
          setIsGeneratingAudio(false);
          setStatus('playing');
        };

        utterance.onend = () => {
          if (sessionIdRef.current !== mySession) return;
          if (synthWatchdogRef.current) {
            window.clearTimeout(synthWatchdogRef.current);
            synthWatchdogRef.current = null;
          }
          if (fallbackTimerRef.current) {
            window.clearInterval(fallbackTimerRef.current);
            fallbackTimerRef.current = null;
          }
          delayTimerRef.current = window.setTimeout(() => {
            if (sessionIdRef.current === mySession) {
              speakSumSentenceAt(idx + 1);
            }
          }, 180);
        };

        utterance.onerror = (ev) => {
          if (ev?.error === 'interrupted' || ev?.error === 'canceled') return;
          if (sessionIdRef.current === mySession) {
            if (synthWatchdogRef.current) {
              window.clearTimeout(synthWatchdogRef.current);
              synthWatchdogRef.current = null;
            }
            setIsGeneratingAudio(false);
            setIsSystemSpeechActive(false);
            setStatus('idle');
            summaryHighlightCbRef.current?.({ isPlaying: false, sentenceIdx: -1, wordIdx: -1 });
            summaryHighlightCbRef.current = null;
          }
        };

        window.speechSynthesis.cancel();
        speakDelayTimerRef.current = window.setTimeout(() => {
          if (sessionIdRef.current !== mySession) return;
          synthWatchdogRef.current = window.setTimeout(() => {
            if (sessionIdRef.current !== mySession) return;
            window.speechSynthesis.cancel();
            setIsGeneratingAudio(false);
            setIsSystemSpeechActive(false);
            setStatus('idle');
          }, SYSTEM_START_WATCHDOG_MS);
          window.speechSynthesis.speak(utterance);
        }, 50);
      };

      speakSumSentenceAt(0);
    },
    [
      clearTimers,
      getOrCreateAudioContext,
      stopAudioSource,
      stopSystemSpeechIfActive,
      systemSpeechSupported,
      unlockAudioContext,
    ]
  );

  const togglePlayPause = useCallback(() => {
    if (statusRef.current === 'playing') {
      pause();
    } else {
      unlockAudioContext();
      play();
    }
  }, [pause, play, unlockAudioContext]);

  const stop = useCallback(() => {
    stopAllSpeech(true);
    configRef.current.onSentenceChange?.(0, sentences.length);
  }, [sentences.length, stopAllSpeech]);

  const jumpToSentence = useCallback(
    (sentenceIdx, autoPlay = true) => {
      if (sentences.length === 0) return;
      if (autoPlay || statusRef.current === 'playing') {
        unlockAudioContext();
      }
      const clamped = Math.max(0, Math.min(sentences.length - 1, sentenceIdx));
      if (autoPlay || statusRef.current === 'playing') {
        speakSentenceAt(clamped, 0);
      } else {
        stopAllSpeech(false);
        setActiveSentenceIndex(clamped);
        setActiveLocalWordIndex(-1);
        configRef.current.onSentenceChange?.(clamped, sentences.length);
      }
    },
    [sentences.length, speakSentenceAt, stopAllSpeech, unlockAudioContext]
  );

  const jumpToWord = useCallback(
    (sentenceIdx, localWordIdx = 0) => {
      if (sentences.length === 0) return;
      unlockAudioContext();
      const clamped = Math.max(0, Math.min(sentences.length - 1, sentenceIdx));
      speakSentenceAt(clamped, Math.max(0, localWordIdx));
    },
    [sentences.length, speakSentenceAt, unlockAudioContext]
  );

  const prevSentence = useCallback(() => {
    if (sentences.length === 0) return;
    const target = findEligibleSentenceIndex(Math.max(0, activeSentenceRef.current - 1), -1);
    if (target >= 0) {
      jumpToSentence(target, statusRef.current === 'playing');
    }
  }, [findEligibleSentenceIndex, jumpToSentence, sentences.length]);

  const nextSentence = useCallback(() => {
    if (sentences.length === 0) return;
    const target = findEligibleSentenceIndex(
      Math.min(sentences.length - 1, activeSentenceRef.current + 1),
      1
    );
    if (target >= 0) {
      jumpToSentence(target, statusRef.current === 'playing');
    }
  }, [findEligibleSentenceIndex, jumpToSentence, sentences.length]);

  const prevParagraph = useCallback(() => {
    if (paragraphs.length === 0 || sentences.length === 0) return;
    const currentParaIdx = sentences[activeSentenceRef.current]?.paragraphIndex ?? 0;
    const currentPara = paragraphs.find((p) => p.index === currentParaIdx);
    const firstSentenceOfCurrent = currentPara?.sentenceIndices?.[0] ?? 0;

    if (activeSentenceRef.current > firstSentenceOfCurrent) {
      jumpToSentence(firstSentenceOfCurrent, statusRef.current === 'playing');
      return;
    }

    const currArrayPos = paragraphs.findIndex((p) => p.index === currentParaIdx);
    const prevPara = paragraphs[Math.max(0, currArrayPos - 1)];
    if (prevPara?.sentenceIndices?.length) {
      jumpToSentence(prevPara.sentenceIndices[0], statusRef.current === 'playing');
    }
  }, [jumpToSentence, paragraphs, sentences]);

  const nextParagraph = useCallback(() => {
    if (paragraphs.length === 0 || sentences.length === 0) return;
    const currentParaIdx = sentences[activeSentenceRef.current]?.paragraphIndex ?? 0;
    const currArrayPos = paragraphs.findIndex((p) => p.index === currentParaIdx);
    const nextPara = paragraphs[Math.min(paragraphs.length - 1, currArrayPos + 1)];
    if (nextPara?.sentenceIndices?.length) {
      jumpToSentence(nextPara.sentenceIndices[0], statusRef.current === 'playing');
    }
  }, [jumpToSentence, paragraphs, sentences]);

  const prevAudioConfigRef = useRef({
    voiceId: selectedVoice?.id,
    rate,
    pitch,
    normalizationSettings,
    customDictionary,
  });

  useEffect(() => {
    const prev = prevAudioConfigRef.current;
    const changed =
      prev.voiceId !== selectedVoice?.id ||
      prev.rate !== rate ||
      prev.pitch !== pitch ||
      prev.normalizationSettings !== normalizationSettings ||
      prev.customDictionary !== customDictionary;

    prevAudioConfigRef.current = {
      voiceId: selectedVoice?.id,
      rate,
      pitch,
      normalizationSettings,
      customDictionary,
    };

    if (changed) {
      if (suppressNextVoiceRestartRef.current) {
        suppressNextVoiceRestartRef.current = false;
        return;
      }
      prefetchCacheRef.current = null;
      if (statusRef.current === 'playing') {
        speakSentenceAt(
          activeSentenceRef.current,
          Math.max(0, activeLocalWordRef.current)
        );
      }
    }
  }, [selectedVoice, rate, pitch, normalizationSettings, customDictionary, speakSentenceAt]);

  const telemetry = useMemo(() => {
    const activeSentence = sentences[activeSentenceIndex] || null;
    const activeParagraphIndex = activeSentence?.paragraphIndex ?? 0;

    let completedWords = 0;
    for (let i = 0; i < activeSentenceIndex && i < sentences.length; i++) {
      completedWords += sentences[i].words?.length || 0;
    }
    if (activeLocalWordIndex > 0) {
      completedWords += activeLocalWordIndex;
    }

    const remainingWords = Math.max(0, totalWords - completedWords);
    const wordsPerSecond = (165 / 60) * Math.max(0.5, rate);
    const remainingSentencesCount = Math.max(0, totalSentences - 1 - activeSentenceIndex);
    const remainingDelaySec = (remainingSentencesCount * (sentenceDelayMs || 0)) / 1000;
    const estimatedRemainingSeconds = Math.ceil(
      remainingWords / wordsPerSecond + remainingDelaySec
    );

    let progressPercent = 0;
    if (totalSentences > 0) {
      if (status === 'idle' && activeSentenceIndex === 0 && activeLocalWordIndex < 0) {
        progressPercent = 0;
      } else {
        const wordCountInSentence = activeSentence?.words?.length || 1;
        const withinSentence =
          activeLocalWordIndex >= 0
            ? Math.min(1, (activeLocalWordIndex + 1) / wordCountInSentence)
            : 0;
        progressPercent = Math.min(
          100,
          Math.round(((activeSentenceIndex + withinSentence) / totalSentences) * 100)
        );
      }
    }

    return {
      activeSentenceIndex,
      activeParagraphIndex,
      activeLocalWordIndex,
      currentSentenceNumber: totalSentences > 0 ? activeSentenceIndex + 1 : 0,
      totalSentences,
      totalWords,
      progressPercent,
      estimatedRemainingSeconds,
    };
  }, [
    activeLocalWordIndex,
    activeSentenceIndex,
    rate,
    sentenceDelayMs,
    sentences,
    status,
    totalSentences,
    totalWords,
  ]);

  return {
    isSupported,
    status,
    isGeneratingAudio,
    isSystemSpeechActive,
    analyserNode,
    speechError,
    setSpeechError,
    telemetry,
    play,
    pause,
    togglePlayPause,
    stop,
    jumpToSentence,
    jumpToWord,
    speakCustomSnippet,
    readSummaryAloud,
    prevSentence,
    nextSentence,
    prevParagraph,
    nextParagraph,
    stopAllSpeech,
    unlockAudioContext,
  };
}
