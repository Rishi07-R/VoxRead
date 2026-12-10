import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CURATED_PIPER_VOICES,
  loadPiperCatalog,
  formatBytes,
} from '../data/piperVoicesCatalog';
import {
  listCachedPiperModels,
  deleteCachedPiperModel,
  clearAllPiperModels,
} from '../utils/piperModelStorage';
import { piperTtsClient } from '../utils/piperTtsClient';

const PRIORITY_LANGUAGE_ORDER = [
  'en-IN',
  'en-US',
  'en-GB',
  'hi-IN',
  'kn-IN',
  'ta-IN',
  'te-IN',
  'es-ES',
  'es-MX',
  'fr-FR',
  'de-DE',
  'it-IT',
  'pt-BR',
  'zh-CN',
  'ar-JO',
  'ru-RU',
];

const FRIENDLY_LOCALE_NAMES = {
  'en-IN': 'English (India)',
  'en-US': 'English (United States)',
  'en-GB': 'English (United Kingdom)',
  'hi-IN': 'Hindi (India)',
  'kn-IN': 'Kannada (India)',
  'ta-IN': 'Tamil (India)',
  'te-IN': 'Telugu (India)',
};

const PREVIEW_SAMPLES = {
  'hi-IN': 'नमस्ते, मैं वॉक्सरीड हूँ। मैं आपके दस्तावेज़ को स्पष्ट आवाज़ में पढ़कर सुनाऊँगी।',
  'kn-IN': 'ನಮಸ್ಕಾರ, ನಾನು ವಾಕ್ಸ್‌ರೀಡ್. ನಿಮ್ಮ ಪಠ್ಯವನ್ನು ಸ್ಪಷ್ಟ ಧ್ವನಿಯಲ್ಲಿ ಓದಿ ಹೇಳುತ್ತೇನೆ.',
  'te-IN': 'నమస్కారం, నేను వోక్స్‌రీడ్. మీ పత్రాన్ని స్పష్టమైన స్వరంతో చదివి వినిపిస్తాను.',
  'ta-IN': 'வணக்கம், நான் வோக்ஸ்ரீட். உங்கள் ஆவணத்தைத் தெளிவான குரலில் வாசிப்பேன்.',
  'en-IN': 'Hello from VoxRead. Listening with synchronized highlighting helps you read effortlessly.',
  'en-GB': 'Hello from VoxRead. Listen, follow, and understand written text with clarity.',
  'en-US': 'Hello from VoxRead. Listen, follow, and understand written information aloud.',
  'es-ES': 'Hola desde VoxRead. Escucha y sigue cada palabra resaltada con claridad.',
  'fr-FR': 'Bonjour depuis VoxRead. Écoutez chaque mot surligné avec clarté.',
  'de-DE': 'Hallo von VoxRead. Hören Sie zu und verfolgen Sie jedes hervorgehobene Wort.',
  'zh-CN': '你好，欢迎使用 VoxRead。清晰聆听并同步跟随阅读每一句话。',
};

export function normalizeLangCode(rawLang = '') {
  const cleaned = rawLang.trim().replace('_', '-');
  if (!cleaned) return 'other';
  const [lang, region] = cleaned.split('-');
  if (!region) {
    const base = lang.toLowerCase();
    if (base === 'hi') return 'hi-IN';
    if (base === 'kn') return 'kn-IN';
    if (base === 'ta') return 'ta-IN';
    if (base === 'te') return 'te-IN';
    if (base === 'ml') return 'ml-IN';
    if (base === 'en') return 'en-US';
    if (base === 'es') return 'es-ES';
    if (base === 'fr') return 'fr-FR';
    if (base === 'de') return 'de-DE';
    return base;
  }
  return `${lang.toLowerCase()}-${region.toUpperCase()}`;
}

function getFriendlyLanguageLabel(code) {
  if (FRIENDLY_LOCALE_NAMES[code]) return FRIENDLY_LOCALE_NAMES[code];
  const extraFriendly = {
    'ml-IN': 'Malayalam (India)',
    'es-ES': 'Spanish',
    'fr-FR': 'French',
    'de-DE': 'German',
  };
  if (extraFriendly[code]) return extraFriendly[code];
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'language' });
    return display.of(code) || code;
  } catch {
    return code;
  }
}

export function createTargetDefaultVoice(locale, detectedLabel = '') {
  const normalizedLocale = normalizeLangCode(locale || 'en-US');
  const friendlyLabel = detectedLabel || getFriendlyLanguageLabel(normalizedLocale);
  return {
    id: `system:target-default:${normalizedLocale}`,
    tier: 1,
    voiceKey: `target-default-${normalizedLocale}`,
    engine: 'system',
    engineLabel: 'Browser Native',
    name: `Browser Default (${friendlyLabel})`,
    languageCode: normalizedLocale,
    languageLabel: friendlyLabel,
    rawVoice: null,
    isVirtualTargetDefault: true,
    isCached: true,
    qualityBadge: 'Target Lang Fallback',
    license: 'OS / Browser Built-in',
  };
}

/**
 * Ranks Browser/OS voices: voices containing "Natural", "Online", or "Neural"
 * always sort at the top of each language group.
 */
export function scoreSystemCandidate(voice, targetLocaleLower = '') {
  const name = (voice.name || '').toLowerCase();
  const langLower = (voice.languageCode || '').toLowerCase();
  let score = 0;

  if (targetLocaleLower && langLower === targetLocaleLower) {
    score += 120;
  } else if (
    targetLocaleLower &&
    langLower.split('-')[0] === targetLocaleLower.split('-')[0]
  ) {
    score += 55;
  }

  // Strictly prioritize Natural / Online / Neural browser voices at the top
  if (name.includes('natural')) score += 300;
  if (name.includes('neural')) score += 260;
  if (name.includes('online')) score += 220;

  if (name.includes('google')) score += 40;
  if (name.includes('microsoft')) score += 30;
  if (voice.rawVoice?.localService) score += 12;
  if (voice.rawVoice?.default) score += 8;

  if (name.includes('espeak') || name.includes('compact')) score -= 15;
  return score;
}

function scoreCachedPiperCandidate(voice, targetLocaleLower = '') {
  let score = 0;
  const vLower = (voice.languageCode || '').toLowerCase();
  if (vLower === targetLocaleLower) score += 100;
  else if (vLower.split('-')[0] === targetLocaleLower.split('-')[0]) score += 50;

  if (voice.quality === 'high') score += 20;
  else if (voice.quality === 'medium') score += 15;
  else if (voice.quality === 'low') score += 10;
  return score;
}

/**
 * Smart Auto-Voice Matching:
 * 1. Scan live window.speechSynthesis voices if needed + allVoices.
 * 2. Prefer an already-cached Piper voice matching the detected locale (zero new download).
 * 3. Otherwise pick the top "Natural" / "Online" / "Neural" / native Browser OS voice for target locale.
 * 4. If zero OS/cached voices exist for targetLocale, bind a virtual target-language default
 *    (`utterance.voice = null`, `utterance.lang = targetLocale`) instead of an English voice,
 *    and emit a helpful non-blocking Edge/OS banner.
 */
export function selectBestVoiceForLocale(
  allVoices,
  locale,
  detectedLabel = '',
  preferences = {}
) {
  const normalizedLocale = normalizeLangCode(locale || 'en-US');
  const targetLower = normalizedLocale.toLowerCase().replace('_', '-');
  const targetBase = targetLower.split('-')[0];
  const preferExactFirst = preferences.preferExact !== false;
  const tiers = preferExactFirst ? [true, false] : [false];

  // Supplement with live window.speechSynthesis.getVoices() in case OS voices populated after render
  let pool = Array.isArray(allVoices) ? [...allVoices] : [];
  if (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis.getVoices === 'function'
  ) {
    const live = window.speechSynthesis.getVoices() || [];
    const existingKeys = new Set(pool.map((v) => v.voiceKey));
    for (const rv of live) {
      const key = rv.voiceURI || rv.name;
      if (!existingKeys.has(key)) {
        const code = normalizeLangCode(rv.lang);
        pool.push({
          id: `system:${rv.voiceURI || `${rv.name}-${rv.lang}`}`,
          tier: 1,
          voiceKey: key,
          engine: 'system',
          engineLabel: 'Browser / OS',
          name: rv.name,
          languageCode: code,
          languageLabel: getFriendlyLanguageLabel(code),
          rawVoice: rv,
          isCached: true,
          localService: Boolean(rv.localService),
        });
      }
    }
  }

  const realPool = pool.filter((v) => !v.isVirtualTargetDefault);

  const matchLocale = (v, exactOnly) => {
    const vLower = (v.languageCode || '').toLowerCase().replace('_', '-');
    if (exactOnly) return vLower === targetLower;
    return vLower === targetLower || vLower.split('-')[0] === targetBase;
  };

  const pickBest = (candidates, scorer) => {
    if (!candidates.length) return null;
    return [...candidates].sort((a, b) => scorer(b) - scorer(a))[0];
  };

  // 1. Cached Piper VITS voice matching detected locale (unless skipPiper is requested)
  if (!preferences.skipPiper) {
    for (const exactOnly of tiers) {
      const cachedPiper = realPool.filter(
        (v) => v.engine === 'piper' && v.isCached && matchLocale(v, exactOnly)
      );
      const bestPiper = pickBest(cachedPiper, (v) =>
        scoreCachedPiperCandidate(v, targetLower)
      );
      if (bestPiper) {
        return {
          voice: bestPiper,
          localeUsed: bestPiper.languageCode,
          matched: true,
          missingNativeVoice: false,
          matchTier: 'cached-piper',
          fallbackNotice: '',
        };
      }
    }
  }

  // 2. Top "Natural" / "Online" / "Neural" / native Browser OS voice matching target locale
  for (const exactOnly of tiers) {
    const sysMatches = realPool.filter(
      (v) => v.engine === 'system' && matchLocale(v, exactOnly)
    );
    const bestSys = pickBest(sysMatches, (v) =>
      scoreSystemCandidate(v, targetLower)
    );
    if (bestSys) {
      return {
        voice: bestSys,
        localeUsed: bestSys.languageCode,
        matched: true,
        missingNativeVoice: false,
        matchTier: 'tier1-browser',
        fallbackNotice: '',
      };
    }
  }

  // 3. No native OS voice or cached Piper voice installed for target locale:
  // Fall back safely to best Indian English (for Indic scripts) or local/default Browser/OS voice
  // and notify clearly so playback starts immediately without hanging.
  const langDisplay = (detectedLabel || getFriendlyLanguageLabel(normalizedLocale)).replace(/\s*\([^)]*\)$/, '');
  const allSystemVoices = realPool.filter((v) => v.engine === 'system');
  const isIndicTarget = ['kn', 'hi', 'ta', 'te', 'ml', 'bn', 'gu', 'pa'].includes(targetBase);
  const fallbackPrefLocale = isIndicTarget ? 'en-in' : 'en-us';
  const bestDefaultSystem = pickBest(allSystemVoices, (v) =>
    scoreSystemCandidate(v, fallbackPrefLocale)
  );

  if (bestDefaultSystem) {
    return {
      voice: bestDefaultSystem,
      localeUsed: bestDefaultSystem.languageCode,
      matched: false,
      missingNativeVoice: true,
      matchTier: 'tier1-default-fallback',
      fallbackNotice: `${langDisplay} OS speech pack not installed in this browser — using fallback voice`,
    };
  }

  const virtualTargetVoice = createTargetDefaultVoice(normalizedLocale, langDisplay);
  return {
    voice: virtualTargetVoice,
    localeUsed: normalizedLocale,
    matched: false,
    missingNativeVoice: true,
    matchTier: 'tier1-target-lang-only',
    fallbackNotice: `No native ${langDisplay} voice installed in this browser—using default voice`,
  };
}

export function useVoices() {
  const speechSynthesisSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const wasmSupported = typeof WebAssembly === 'object';

  const [systemVoices, setSystemVoices] = useState([]);
  const [piperVoices, setPiperVoices] = useState(CURATED_PIPER_VOICES);
  const [cachedPiperList, setCachedPiperList] = useState([]);
  const [selectedLanguageCode, setSelectedLanguageCode] = useState('en-US');
  const [selectedVoiceId, setSelectedVoiceId] = useState('');
  const [virtualTargetVoice, setVirtualTargetVoice] = useState(null);
  const [voiceRuntimeStatus, setVoiceRuntimeStatus] = useState(
    'Tier 1 · Browser Ready'
  );
  const [downloadProgress, setDownloadProgress] = useState(null);
  const [activeDownloadKey, setActiveDownloadKey] = useState(null);
  const [modelActionError, setModelActionError] = useState('');
  const [voicePrepStatus, setVoicePrepStatus] = useState(null);
  const [isPreviewing, setIsPreviewing] = useState(false);

  const previewUtteranceRef = useRef(null);
  const previewAudioRef = useRef(null);

  const refreshCacheStats = useCallback(async () => {
    const rows = await listCachedPiperModels();
    setCachedPiperList(rows);
    return rows;
  }, []);

  useEffect(() => {
    let active = true;
    refreshCacheStats();
    loadPiperCatalog().then((catalog) => {
      if (active && Array.isArray(catalog) && catalog.length > 0) {
        setPiperVoices(catalog);
      }
    });
    return () => {
      active = false;
    };
  }, [refreshCacheStats]);

  const loadSystemVoices = useCallback(() => {
    if (!speechSynthesisSupported) return;
    const rawVoices = window.speechSynthesis.getVoices() || [];
    const seen = new Set();
    const unique = [];
    for (const v of rawVoices) {
      const key = v.voiceURI || `${v.name}-${v.lang}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(v);
      }
    }
    setSystemVoices(unique);
  }, [speechSynthesisSupported]);

  useEffect(() => {
    if (!speechSynthesisSupported) return undefined;
    loadSystemVoices();
    const handleVoicesChanged = () => loadSystemVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoicesChanged);
    const prevHandler = window.speechSynthesis.onvoiceschanged;
    window.speechSynthesis.onvoiceschanged = handleVoicesChanged;
    const retryTimer = window.setTimeout(loadSystemVoices, 350);

    return () => {
      window.clearTimeout(retryTimer);
      window.speechSynthesis.removeEventListener?.(
        'voiceschanged',
        handleVoicesChanged
      );
      if (window.speechSynthesis.onvoiceschanged === handleVoicesChanged) {
        window.speechSynthesis.onvoiceschanged = prevHandler || null;
      }
    };
  }, [speechSynthesisSupported, loadSystemVoices]);

  const cachedPiperSet = useMemo(
    () => new Set(cachedPiperList.map((m) => m.voiceId)),
    [cachedPiperList]
  );

  const allVoices = useMemo(() => {
    const systemEntries = systemVoices.map((v) => {
      const code = normalizeLangCode(v.lang);
      const nameLower = (v.name || '').toLowerCase();
      const isNatural =
        nameLower.includes('natural') ||
        nameLower.includes('neural') ||
        nameLower.includes('online');

      return {
        id: `system:${v.voiceURI || `${v.name}-${v.lang}`}`,
        tier: 1,
        voiceKey: v.voiceURI || v.name,
        engine: 'system',
        engineLabel: 'Browser / OS',
        name: v.name,
        languageCode: code,
        languageLabel: getFriendlyLanguageLabel(code),
        rawVoice: v,
        isCached: true,
        localService: Boolean(v.localService),
        qualityBadge: isNatural
          ? 'Natural / Online'
          : v.localService
            ? 'Local OS'
            : 'Browser Voice',
        license: 'OS / Browser Built-in',
      };
    });

    const piperEntries = wasmSupported
      ? piperVoices.map((v) => ({
          ...v,
          tier: 2,
          engine: 'piper',
          engineLabel: 'Neural AI (Piper)',
          isCached: cachedPiperSet.has(v.voiceKey),
        }))
      : [];

    const combined = [...systemEntries, ...piperEntries];
    if (
      virtualTargetVoice &&
      !combined.some(
        (v) =>
          (v.engine === 'system' || (v.engine === 'piper' && v.isCached)) &&
          v.languageCode.toLowerCase().split('-')[0] ===
            virtualTargetVoice.languageCode.toLowerCase().split('-')[0]
      )
    ) {
      combined.push(virtualTargetVoice);
    }

    return combined;
  }, [systemVoices, wasmSupported, piperVoices, cachedPiperSet, virtualTargetVoice]);

  const languages = useMemo(() => {
    const map = new Map();
    for (const v of allVoices) {
      const existing = map.get(v.languageCode);
      if (!existing) {
        map.set(v.languageCode, {
          code: v.languageCode,
          label: v.languageLabel,
          hasSystem: v.engine === 'system',
          hasPiper: v.engine === 'piper',
          voiceCount: 1,
        });
      } else {
        existing.voiceCount += 1;
        if (v.engine === 'system') existing.hasSystem = true;
        if (v.engine === 'piper') existing.hasPiper = true;
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const idxA = PRIORITY_LANGUAGE_ORDER.indexOf(a.code);
      const idxB = PRIORITY_LANGUAGE_ORDER.indexOf(b.code);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.label.localeCompare(b.label);
    });
  }, [allVoices]);

  const voicesForSelectedLanguage = useMemo(() => {
    const filtered = allVoices.filter(
      (v) => v.languageCode === selectedLanguageCode
    );
    return [...filtered].sort((a, b) => {
      // Tier 1 Browser/OS voices always rank first (default, 0 MB download)
      if (a.engine !== b.engine) {
        return a.engine === 'system' ? -1 : 1;
      }
      if (a.engine === 'system' && b.engine === 'system') {
        return (
          scoreSystemCandidate(b, selectedLanguageCode.toLowerCase()) -
          scoreSystemCandidate(a, selectedLanguageCode.toLowerCase())
        );
      }
      if (a.isCached !== b.isCached) {
        return a.isCached ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
  }, [allVoices, selectedLanguageCode]);

  const selectedVoice = useMemo(
    () =>
      allVoices.find((v) => v.id === selectedVoiceId) ||
      voicesForSelectedLanguage[0] ||
      allVoices.find((v) => v.engine === 'system') ||
      allVoices[0] ||
      null,
    [allVoices, selectedVoiceId, voicesForSelectedLanguage]
  );

  useEffect(() => {
    if (downloadProgress) return;
    if (!selectedVoice) {
      setVoiceRuntimeStatus(
        speechSynthesisSupported ? 'Tier 1 · Browser Ready' : 'Speech unavailable'
      );
      return;
    }
    if (selectedVoice.engine === 'system') {
      setVoiceRuntimeStatus('Tier 1 · Browser Ready');
    } else if (selectedVoice.isCached) {
      setVoiceRuntimeStatus('Tier 2 · Piper Cached');
    } else {
      setVoiceRuntimeStatus('Tier 2 · Ready to Download');
    }
  }, [selectedVoice, downloadProgress, speechSynthesisSupported]);

  useEffect(() => {
    if (allVoices.length === 0) return;
    if (!languages.some((l) => l.code === selectedLanguageCode)) {
      const preferred =
        languages.find((l) => l.code === 'en-IN') ||
        languages.find((l) => l.code === 'en-US') ||
        languages[0];
      if (preferred) setSelectedLanguageCode(preferred.code);
    }
  }, [allVoices.length, languages, selectedLanguageCode]);

  useEffect(() => {
    if (voicesForSelectedLanguage.length === 0) return;
    const stillValid = voicesForSelectedLanguage.some(
      (v) => v.id === selectedVoiceId
    );
    if (!stillValid) {
      const defaultSafeVoice =
        voicesForSelectedLanguage.find((v) => v.engine === 'system') ||
        voicesForSelectedLanguage.find((v) => v.engine === 'piper' && v.isCached);
      if (defaultSafeVoice) setSelectedVoiceId(defaultSafeVoice.id);
    }
  }, [voicesForSelectedLanguage, selectedVoiceId]);

  const selectLanguage = useCallback(
    (langCode) => {
      setSelectedLanguageCode(langCode);
      const candidates = allVoices.filter((v) => v.languageCode === langCode);
      if (candidates.length > 0) {
        const systemBest = candidates
          .filter((v) => v.engine === 'system')
          .sort(
            (a, b) =>
              scoreSystemCandidate(b, langCode.toLowerCase()) -
              scoreSystemCandidate(a, langCode.toLowerCase())
          )[0];

        const cachedPiper = candidates.find(
          (v) => v.engine === 'piper' && v.isCached
        );
        const preferred =
          cachedPiper ||
          systemBest ||
          candidates.find((v) => v.engine === 'system');
        if (preferred) {
          setVirtualTargetVoice(null);
          setSelectedVoiceId(preferred.id);
        } else {
          // Never auto-select an un-downloaded Piper model when switching languages
          const defaultSys = allVoices.find((v) => v.engine === 'system');
          if (defaultSys) {
            setVirtualTargetVoice(null);
            setSelectedVoiceId(defaultSys.id);
          }
        }
      }
    },
    [allVoices]
  );

  const resolveVoiceForLocale = useCallback(
    (locale, detectedLabel = '', preferences = {}) =>
      selectBestVoiceForLocale(allVoices, locale, detectedLabel, preferences),
    [allVoices]
  );

  const autoSelectVoiceForLocale = useCallback(
    (locale, detectedLabel = '', preferences = {}) => {
      const resolution = selectBestVoiceForLocale(
        allVoices,
        locale,
        detectedLabel,
        preferences
      );
      if (resolution.voice) {
        if (resolution.voice.isVirtualTargetDefault) {
          setVirtualTargetVoice(resolution.voice);
        } else {
          setVirtualTargetVoice(null);
        }
        setSelectedLanguageCode(resolution.voice.languageCode);
        setSelectedVoiceId(resolution.voice.id);
      }
      return resolution;
    },
    [allVoices]
  );

  const switchToSystemFallback = useCallback(
    (targetLangCode = selectedLanguageCode) => {
      const targetLower = (targetLangCode || 'en-US').toLowerCase();
      const targetBase = targetLower.split('-')[0];
      const sysVoices = allVoices.filter(
        (v) => v.engine === 'system' && !v.isVirtualTargetDefault
      );

      const exact = sysVoices
        .filter((v) => v.languageCode.toLowerCase() === targetLower)
        .sort(
          (a, b) =>
            scoreSystemCandidate(b, targetLower) -
            scoreSystemCandidate(a, targetLower)
        )[0];

      const base =
        exact ||
        sysVoices
          .filter((v) => v.languageCode.toLowerCase().split('-')[0] === targetBase)
          .sort(
            (a, b) =>
              scoreSystemCandidate(b, targetLower) -
              scoreSystemCandidate(a, targetLower)
          )[0];

      const defaultFallback =
        sysVoices
          .filter((v) => v.localService || v.rawVoice?.default)
          .sort(
            (a, b) =>
              scoreSystemCandidate(b, 'en-us') - scoreSystemCandidate(a, 'en-us')
          )[0] || sysVoices[0];

      const chosen = base || defaultFallback || createTargetDefaultVoice(targetLangCode);
      if (chosen.isVirtualTargetDefault) {
        setVirtualTargetVoice(chosen);
      } else {
        setVirtualTargetVoice(null);
      }
      setSelectedLanguageCode(chosen.languageCode);
      setSelectedVoiceId(chosen.id);
      setModelActionError('');
      return chosen;
    },
    [allVoices, selectedLanguageCode]
  );

  const downloadVoiceModel = useCallback(
    async (voiceObj = selectedVoice, onProgressCallback = null) => {
      if (!voiceObj || voiceObj.engine !== 'piper') return true;
      setModelActionError('');

      const dedupeKey = `piper:${voiceObj.voiceKey}`;
      if (activeDownloadKey === dedupeKey) return false;

      setActiveDownloadKey(dedupeKey);
      setVoiceRuntimeStatus('Downloading voice...');
      const initialProg = {
        voiceId: voiceObj.id,
        dedupeKey,
        file: `Preparing ${voiceObj.name} (${formatBytes(voiceObj.estimatedBytes)})...`,
        percent: 1,
      };
      setDownloadProgress(initialProg);
      onProgressCallback?.(initialProg);

      try {
        await piperTtsClient.downloadVoice(voiceObj, (prog) => {
          const nextProg = {
            voiceId: voiceObj.id,
            dedupeKey,
            file: prog.file || voiceObj.voiceKey,
            loaded: prog.loaded,
            total: prog.total,
            percent: prog.percent || 0,
          };
          setDownloadProgress(nextProg);
          onProgressCallback?.(nextProg);
        });

        const rows = await refreshCacheStats();
        const verified = rows.some((r) => r.voiceId === voiceObj.voiceKey);
        setDownloadProgress(null);
        setActiveDownloadKey(null);

        if (!verified) {
          setVoiceRuntimeStatus('Download failed');
          setModelActionError(
            'Download completed, but IndexedDB verification failed. Please retry.'
          );
          return false;
        }

        setVoiceRuntimeStatus('Tier 2 · Piper Cached');
        return true;
      } catch (err) {
        setDownloadProgress(null);
        setActiveDownloadKey(null);
        setVoiceRuntimeStatus('Download failed');
        setModelActionError(
          err?.message || 'Unable to download Piper voice model.'
        );
        return false;
      }
    },
    [selectedVoice, activeDownloadKey, refreshCacheStats]
  );

  const cancelActiveDownload = useCallback(async () => {
    await piperTtsClient.cancelDownload();
    setDownloadProgress(null);
    setActiveDownloadKey(null);
  }, []);

  /**
   * Translation Voice Preparation Pipeline:
   * A) Check cached Piper neural voice in IndexedDB -> select immediately
   * B) If an uncached Piper neural voice exists for target language -> auto-download with 15s timeout & progress pill
   * C) Otherwise (or on download failure/timeout) -> fall back cleanly to best Tier 1 Browser/OS voice
   */
  const prepareTargetVoiceForLocale = useCallback(
    async (locale, detectedLabel = '', options = {}) => {
      const { timeoutMs = 15000, onProgress, background = false } = options;
      const normalizedLocale = normalizeLangCode(locale || 'en-US');
      const targetLower = normalizedLocale.toLowerCase().replace('_', '-');
      const targetBase = targetLower.split('-')[0];
      const langDisplay = (
        detectedLabel || getFriendlyLanguageLabel(normalizedLocale)
      ).replace(/\s*\([^)]*\)$/, '');

      // Refresh cached IndexedDB list first so Step A sees latest state
      const cachedRows = await refreshCacheStats();
      const cachedSet = new Set(cachedRows.map((m) => m.voiceId));

      const hydratedVoices = allVoices.map((v) =>
        v.engine === 'piper' ? { ...v, isCached: cachedSet.has(v.voiceKey) } : v
      );

      // Step A: Already-cached Piper Neural Voice matching target language
      const cachedPiperCandidates = hydratedVoices
        .filter((v) => {
          if (v.engine !== 'piper' || !v.isCached) return false;
          const vLower = (v.languageCode || '').toLowerCase().replace('_', '-');
          return vLower === targetLower || vLower.split('-')[0] === targetBase;
        })
        .sort(
          (a, b) =>
            scoreCachedPiperCandidate(b, targetLower) -
            scoreCachedPiperCandidate(a, targetLower)
        );

      if (cachedPiperCandidates.length > 0) {
        const readyPiper = cachedPiperCandidates[0];
        if (!background) {
          setVirtualTargetVoice(null);
          setSelectedLanguageCode(readyPiper.languageCode);
          setSelectedVoiceId(readyPiper.id);
          setVoicePrepStatus({
            state: 'ready',
            text: `✓ ${readyPiper.name} Ready — Click Listen`,
            voiceId: readyPiper.id,
            locale: readyPiper.languageCode,
          });
        }
        return {
          voice: readyPiper,
          localeUsed: readyPiper.languageCode,
          matched: true,
          missingNativeVoice: false,
          matchTier: 'cached-piper',
          fallbackNotice: '',
        };
      }

      // In background secondary-language mode, skip downloading if a native Tier 1 OS voice already exists
      if (background) {
        const existingTier1 = selectBestVoiceForLocale(
          hydratedVoices,
          normalizedLocale,
          langDisplay,
          { skipPiper: true }
        );
        if (!existingTier1.missingNativeVoice && existingTier1.voice) {
          return existingTier1;
        }
      }

      // Step B: Auto-download Tier 2 Piper Neural Voice if available for target language
      const uncachedPiperCandidates = wasmSupported
        ? hydratedVoices
            .filter((v) => {
              if (v.engine !== 'piper' || v.isCached) return false;
              const vLower = (v.languageCode || '').toLowerCase().replace('_', '-');
              return vLower === targetLower || vLower.split('-')[0] === targetBase;
            })
            .sort((a, b) => {
              const aExact = (a.languageCode || '').toLowerCase() === targetLower ? 1 : 0;
              const bExact = (b.languageCode || '').toLowerCase() === targetLower ? 1 : 0;
              if (aExact !== bExact) return bExact - aExact;
              // Prefer smaller/faster voice checkpoint for instant auto-download UX
              return (a.estimatedBytes || 6e7) - (b.estimatedBytes || 6e7);
            })
        : [];

      if (uncachedPiperCandidates.length > 0) {
        const candidate = uncachedPiperCandidates[0];

        if (!background) {
          // Temporarily keep safe Tier 1 voice bound while neural voice downloads
          const interimTier1 = selectBestVoiceForLocale(
            hydratedVoices,
            normalizedLocale,
            langDisplay,
            { skipPiper: true }
          );
          if (interimTier1?.voice) {
            setSelectedLanguageCode(interimTier1.voice.languageCode);
            setSelectedVoiceId(interimTier1.voice.id);
          }
        }

        setVoicePrepStatus({
          state: 'downloading',
          text: `Downloading ${langDisplay} Neural Voice... (0%)`,
          percent: 0,
          locale: candidate.languageCode,
        });

        let timeoutHandle = null;
        let timedOut = false;
        const downloadOk = await Promise.race([
          downloadVoiceModel(candidate, (prog) => {
            if (timedOut) return;
            const pct = Math.max(0, Math.min(100, prog?.percent || 0));
            setVoicePrepStatus({
              state: 'downloading',
              text: `Downloading ${langDisplay} Neural Voice... (${pct}%)`,
              percent: pct,
              locale: candidate.languageCode,
            });
            onProgress?.(pct);
          }),
          new Promise((resolve) => {
            timeoutHandle = window.setTimeout(() => {
              timedOut = true;
              resolve(false);
            }, timeoutMs);
          }),
        ]);

        if (timeoutHandle) window.clearTimeout(timeoutHandle);

        if (downloadOk) {
          const readyPiper = { ...candidate, isCached: true };
          if (!background) {
            setVirtualTargetVoice(null);
            setSelectedLanguageCode(readyPiper.languageCode);
            setSelectedVoiceId(readyPiper.id);
          }
          setVoicePrepStatus({
            state: 'ready',
            text: background
              ? `✓ ${langDisplay} Voice Ready (${readyPiper.name})`
              : `✓ ${readyPiper.name} Ready — Click Listen`,
            voiceId: readyPiper.id,
            locale: readyPiper.languageCode,
          });
          return {
            voice: readyPiper,
            localeUsed: readyPiper.languageCode,
            matched: true,
            missingNativeVoice: false,
            matchTier: 'auto-downloaded-piper',
            fallbackNotice: '',
          };
        }

        // Timed out (15s) or network failed -> cancel download cleanly & fall through to Step C
        await cancelActiveDownload();
        setModelActionError('');
        setVoiceRuntimeStatus('Tier 1 · Browser Ready');
        if (background) {
          setVoicePrepStatus(null);
          return {
            voice: null,
            localeUsed: normalizedLocale,
            matched: false,
            missingNativeVoice: true,
            matchTier: 'background-timeout',
            fallbackNotice: '',
          };
        }
      }

      if (background) {
        return {
          voice: null,
          localeUsed: normalizedLocale,
          matched: false,
          missingNativeVoice: true,
          matchTier: 'background-no-model',
          fallbackNotice: '',
        };
      }

      // Step C: Tier 1 Browser / OS Voice fallback (languages without Piper or failed/timed-out download)
      const tier1Res = selectBestVoiceForLocale(
        hydratedVoices,
        normalizedLocale,
        langDisplay,
        { skipPiper: true }
      );

      if (tier1Res?.voice) {
        if (tier1Res.voice.isVirtualTargetDefault) {
          setVirtualTargetVoice(tier1Res.voice);
        } else {
          setVirtualTargetVoice(null);
        }
        setSelectedLanguageCode(tier1Res.voice.languageCode);
        setSelectedVoiceId(tier1Res.voice.id);
      }

      if (!tier1Res.missingNativeVoice && tier1Res.voice) {
        setVoicePrepStatus({
          state: 'ready',
          text: `✓ ${tier1Res.voice.name} Ready — Click Listen`,
          voiceId: tier1Res.voice.id,
          locale: tier1Res.voice.languageCode,
        });
        return tier1Res;
      }

      const fallbackNotice = `Using system fallback voice — install ${langDisplay} speech pack in OS settings for native pronunciation`;
      setVoicePrepStatus({
        state: 'fallback',
        text: fallbackNotice,
        voiceId: tier1Res?.voice?.id,
        locale: normalizedLocale,
      });
      return {
        ...tier1Res,
        missingNativeVoice: true,
        fallbackNotice,
      };
    },
    [
      allVoices,
      wasmSupported,
      refreshCacheStats,
      downloadVoiceModel,
      cancelActiveDownload,
    ]
  );

  const removePiperModel = useCallback(
    async (voiceKey) => {
      await piperTtsClient.disposeSession();
      await deleteCachedPiperModel(voiceKey);
      await refreshCacheStats();
    },
    [refreshCacheStats]
  );

  const clearAllModels = useCallback(async () => {
    piperTtsClient.recycleWorker();
    await clearAllPiperModels();
    await refreshCacheStats();
    switchToSystemFallback(selectedLanguageCode);
  }, [refreshCacheStats, switchToSystemFallback, selectedLanguageCode]);

  const previewVoice = useCallback(
    async (rate = 1.0, pitch = 1.0, onBeforePlay) => {
      if (!selectedVoice) return;
      onBeforePlay?.();

      if (previewAudioRef.current) {
        try {
          previewAudioRef.current.pause();
        } catch {
          // ignore
        }
        previewAudioRef.current = null;
      }
      if (speechSynthesisSupported) {
        window.speechSynthesis.cancel();
      }

      const sampleText =
        PREVIEW_SAMPLES[selectedVoice.languageCode] || PREVIEW_SAMPLES['en-US'];

      setModelActionError('');
      setIsPreviewing(true);

      if (selectedVoice.engine === 'piper') {
        try {
          const res = await piperTtsClient.synthesize(
            selectedVoice,
            sampleText,
            rate,
            (prog) => {
              setDownloadProgress({
                voiceId: selectedVoice.id,
                file: prog.file || selectedVoice.name,
                loaded: prog.loaded,
                total: prog.total,
                percent: prog.percent || 0,
              });
            }
          );
          setDownloadProgress(null);
          await refreshCacheStats();

          const samples = new Float32Array(res.samplesBuffer);
          if (!samples.length) throw new Error('Empty audio sample.');

          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          const ctx = new AudioCtx();
          const buf = ctx.createBuffer(1, samples.length, res.sampleRate || 22050);
          buf.copyToChannel(samples, 0);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.onended = () => {
            ctx.close().catch(() => {});
            setIsPreviewing(false);
          };
          src.start(0);
          return;
        } catch (err) {
          setDownloadProgress(null);
          setModelActionError(
            err?.message || 'Piper preview failed; previewing with Browser OS voice.'
          );
        }
      }

      if (!speechSynthesisSupported) {
        setIsPreviewing(false);
        return;
      }

      const targetLocale = selectedVoice.languageCode || 'en-US';
      const targetBase = targetLocale.toLowerCase().split('-')[0];
      const sysVoice =
        selectedVoice.engine === 'system' && selectedVoice.rawVoice
          ? selectedVoice.rawVoice
          : allVoices.find(
              (v) =>
                v.engine === 'system' &&
                v.rawVoice &&
                v.languageCode.toLowerCase().split('-')[0] === targetBase
            )?.rawVoice || null;

      const utterance = new SpeechSynthesisUtterance(sampleText);
      if (
        sysVoice &&
        (sysVoice.lang || '').toLowerCase().replace('_', '-').split('-')[0] === targetBase
      ) {
        utterance.voice = sysVoice;
        utterance.lang = targetLocale || sysVoice.lang;
      } else {
        utterance.voice = null;
        utterance.lang = targetLocale;
      }
      utterance.rate = rate;
      utterance.pitch = pitch;
      previewUtteranceRef.current = utterance;

      utterance.onend = () => setIsPreviewing(false);
      utterance.onerror = () => setIsPreviewing(false);
      window.speechSynthesis.speak(utterance);
    },
    [selectedVoice, speechSynthesisSupported, allVoices, refreshCacheStats]
  );

  return {
    isSupported: speechSynthesisSupported || wasmSupported,
    speechSynthesisSupported,
    wasmSupported,
    voiceRuntimeStatus,
    setVoiceRuntimeStatus,
    languages,
    selectedLanguageCode,
    selectLanguage,
    voicesForSelectedLanguage,
    selectedVoice,
    selectedVoiceId,
    setSelectedVoiceId,
    piperVoices: allVoices.filter((v) => v.engine === 'piper'),
    cachedPiperList,
    refreshCacheStats,
    downloadVoiceModel,
    cancelActiveDownload,
    activeDownloadKey,
    downloadProgress,
    setDownloadProgress,
    removePiperModel,
    clearAllModels,
    resolveVoiceForLocale,
    autoSelectVoiceForLocale,
    prepareTargetVoiceForLocale,
    voicePrepStatus,
    setVoicePrepStatus,
    switchToSystemFallback,
    modelActionError,
    setModelActionError,
    previewVoice,
    isPreviewing,
    systemVoiceCount: systemVoices.length,
  };
}
