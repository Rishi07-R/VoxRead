/**
 * Verified client-side Piper VITS voice catalog (`rhasspy/piper-voices` via Hugging Face CDN).
 * Only languages with verified eSpeak-NG phonemizer support and published Piper ONNX checkpoints
 * are listed here. Models are never bundled and are downloaded strictly on user demand.
 */

import { getCatalogCache, saveCatalogCache } from '../utils/piperModelStorage';

export const PIPER_HF_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';
export const PIPER_VOICES_JSON_URL = `${PIPER_HF_BASE}/voices.json`;

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

const RAW_CURATED_PIPER_VOICES = [
  {
    key: 'en_US-lessac-medium',
    name: 'Lessac',
    languageCode: 'en-US',
    languageLabel: 'English (United States)',
    quality: 'medium',
    onnxPath: 'en/en_US/lessac/medium/en_US-lessac-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'en_US-ryan-low',
    name: 'Ryan (Lightweight)',
    languageCode: 'en-US',
    languageLabel: 'English (United States)',
    quality: 'low',
    onnxPath: 'en/en_US/ryan/low/en_US-ryan-low.onnx',
    estimatedBytes: 18500000,
  },
  {
    key: 'en_US-amy-medium',
    name: 'Amy',
    languageCode: 'en-US',
    languageLabel: 'English (United States)',
    quality: 'medium',
    onnxPath: 'en/en_US/amy/medium/en_US-amy-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'en_GB-alba-medium',
    name: 'Alba',
    languageCode: 'en-GB',
    languageLabel: 'English (United Kingdom)',
    quality: 'medium',
    onnxPath: 'en/en_GB/alba/medium/en_GB-alba-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'en_GB-alan-low',
    name: 'Alan (Lightweight)',
    languageCode: 'en-GB',
    languageLabel: 'English (United Kingdom)',
    quality: 'low',
    onnxPath: 'en/en_GB/alan/low/en_GB-alan-low.onnx',
    estimatedBytes: 18500000,
  },
  {
    key: 'hi_IN-rohan-medium',
    name: 'Rohan',
    languageCode: 'hi-IN',
    languageLabel: 'Hindi (India)',
    quality: 'medium',
    onnxPath: 'hi/hi_IN/rohan/medium/hi_IN-rohan-medium.onnx',
    estimatedBytes: 63221984,
  },
  {
    key: 'hi_IN-priyamvada-medium',
    name: 'Priyamvada',
    languageCode: 'hi-IN',
    languageLabel: 'Hindi (India)',
    quality: 'medium',
    onnxPath: 'hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx',
    estimatedBytes: 63221984,
  },
  {
    key: 'hi_IN-pratham-medium',
    name: 'Pratham',
    languageCode: 'hi-IN',
    languageLabel: 'Hindi (India)',
    quality: 'medium',
    onnxPath: 'hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx',
    estimatedBytes: 63221984,
  },
  {
    key: 'kn_IN-google-medium',
    name: 'Kannada (Google Dataset)',
    languageCode: 'kn-IN',
    languageLabel: 'Kannada (India)',
    quality: 'medium',
    onnxPath: 'kn/kn_IN/google/medium/kn_IN-google-medium.onnx',
    estimatedBytes: 76860000,
  },
  {
    key: 'te_IN-maya-medium',
    name: 'Maya',
    languageCode: 'te-IN',
    languageLabel: 'Telugu (India)',
    quality: 'medium',
    onnxPath: 'te/te_IN/maya/medium/te_IN-maya-medium.onnx',
    estimatedBytes: 63221984,
  },
  {
    key: 'te_IN-padmavathi-medium',
    name: 'Padmavathi',
    languageCode: 'te-IN',
    languageLabel: 'Telugu (India)',
    quality: 'medium',
    onnxPath: 'te/te_IN/padmavathi/medium/te_IN-padmavathi-medium.onnx',
    estimatedBytes: 63221984,
  },
  {
    key: 'es_ES-davefx-medium',
    name: 'Davefx',
    languageCode: 'es-ES',
    languageLabel: 'Spanish (Spain)',
    quality: 'medium',
    onnxPath: 'es/es_ES/davefx/medium/es_ES-davefx-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'fr_FR-siwis-medium',
    name: 'Siwis',
    languageCode: 'fr-FR',
    languageLabel: 'French (France)',
    quality: 'medium',
    onnxPath: 'fr/fr_FR/siwis/medium/fr_FR-siwis-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'de_DE-thorsten-medium',
    name: 'Thorsten',
    languageCode: 'de-DE',
    languageLabel: 'German (Germany)',
    quality: 'medium',
    onnxPath: 'de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'it_IT-paola-medium',
    name: 'Paola',
    languageCode: 'it-IT',
    languageLabel: 'Italian (Italy)',
    quality: 'medium',
    onnxPath: 'it/it_IT/paola/medium/it_IT-paola-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'pt_BR-faber-medium',
    name: 'Faber',
    languageCode: 'pt-BR',
    languageLabel: 'Portuguese (Brazil)',
    quality: 'medium',
    onnxPath: 'pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'zh_CN-huayan-medium',
    name: 'Huayan',
    languageCode: 'zh-CN',
    languageLabel: 'Chinese (Mandarin)',
    quality: 'medium',
    onnxPath: 'zh/zh_CN/huayan/medium/zh_CN-huayan-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'ar_JO-kareem-medium',
    name: 'Kareem',
    languageCode: 'ar-JO',
    languageLabel: 'Arabic (Jordan)',
    quality: 'medium',
    onnxPath: 'ar/ar_JO/kareem/medium/ar_JO-kareem-medium.onnx',
    estimatedBytes: 63200000,
  },
  {
    key: 'ru_RU-irina-medium',
    name: 'Irina',
    languageCode: 'ru-RU',
    languageLabel: 'Russian (Russia)',
    quality: 'medium',
    onnxPath: 'ru/ru_RU/irina/medium/ru_RU-irina-medium.onnx',
    estimatedBytes: 63200000,
  },
];

function hydrateCuratedEntry(item) {
  return {
    id: `piper:${item.key}`,
    tier: 2,
    engine: 'piper',
    engineLabel: 'Neural AI (Piper)',
    voiceKey: item.key,
    name: item.name,
    languageCode: item.languageCode,
    languageLabel: item.languageLabel,
    quality: item.quality,
    qualityBadge: `${item.quality} · ~${formatBytes(item.estimatedBytes)}`,
    onnxUrl: `${PIPER_HF_BASE}/${item.onnxPath}`,
    configUrl: `${PIPER_HF_BASE}/${item.onnxPath}.json`,
    estimatedBytes: item.estimatedBytes,
    license: 'MIT / Piper Model License',
  };
}

export const CURATED_PIPER_VOICES = RAW_CURATED_PIPER_VOICES.map(hydrateCuratedEntry);

function formatLocaleLabel(code, langMeta) {
  if (langMeta?.name_english && langMeta?.country_english) {
    return `${langMeta.name_english} (${langMeta.country_english})`;
  }
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}

export async function loadPiperCatalog() {
  const cached = await getCatalogCache();
  const oneDayMs = 24 * 60 * 60 * 1000;
  if (cached?.voices?.length && Date.now() - cached.cachedAt < oneDayMs) {
    return cached.voices;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(PIPER_VOICES_JSON_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const manifest = await res.json();

    const voices = [];
    for (const [key, entry] of Object.entries(manifest || {})) {
      const files = entry?.files || {};
      const onnxRel = Object.keys(files).find((f) => f.endsWith('.onnx'));
      const jsonRel = Object.keys(files).find((f) => f.endsWith('.onnx.json'));
      if (!onnxRel || !jsonRel) continue;

      const rawCode = (entry?.language?.code || '').replace('_', '-');
      const [l, r] = rawCode.split('-');
      const languageCode = r ? `${l.toLowerCase()}-${r.toUpperCase()}` : rawCode.toLowerCase();
      const quality = entry?.quality || 'medium';
      const estimatedBytes = files[onnxRel]?.size_bytes || 63200000;
      const speakerRaw = entry?.name || key.split('-')[1] || key;
      const speakerName = speakerRaw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

      voices.push({
        id: `piper:${key}`,
        tier: 2,
        engine: 'piper',
        engineLabel: 'Neural AI (Piper)',
        voiceKey: key,
        name: speakerName,
        languageCode,
        languageLabel: formatLocaleLabel(languageCode, entry?.language),
        quality,
        qualityBadge: `${quality} · ~${formatBytes(estimatedBytes)}`,
        onnxUrl: `${PIPER_HF_BASE}/${onnxRel}`,
        configUrl: `${PIPER_HF_BASE}/${jsonRel}`,
        estimatedBytes,
        license: 'MIT / Piper Model License',
      });
    }

    if (voices.length > 0) {
      await saveCatalogCache(voices);
      return voices;
    }
  } catch {
    // Fallback gracefully to cached or offline curated catalog
  }

  return cached?.voices?.length ? cached.voices : CURATED_PIPER_VOICES;
}
