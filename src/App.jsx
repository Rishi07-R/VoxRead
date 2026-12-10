import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { X, Upload } from 'lucide-react';

import Header from './components/Header';
import ReaderStage from './components/ReaderStage';
import StudySidebar from './components/StudySidebar';
import TextEditor from './components/TextEditor';
import ControlDock from './components/ControlDock';
import FloatingPlaybackDock from './components/FloatingPlaybackDock';
import PronunciationModal from './components/PronunciationModal';
import LibraryDrawer from './components/LibraryDrawer';
import ShortcutsModal from './components/ShortcutsModal';
import ExportModal from './components/ExportModal';
import ModelManagerModal from './components/ModelManagerModal';
import UploadZone from './components/UploadZone';
import ToastContainer from './components/ToastContainer';
import SummaryModal from './components/SummaryModal';
import DoubtChatDrawer from './components/DoubtChatDrawer';

import { DEMO_PRESETS, ONBOARDING_SAMPLE_IDS } from './data/presets';
import { getWorkspaceTheme } from './utils/themeTokens';
import { tokenizeDocument } from './utils/textTokenizer';
import { detectTextLanguage, detectAllDocumentLanguages } from './utils/languageDetector';
import { parseUploadedFile } from './utils/fileParser';
import {
  translateDocumentText,
  normalizeTranslatorLangCode,
  TRANSLATION_TARGET_LANGUAGES,
} from './utils/translator';
import {
  DEFAULT_NORMALIZATION_SETTINGS,
  DEFAULT_ACRONYMS,
  buildNormalizedSentenceSpeech,
} from './utils/textNormalizer';
import { useVoices } from './hooks/useVoices';
import { useSpeechEngine } from './hooks/useSpeechEngine';
import { useLocalStorage } from './hooks/useLocalStorage';
import {
  fetchLibraryDocuments,
  saveLibraryDocument,
  updateLibraryDocumentPosition,
  deleteLibraryDocument,
} from './lib/supabase';

const DEFAULT_ACCESSIBILITY = {
  theme: 'cream',
  fontSize: 19,
  lineSpacing: 'relaxed',
  wideLetterSpacing: false,
  bionicReading: false,
  focusMode: false,
  readingRuler: false,
};

export default function App() {
  // Empty initial workspace state (populated only by URL ?text= param, file upload, paste, or sample chip)
  const [activePresetId, setActivePresetId] = useState(null);
  const [activeLibraryDocId, setActiveLibraryDocId] = useState(null);
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [activeTab, setActiveTab] = useState('read'); // 'read' | 'edit'
  const [editorFocusNonce, setEditorFocusNonce] = useState(0);
  const [showTranslateBar, setShowTranslateBar] = useState(false);
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);

  // Persisted settings & dictionary
  const [rate, setRate] = useLocalStorage('voxread_rate_v1', 1.0);
  const [pitch, setPitch] = useLocalStorage('voxread_pitch_v1', 1.0);
  const [sentenceDelayMs, setSentenceDelayMs] = useLocalStorage('voxread_delay_v1', 300);
  const [normalizationSettings, setNormalizationSettings] = useLocalStorage(
    'voxread_normalization_v1',
    DEFAULT_NORMALIZATION_SETTINGS
  );
  const [customDictionary, setCustomDictionary] = useLocalStorage(
    'voxread_custom_dictionary_v1',
    []
  );
  const [acronyms, setAcronyms] = useLocalStorage(
    'voxread_acronyms_v1',
    DEFAULT_ACRONYMS
  );
  const [accessibility, setAccessibility] = useLocalStorage(
    'voxread_accessibility_v1',
    DEFAULT_ACCESSIBILITY
  );

  // Keep root <html> theme class in sync so CSS custom properties apply across portals & drawers
  useEffect(() => {
    const themeClass = `theme-${accessibility.theme || 'cream'}`;
    const root = document.documentElement;
    root.classList.remove('theme-cream', 'theme-light', 'theme-dark', 'theme-contrast');
    root.classList.add(themeClass);
  }, [accessibility.theme]);
  const [autoDetectLanguage, setAutoDetectLanguage] = useLocalStorage(
    'voxread_autodetect_lang_v1',
    true
  );
  const [autoSwitchParagraphVoice, setAutoSwitchParagraphVoice] = useLocalStorage(
    'voxread_autoswitch_para_v1',
    true
  );
  const [isManualVoiceLocked, setIsManualVoiceLocked] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState('');
  const [skimMode, setSkimMode] = useState('full');
  const [bookmarkMap, setBookmarkMap] = useLocalStorage('voxread_bookmarks_v1', {});

  // Client-side translation state
  const [translationTarget, setTranslationTarget] = useState('original');
  const [translationResult, setTranslationResult] = useState(null);
  const [isViewingTranslated, setIsViewingTranslated] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationProgress, setTranslationProgress] = useState({ completed: 0, total: 0 });
  const [translationError, setTranslationError] = useState('');
  const translationAbortRef = useRef(null);

  const resetTranslationState = useCallback(() => {
    if (translationAbortRef.current) {
      translationAbortRef.current.abort();
      translationAbortRef.current = null;
    }
    setTranslationTarget('original');
    setTranslationResult(null);
    setIsViewingTranslated(false);
    setIsTranslating(false);
    setTranslationProgress({ completed: 0, total: 0 });
    setTranslationError('');
  }, []);

  // Modals & Drawers
  const [isDictionaryOpen, setIsDictionaryOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isModelManagerOpen, setIsModelManagerOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [isDoubtChatOpen, setIsDoubtChatOpen] = useState(false);
  const [doubtSelectionPrompt, setDoubtSelectionPrompt] = useState('');
  const [dictionaryPrefill, setDictionaryPrefill] = useState('');

  // Library state
  const [libraryDocs, setLibraryDocs] = useState([]);
  const [storageSource, setStorageSource] = useState('local');
  const [justSaved, setJustSaved] = useState(false);

  // URL autoplay pending flag
  const [pendingAutoplay, setPendingAutoplay] = useState(false);

  // Toast notifications & global file drag-and-drop
  const [toasts, setToasts] = useState([]);
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const hasHydratedInitialToastRef = useRef(false);
  const lastAnnouncedVoiceKeyRef = useRef('');
  const lastPreparedMixedKeyRef = useRef('');
  const pendingTranslatedPlayRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, variant = 'info', durationMs = 3400) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, variant }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
    },
    [dismissToast]
  );

  const isTranslatedViewActive = Boolean(
    isViewingTranslated && translationResult?.translatedText
  );
  const activeReadingText = isTranslatedViewActive
    ? translationResult.translatedText
    : documentText;

  const hasActiveText = activeReadingText.trim().length > 0;
  const isActiveWorkspace = hasActiveText || activeTab === 'edit';
  const activeTheme = useMemo(
    () => getWorkspaceTheme(accessibility.theme),
    [accessibility.theme]
  );
  const onboardingSamples = useMemo(
    () =>
      ONBOARDING_SAMPLE_IDS.map((id) =>
        DEMO_PRESETS.find((p) => p.id === id)
      ).filter(Boolean),
    []
  );

  // Tokenize active reading document cleanly (preserving original documentText separately)
  const documentData = useMemo(
    () => tokenizeDocument(activeReadingText),
    [activeReadingText]
  );

  // Voices hook (Two-Tier Free Client-Side TTS: Browser / OS default + on-demand Piper WASM)
  const {
    isSupported: voicesSupported,
    wasmSupported,
    voiceRuntimeStatus,
    setVoiceRuntimeStatus,
    languages,
    selectedLanguageCode,
    selectLanguage,
    voicesForSelectedLanguage,
    piperVoices,
    selectedVoice,
    selectedVoiceId,
    setSelectedVoiceId,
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
    previewVoice,
    isPreviewing,
    systemVoiceCount,
  } = useVoices();

  // Detect dominant language of source text and currently active reading view
  const sourceLanguageInfo = useMemo(
    () => detectTextLanguage(documentText),
    [documentText]
  );

  const detectedLanguage = useMemo(
    () => detectTextLanguage(activeReadingText),
    [activeReadingText]
  );

  const detectionInfo = useMemo(
    () => ({
      ...detectedLanguage,
      fallbackNotice,
    }),
    [detectedLanguage, fallbackNotice]
  );

  const applyAutoVoiceSelection = useCallback(
    (textToInspect, forceUnlock = false, notify = false) => {
      if (!autoDetectLanguage && !forceUnlock) return;
      const clean = (textToInspect || '').trim();
      if (!clean) return;
      const detected = detectTextLanguage(clean);
      const resolution = autoSelectVoiceForLocale(detected.locale, detected.label);
      setFallbackNotice(resolution.fallbackNotice || '');

      if (resolution.voice) {
        const announceKey = `${detected.locale}:${resolution.voice.id}`;
        const voiceName = resolution.voice.displayName || resolution.voice.name || 'Default Voice';
        if (notify && announceKey !== lastAnnouncedVoiceKeyRef.current) {
          addToast(
            `Detected ${detected.label} — Selected ${voiceName}`,
            resolution.voice.engine === 'system' ? 'info' : 'ai'
          );
        }
        lastAnnouncedVoiceKeyRef.current = announceKey;
      }
    },
    [autoDetectLanguage, autoSelectVoiceForLocale, addToast]
  );

  // Persist reading position automatically when reading a saved library document
  const handleSentenceChange = useCallback(
    (sentenceIdx, totalSentences) => {
      if (!activeLibraryDocId) return;
      updateLibraryDocumentPosition(activeLibraryDocId, sentenceIdx, totalSentences);
      setLibraryDocs((prev) =>
        prev.map((d) =>
          d.id === activeLibraryDocId
            ? {
                ...d,
                lastSentenceIndex: sentenceIdx,
                totalSentences,
                lastAccessedAt: new Date().toISOString(),
              }
            : d
        )
      );
    },
    [activeLibraryDocId]
  );

  // Speech Engine hook
  const effectiveNormalizationSettings = useMemo(
    () => ({ ...DEFAULT_NORMALIZATION_SETTINGS, ...normalizationSettings }),
    [normalizationSettings]
  );
  const effectiveAcronyms = useMemo(
    () => ({ ...DEFAULT_ACRONYMS, ...acronyms }),
    [acronyms]
  );
  const bookmarkKey = useMemo(
    () => activeLibraryDocId || activePresetId || `doc_${(documentTitle || 'untitled').slice(0, 40)}_${activeReadingText.length}`,
    [activeLibraryDocId, activePresetId, documentTitle, activeReadingText.length]
  );
  const flaggedSentences = useMemo(
    () => bookmarkMap[bookmarkKey] || [],
    [bookmarkMap, bookmarkKey]
  );

  const {
    isSupported: speechSupported,
    status,
    isGeneratingAudio,
    isSystemSpeechActive,
    analyserNode,
    speechError,
    telemetry,
    play,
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
  } = useSpeechEngine({
    documentData,
    selectedVoice,
    activeLocale: detectedLanguage?.locale || selectedLanguageCode || 'en-US',
    skimMode,
    flaggedSentences,
    rate,
    pitch,
    sentenceDelayMs,
    normalizationSettings: effectiveNormalizationSettings,
    customDictionary,
    acronymOverrides: effectiveAcronyms,
    onSentenceChange: handleSentenceChange,
    onPiperDownloadProgress: setDownloadProgress,
    onPiperStatusChange: (nextStatus) => {
      setVoiceRuntimeStatus(nextStatus);
    },
    onPiperCacheUpdated: refreshCacheStats,
    onVoiceFallback: (reason) => {
      addToast(reason, 'info', 4500);
    },
    autoSwitchParagraphVoice: autoDetectLanguage && autoSwitchParagraphVoice,
    resolveVoiceForLocale,
    switchToSystemFallback,
  });

  // Load saved library on startup
  useEffect(() => {
    let active = true;
    fetchLibraryDocuments().then(({ documents, source }) => {
      if (!active) return;
      setLibraryDocs(documents);
      setStorageSource(source);
    });
    return () => {
      active = false;
    };
  }, []);

  // URL parameter ingestion: ?text=...&autoplay=true
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramText = params.get('text');
    const paramTitle = params.get('title');
    const autoplay = params.get('autoplay') === 'true';

    if (paramText && paramText.trim()) {
      setActivePresetId(null);
      setActiveLibraryDocId(null);
      setIsManualVoiceLocked(false);
      setDocumentTitle(paramTitle?.trim() || 'Shared Reading Text');
      setDocumentText(paramText);
      setActiveTab('read');
      if (autoplay) {
        setPendingAutoplay(true);
      }
    }
  }, []);

  // Re-apply auto-detection when voices hydrate (e.g. asynchronous system voices or Piper catalog)
  // or when preset / URL text changes while not manually locked (override disabled when viewing translated text)
  useEffect(() => {
    if (
      !autoDetectLanguage ||
      isManualVoiceLocked ||
      isViewingTranslated ||
      isTranslating ||
      voicePrepStatus?.state === 'downloading'
    ) {
      return undefined;
    }
    const clean = (activeReadingText || '').trim();
    if (clean.replace(/\s+/g, '').length < 10) return undefined;

    const timer = window.setTimeout(() => {
      const shouldNotify = hasHydratedInitialToastRef.current;
      applyAutoVoiceSelection(clean, false, shouldNotify);
      hasHydratedInitialToastRef.current = true;
    }, activeTab === 'edit' ? 600 : 60);

    return () => window.clearTimeout(timer);
  }, [
    activeReadingText,
    activeTab,
    autoDetectLanguage,
    isManualVoiceLocked,
    isViewingTranslated,
    isTranslating,
    voicePrepStatus?.state,
    applyAutoVoiceSelection,
  ]);

  // Background voice preparation for secondary languages in mixed-script documents
  // (e.g., English Para 1 + Telugu Para 2) without changing the primary voice selector
  const isDownloadingVoiceRef = useRef(false);
  isDownloadingVoiceRef.current = voicePrepStatus?.state === 'downloading';

  useEffect(() => {
    if (
      !autoDetectLanguage ||
      !autoSwitchParagraphVoice ||
      isTranslating ||
      isDownloadingVoiceRef.current
    ) {
      return undefined;
    }

    const clean = (activeReadingText || '').trim();
    if (clean.replace(/\s+/g, '').length < 15) return undefined;

    const allLangs = detectAllDocumentLanguages(clean);
    if (allLangs.length < 2) return undefined;

    const primaryBase = (detectedLanguage?.locale || 'en-US')
      .toLowerCase()
      .replace('_', '-')
      .split('-')[0];
    const secondaryLangs = allLangs.filter(
      (lang) => lang.locale.toLowerCase().replace('_', '-').split('-')[0] !== primaryBase
    );
    if (secondaryLangs.length === 0) return undefined;

    const prepKey = `${primaryBase}|${secondaryLangs.map((s) => s.locale).sort().join(',')}`;
    if (lastPreparedMixedKeyRef.current === prepKey) return undefined;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled || isDownloadingVoiceRef.current) return;
      lastPreparedMixedKeyRef.current = prepKey;
      for (const sec of secondaryLangs) {
        if (cancelled) break;
        const res = await prepareTargetVoiceForLocale(sec.locale, sec.label, {
          background: true,
          timeoutMs: 15000,
        });
        if (!cancelled && res?.matchTier === 'auto-downloaded-piper') {
          addToast(
            `Prepared ${sec.label} neural voice for multilingual reading`,
            'ai',
            3200
          );
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeReadingText,
    autoDetectLanguage,
    autoSwitchParagraphVoice,
    isTranslating,
    detectedLanguage?.locale,
    prepareTargetVoiceForLocale,
    addToast,
  ]);

  // Trigger automatic playback once translated text and prepared voice are both committed
  useEffect(() => {
    const pending = pendingTranslatedPlayRef.current;
    if (!pending || !isViewingTranslated || documentData.sentences.length === 0) {
      return;
    }
    pendingTranslatedPlayRef.current = null;
    play({ voiceOverride: pending.voice || null });
  }, [isViewingTranslated, documentData.sentences, play]);

  const toggleFlagSentence = useCallback(
    (sentIdx) => {
      if (typeof sentIdx !== 'number' || sentIdx < 0 || sentIdx >= documentData.sentences.length) {
        return;
      }
      setBookmarkMap((prev) => {
        const current = Array.isArray(prev[bookmarkKey]) ? prev[bookmarkKey] : [];
        const exists = current.includes(sentIdx);
        const nextList = exists
          ? current.filter((idx) => idx !== sentIdx)
          : [...current, sentIdx].sort((a, b) => a - b);
        addToast(
          exists
            ? `Removed bookmark on sentence #${sentIdx + 1}`
            : `Flagged sentence #${sentIdx + 1} for review`,
          'info',
          2400
        );
        return {
          ...prev,
          [bookmarkKey]: nextList,
        };
      });
    },
    [bookmarkKey, documentData.sentences.length, setBookmarkMap, addToast]
  );

  // Trigger autoplay once voices/speech are ready
  useEffect(() => {
    if (!pendingAutoplay) return;
    if (documentData.sentences.length > 0 && speechSupported) {
      const timer = window.setTimeout(() => {
        play();
        setPendingAutoplay(false);
      }, 250);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [pendingAutoplay, documentData.sentences.length, speechSupported, play]);

  // Global keyboard shortcuts (disabled inside editable inputs or when modals are open)
  useEffect(() => {
    const anyModalOpen =
      isDictionaryOpen ||
      isLibraryOpen ||
      isShortcutsOpen ||
      isExportOpen ||
      isModelManagerOpen ||
      isUploadModalOpen ||
      isSummaryOpen ||
      isDoubtChatOpen;

    const handleKeyDown = (e) => {
      if (anyModalOpen) return;

      const target = e.target;
      const tagName = target?.tagName?.toLowerCase();
      const isEditable =
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        target?.isContentEditable ||
        Boolean(target?.closest?.('[contenteditable]'));

      if (isEditable) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        prevSentence();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        nextSentence();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setRate((prev) => Math.min(2.5, Math.round((prev + 0.1) * 10) / 10));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setRate((prev) => Math.max(0.5, Math.round((prev - 0.1) * 10) / 10));
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        toggleFlagSentence(telemetry.activeSentenceIndex);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        stop();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isDictionaryOpen,
    isLibraryOpen,
    isShortcutsOpen,
    isExportOpen,
    isModelManagerOpen,
    isUploadModalOpen,
    isSummaryOpen,
    isDoubtChatOpen,
    togglePlayPause,
    toggleFlagSentence,
    telemetry.activeSentenceIndex,
    prevSentence,
    nextSentence,
    stop,
    setRate,
  ]);

  const handleNewDocument = useCallback(() => {
    stopAllSpeech(true);
    resetTranslationState();
    setVoicePrepStatus(null);
    pendingTranslatedPlayRef.current = null;
    setSkimMode('full');
    setShowTranslateBar(false);
    setActivePresetId(null);
    setActiveLibraryDocId(null);
    setIsManualVoiceLocked(false);
    setFallbackNotice('');
    setDocumentTitle('');
    setDocumentText('');
    setActiveTab('read');
  }, [stopAllSpeech, resetTranslationState, setVoicePrepStatus]);

  const handleSelectPreset = (preset) => {
    stopAllSpeech(true);
    resetTranslationState();
    setVoicePrepStatus(null);
    pendingTranslatedPlayRef.current = null;
    setShowTranslateBar(false);
    setSkimMode('full');
    setActivePresetId(preset.id);
    setActiveLibraryDocId(null);
    setIsManualVoiceLocked(false);
    setDocumentTitle(preset.title);
    setDocumentText(preset.text);
    setActiveTab('read');

    if (autoDetectLanguage) {
      applyAutoVoiceSelection(preset.text, true, true);
    }
  };

  const handleFileParsed = useCallback(
    (parsed) => {
      stopAllSpeech(true);
      resetTranslationState();
      setVoicePrepStatus(null);
      pendingTranslatedPlayRef.current = null;
      setSkimMode('full');
      setActivePresetId(null);
      setActiveLibraryDocId(null);
      setIsManualVoiceLocked(false);
      setDocumentTitle(parsed.title);
      setDocumentText(parsed.text);
      setActiveTab('read');
      setIsUploadModalOpen(false);

      const wordCount = parsed.text.trim().split(/\s+/).filter(Boolean).length;
      addToast(
        `Extracted ${wordCount.toLocaleString()} words from ${parsed.fileName || parsed.title}`,
        'success'
      );

      if (autoDetectLanguage) {
        applyAutoVoiceSelection(parsed.text, true, true);
      }
    },
    [stopAllSpeech, resetTranslationState, autoDetectLanguage, applyAutoVoiceSelection, addToast]
  );

  // Full-viewport drag-and-drop overlay for TXT, MD, PDF, DOCX
  useEffect(() => {
    const hasFiles = (e) =>
      Array.from(e.dataTransfer?.types || []).includes('Files');

    const handleDragEnter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsGlobalDragging(true);
    };

    const handleDragOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsGlobalDragging(false);
      }
    };

    const handleDrop = async (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsGlobalDragging(false);

      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        const parsed = await parseUploadedFile(file);
        handleFileParsed(parsed);
      } catch (err) {
        addToast(err.message || 'Could not extract text from dropped file.', 'info', 4500);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [handleFileParsed, addToast]);

  const handleTextChange = (nextText) => {
    if (status !== 'idle') {
      stopAllSpeech(true);
    }
    resetTranslationState();
    setActivePresetId(null);
    setDocumentText(nextText);
  };

  const handleManualLanguageSelect = (langCode) => {
    setIsManualVoiceLocked(true);
    setVoicePrepStatus(null);
    setFallbackNotice('');
    selectLanguage(langCode);
  };

  const handleManualVoiceSelect = (voiceId) => {
    setIsManualVoiceLocked(true);
    setVoicePrepStatus(null);
    setFallbackNotice('');
    setSelectedVoiceId(voiceId);
  };

  const handleAutoMatchVoice = () => {
    setIsManualVoiceLocked(false);
    setVoicePrepStatus(null);
    setAutoDetectLanguage(true);
    applyAutoVoiceSelection(activeReadingText, true, true);
  };

  const handleToggleTranslationView = (nextIsTranslated) => {
    if (nextIsTranslated && !translationResult?.translatedText) return;
    stopAllSpeech(true);
    setIsViewingTranslated(nextIsTranslated);
    setIsManualVoiceLocked(false);
    const targetLocale = nextIsTranslated
      ? translationResult.targetLocale
      : sourceLanguageInfo.locale;
    const targetLabel = nextIsTranslated
      ? translationResult.targetLabel
      : sourceLanguageInfo.label;
    if (!nextIsTranslated) {
      setVoicePrepStatus(null);
    }
    const resolution = autoSelectVoiceForLocale(targetLocale, targetLabel);
    setFallbackNotice(resolution.fallbackNotice || '');
    if (resolution.voice) {
      lastAnnouncedVoiceKeyRef.current = `${targetLocale}:${resolution.voice.id}`;
    }
  };

  const handleChangeTranslationTarget = (nextCode) => {
    setTranslationTarget(nextCode);
    setTranslationError('');
    if (nextCode === 'original' && isViewingTranslated) {
      handleToggleTranslationView(false);
    }
  };

  const handleCancelTranslation = () => {
    if (translationAbortRef.current) {
      translationAbortRef.current.abort();
      translationAbortRef.current = null;
    }
    pendingTranslatedPlayRef.current = null;
    cancelActiveDownload();
    setVoicePrepStatus(null);
    setIsTranslating(false);
    setTranslationProgress({ completed: 0, total: 0 });
  };

  const handleTranslateDocument = async (autoListen = false) => {
    if (!documentText.trim()) return;
    const targetOpt = TRANSLATION_TARGET_LANGUAGES.find(
      (opt) => opt.code === translationTarget
    );
    if (!targetOpt || targetOpt.code === 'original') {
      handleToggleTranslationView(false);
      return;
    }

    if (autoListen) {
      // Unlock Web Audio synchronously inside the user click gesture before async translate/download
      unlockAudioContext();
    }

    if (translationAbortRef.current) {
      translationAbortRef.current.abort();
    }
    const controller = new AbortController();
    translationAbortRef.current = controller;

    stopAllSpeech(true);
    pendingTranslatedPlayRef.current = null;
    setVoicePrepStatus(null);
    setIsTranslating(true);
    setTranslationError('');
    setTranslationProgress({ completed: 0, total: 0 });

    const srcCode = normalizeTranslatorLangCode(sourceLanguageInfo.locale);

    try {
      const res = await translateDocumentText({
        text: documentText,
        sourceLanguage: srcCode,
        targetLanguage: targetOpt.code,
        signal: controller.signal,
        onProgress: ({ current, completed, total }) => {
          setTranslationProgress({ completed: completed ?? current ?? 0, total });
        },
      });

      if (controller.signal.aborted) return;

      // Render translated text immediately and override source auto-detect
      setIsManualVoiceLocked(false);
      setTranslationResult({
        translatedText: res.translatedText,
        targetCode: targetOpt.code,
        targetLocale: targetOpt.locale,
        targetLabel: targetOpt.label,
        sourceLabel: sourceLanguageInfo.label,
        sourceCode: srcCode,
        engineLabel: res.engineLabel,
      });
      setIsViewingTranslated(true);
      setActiveTab('read');
      setIsTranslating(false);

      // Run Step A -> Step B (auto-download Piper w/ 15s timeout) -> Step C (Tier 1 Browser/OS fallback)
      const resolution = await prepareTargetVoiceForLocale(
        targetOpt.locale,
        targetOpt.label,
        { timeoutMs: 15000 }
      );
      if (controller.signal.aborted) return;

      setFallbackNotice(resolution?.fallbackNotice || '');
      if (resolution?.missingNativeVoice && resolution?.fallbackNotice) {
        if (resolution.voice) {
          lastAnnouncedVoiceKeyRef.current = `${targetOpt.locale}:${resolution.voice.id}`;
        }
        addToast(resolution.fallbackNotice, 'info', 4500);
      } else if (resolution?.voice) {
        lastAnnouncedVoiceKeyRef.current = `${targetOpt.locale}:${resolution.voice.id}`;
        const vName = resolution.voice.displayName || resolution.voice.name || 'Browser Voice';
        addToast(
          `Translated to ${targetOpt.label} · ${vName} ready`,
          resolution.voice.engine === 'system' ? 'info' : 'ai'
        );
      } else {
        addToast(`Translated to ${targetOpt.label}`, 'success');
      }

      if (autoListen) {
        pendingTranslatedPlayRef.current = { voice: resolution?.voice || null };
        // Also kick play if React already rendered documentData on the current state
        window.setTimeout(() => {
          if (pendingTranslatedPlayRef.current) {
            const p = pendingTranslatedPlayRef.current;
            pendingTranslatedPlayRef.current = null;
            play({ voiceOverride: p.voice || null });
          }
        }, 90);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      setTranslationError(err?.message || 'Translation failed. Please try again.');
    } finally {
      if (translationAbortRef.current === controller) {
        translationAbortRef.current = null;
      }
      setIsTranslating(false);
    }
  };

  const handleSaveToLibrary = async (explicitTitle) => {
    if (!activeReadingText.trim()) return;
    const titleToSave =
      (typeof explicitTitle === 'string' && explicitTitle.trim()) ||
      (isTranslatedViewActive
        ? `${documentTitle.trim() || 'Untitled'} (${translationResult.targetLabel})`
        : documentTitle.trim()) ||
      'Untitled Document';

    const { document: saved, source } = await saveLibraryDocument({
      id: activeLibraryDocId,
      title: titleToSave,
      text: activeReadingText,
      lastSentenceIndex: telemetry.activeSentenceIndex,
      totalSentences: telemetry.totalSentences,
      wordCount: documentData.totalWords,
    });

    setActiveLibraryDocId(saved.id);
    setDocumentTitle(saved.title);
    setStorageSource(source);

    const { documents } = await fetchLibraryDocuments();
    setLibraryDocs(documents);

    addToast(`Saved "${saved.title}" to library`, 'success');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleStopSummaryPlayback = useCallback(() => {
    stopAllSpeech(false);
  }, [stopAllSpeech]);

  const handleOpenLibraryDocument = (doc, autoResume = false) => {
    stopAllSpeech(true);
    resetTranslationState();
    setSkimMode('full');
    setActivePresetId(null);
    setActiveLibraryDocId(doc.id);
    setIsManualVoiceLocked(false);
    setDocumentTitle(doc.title);
    setDocumentText(doc.text);
    setActiveTab('read');

    if (autoDetectLanguage) {
      applyAutoVoiceSelection(doc.text, true);
    }

    const resumeIndex = Math.max(0, doc.lastSentenceIndex || 0);
    window.setTimeout(() => {
      jumpToSentence(resumeIndex, autoResume);
    }, 60);
  };

  const handleDeleteLibraryDocument = async (id) => {
    const remaining = await deleteLibraryDocument(id);
    setLibraryDocs(remaining);
    if (activeLibraryDocId === id) {
      setActiveLibraryDocId(null);
    }
  };

  const handlePreviewVoice = () => {
    previewVoice(rate, pitch, () => {
      if (status === 'playing') {
        stopAllSpeech(false);
      }
    });
  };

  // Precompute normalized speech chunks for audio export
  const exportSpeechChunks = useMemo(() => {
    return documentData.sentences
      .map(
        (s) =>
          buildNormalizedSentenceSpeech(
            s,
            effectiveNormalizationSettings,
            customDictionary,
            effectiveAcronyms
          ).speechText
      )
      .filter((txt) => txt.trim().length > 0);
  }, [documentData.sentences, effectiveNormalizationSettings, customDictionary, effectiveAcronyms]);

  const estimatedTotalMinutes = Math.max(
    1,
    Math.ceil(documentData.totalWords / (165 * Math.max(0.5, rate)))
  );

  const isFlaggedActiveSentence = flaggedSentences.includes(telemetry.activeSentenceIndex);

  return (
    <div
      className={`min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-150 theme-${
        accessibility.theme || 'cream'
      }`}
    >
      <Header
        activeTitle={documentTitle}
        onTitleChange={setDocumentTitle}
        hasActiveWorkspace={isActiveWorkspace}
        hasActiveText={hasActiveText}
        onNewDocument={handleNewDocument}
        onOpenLibrary={() => setIsLibraryOpen(true)}
        onOpenDoubtChat={() => setIsDoubtChatOpen(true)}
        onOpenSettings={() => setIsSettingsDrawerOpen(true)}
        onOpenDictionary={() => setIsDictionaryOpen(true)}
        onOpenModels={() => setIsModelManagerOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        libraryCount={libraryDocs.length}
        dictionaryCount={customDictionary.length}
        cachedPiperCount={cachedPiperList.length}
        theme={activeTheme}
      />

      {/* Editorial Reading Studio (Onboarding Card when empty, Sidebar + 72ch Reading Canvas when active) */}
      <main
        className={`mx-auto px-4 py-6 sm:px-6 ${
          isActiveWorkspace ? 'max-w-[1260px]' : 'max-w-[1160px]'
        } ${hasActiveText ? 'pb-28' : 'pb-12'}`}
      >
        <div
          className={
            isActiveWorkspace
              ? 'grid grid-cols-1 items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]'
              : 'min-w-0'
          }
        >
          {isActiveWorkspace && (
            <StudySidebar
              hasActiveText={hasActiveText}
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              detectedLanguage={detectedLanguage}
              smartSpeechEnabled={normalizationSettings.enabled}
              totalWords={documentData.totalWords}
              totalSentences={documentData.sentences.length}
              estimatedMinutes={estimatedTotalMinutes}
              onOpenSummary={() => setIsSummaryOpen(true)}
              translation={{
                showPanel: showTranslateBar,
                onTogglePanel: () => setShowTranslateBar((prev) => !prev),
                sourceLabel: sourceLanguageInfo.label,
                sourceLocale: sourceLanguageInfo.locale,
                targetCode: translationTarget,
                targetCodeResult: translationResult?.targetCode || '',
                onChangeTarget: handleChangeTranslationTarget,
                onTranslate: () => handleTranslateDocument(false),
                onTranslateAndListen: () => handleTranslateDocument(true),
                onCancel: handleCancelTranslation,
                isTranslating,
                isPreparingVoice: voicePrepStatus?.state === 'downloading',
                voicePrepStatus,
                isViewingTranslated,
                progress: translationProgress,
                error: translationError,
              }}
              skimMode={skimMode}
              onChangeSkimMode={(nextMode) => {
                stopAllSpeech(false);
                setSkimMode(nextMode);
              }}
              isFlaggedActive={isFlaggedActiveSentence}
              flaggedCount={flaggedSentences.length}
              onToggleFlagSentence={() => toggleFlagSentence(telemetry.activeSentenceIndex)}
              onPlayFlaggedOnly={() => {
                if (flaggedSentences.length === 0) return;
                setSkimMode('flagged');
                play({ skimModeOverride: 'flagged' });
              }}
              readingRuler={accessibility.readingRuler}
              onToggleReadingRuler={() =>
                setAccessibility((prev) => ({
                  ...prev,
                  readingRuler: !prev.readingRuler,
                }))
              }
              onSaveToLibrary={() => handleSaveToLibrary()}
              justSaved={justSaved}
              onOpenExport={() => setIsExportOpen(true)}
              onOpenSettings={() => setIsSettingsDrawerOpen(true)}
            />
          )}

          {/* Main Reading Stage / Editor */}
          <section aria-label="Reading workspace" className="min-w-0">
            {activeTab === 'read' ? (
              <ReaderStage
                documentData={documentData}
                telemetry={telemetry}
                status={status}
                accessibility={accessibility}
                onWordClick={jumpToWord}
                onProgressScrub={(sentenceIdx) =>
                  jumpToSentence(sentenceIdx, status === 'playing')
                }
                onReadSelection={(snippet) => {
                  speakCustomSnippet(snippet);
                  addToast('Reading highlighted selection aloud', 'ai', 2200);
                }}
                onAddPronunciation={(term) => {
                  setDictionaryPrefill(term);
                  setIsDictionaryOpen(true);
                }}
                onAskAboutSelection={(snippet) => {
                  setDoubtSelectionPrompt(snippet);
                  setIsDoubtChatOpen(true);
                }}
                missingVoiceBanner={fallbackNotice || ''}
                skimMode={skimMode}
                flaggedSentences={flaggedSentences}
                onToggleFlagSentence={toggleFlagSentence}
                onPlayFlaggedOnly={() => {
                  if (flaggedSentences.length === 0) return;
                  setSkimMode('flagged');
                  play({ skimModeOverride: 'flagged' });
                }}
                translationBanner={
                  translationResult
                    ? {
                        hasTranslation: true,
                        isViewingTranslated,
                        sourceLabel: translationResult.sourceLabel,
                        targetLabel: translationResult.targetLabel,
                        engineLabel: translationResult.engineLabel,
                        onToggleView: handleToggleTranslationView,
                      }
                    : null
                }
                onFileParsed={handleFileParsed}
                onStartPasteText={() => {
                  setActiveTab('edit');
                  setEditorFocusNonce((n) => n + 1);
                }}
                latestSavedDoc={libraryDocs[0] || null}
                onResumeSavedSession={(doc) => handleOpenLibraryDocument(doc, false)}
                onboardingSamples={onboardingSamples}
                onSelectSample={handleSelectPreset}
              />
            ) : (
              <div className="mx-auto w-full max-w-[72ch] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xs transition-colors sm:p-8">
                <TextEditor
                  title={documentTitle}
                  onTitleChange={setDocumentTitle}
                  text={documentText}
                  onTextChange={handleTextChange}
                  onFileParsed={handleFileParsed}
                  onSwitchToReader={() => setActiveTab('read')}
                  wordCount={documentData.totalWords}
                  charCount={documentData.totalChars}
                  autoFocusEditor={editorFocusNonce > 0}
                  theme={activeTheme}
                />
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Slide-Over Voice, Normalization & Accessibility Settings Drawer */}
      {isSettingsDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Voice and Accessibility Settings"
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSettingsDrawerOpen(false);
          }}
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Voice, Normalization &amp; Accessibility
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Adjust reading speed, voice engine, themes, ruler &amp; normalization
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsDrawerOpen(false)}
                aria-label="Close Settings Drawer"
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="vox-scroll flex-1 overflow-y-auto p-4">
              <ControlDock
                playbackProps={{
                  isSupported: speechSupported && voicesSupported,
                  status,
                  isGeneratingAudio,
                  isSystemSpeechActive,
                  analyserNode,
                  speechError,
                  telemetry,
                  languages,
                  selectedLanguageCode,
                  onSelectLanguage: handleManualLanguageSelect,
                  voicesForSelectedLanguage,
                  selectedVoice,
                  selectedVoiceId,
                  onSelectVoice: handleManualVoiceSelect,
                  onSwitchToSystemFallback: switchToSystemFallback,
                  autoDetectLanguage,
                  onToggleAutoDetectLanguage: (checked) => {
                    setAutoDetectLanguage(checked);
                    if (checked) {
                      setIsManualVoiceLocked(false);
                      applyAutoVoiceSelection(activeReadingText, true);
                    }
                  },
                  autoSwitchParagraphVoice,
                  onToggleAutoSwitchParagraphVoice: setAutoSwitchParagraphVoice,
                  detectionInfo,
                  isManualVoiceLocked,
                  onAutoMatchVoice: handleAutoMatchVoice,
                  voiceRuntimeStatus,
                  downloadProgress,
                  activeDownloadKey,
                  onCancelDownload: cancelActiveDownload,
                  onDownloadSelectedModel: downloadVoiceModel,
                  modelActionError,
                  onOpenModelManager: () => setIsModelManagerOpen(true),
                  onPreviewVoice: handlePreviewVoice,
                  isPreviewing,
                  rate,
                  onRateChange: setRate,
                  pitch,
                  onPitchChange: setPitch,
                  sentenceDelayMs,
                  onSentenceDelayChange: setSentenceDelayMs,
                  onTogglePlayPause: togglePlayPause,
                  onStop: stop,
                  onPrevSentence: prevSentence,
                  onNextSentence: nextSentence,
                  onPrevParagraph: prevParagraph,
                  onNextParagraph: nextParagraph,
                  hasText: documentData.sentences.length > 0,
                }}
                normalizationSettings={effectiveNormalizationSettings}
                onNormalizationChange={setNormalizationSettings}
                onOpenDictionary={() => {
                  setDictionaryPrefill('');
                  setIsDictionaryOpen(true);
                }}
                dictionaryCount={customDictionary.length}
                previewSentence={
                  documentData.sentences[telemetry.activeSentenceIndex] ||
                  documentData.sentences[0] ||
                  null
                }
                customDictionary={customDictionary}
                acronyms={effectiveAcronyms}
                accessibility={accessibility}
                onAccessibilityChange={setAccessibility}
                onSaveToLibrary={() => handleSaveToLibrary()}
                onOpenExport={() => setIsExportOpen(true)}
                hasText={documentData.sentences.length > 0}
                justSaved={justSaved}
              />
            </div>
          </div>
        </div>
      )}

      {/* Quick Upload Modal */}
      {isUploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <h2
                  id="upload-modal-title"
                  className="text-base font-semibold text-[var(--text-primary)]"
                >
                  Import Document
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Extract readable text locally from TXT, MD, PDF, or DOCX files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                aria-label="Close Upload Dialog"
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5">
              <UploadZone onFileParsed={handleFileParsed} />
            </div>
          </div>
        </div>
      )}

      {/* Pronunciation Dictionary & Acronyms Modal */}
      <PronunciationModal
        isOpen={isDictionaryOpen}
        onClose={() => {
          setIsDictionaryOpen(false);
          setDictionaryPrefill('');
        }}
        dictionary={customDictionary}
        onChangeDictionary={setCustomDictionary}
        acronyms={acronyms}
        onChangeAcronyms={setAcronyms}
        prefillTerm={dictionaryPrefill}
        onRuleAdded={(term, pronunciation) =>
          addToast(`Pronunciation rule added: "${term}" → "${pronunciation}"`, 'success')
        }
      />

      {/* Saved Reading Library Drawer */}
      <LibraryDrawer
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        documents={libraryDocs}
        storageSource={storageSource}
        activeDocumentId={activeLibraryDocId}
        currentTitle={documentTitle}
        currentWordCount={documentData.totalWords}
        onSaveCurrent={handleSaveToLibrary}
        onOpenDocument={handleOpenLibraryDocument}
        onDeleteDocument={handleDeleteLibraryDocument}
      />

      {/* Keyboard Shortcuts Modal */}
      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* Audio Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        documentTitle={
          isTranslatedViewActive
            ? `${documentTitle} (${translationResult.targetLabel})`
            : documentTitle
        }
        speechChunks={exportSpeechChunks}
        selectedVoice={selectedVoice}
        piperVoices={piperVoices}
        detectedLanguageLocale={detectedLanguage?.locale || 'en-US'}
        isMixedScript={Boolean(detectedLanguage?.isMixedScript)}
        autoSwitchLanguage={autoDetectLanguage && autoSwitchParagraphVoice}
        rate={rate}
        pitch={pitch}
        sentenceDelayMs={sentenceDelayMs}
        onStopActivePlayback={() => stopAllSpeech(false)}
      />

      {/* Two-Tier Client-Side Piper Voices & Storage Modal */}
      <ModelManagerModal
        isOpen={isModelManagerOpen}
        onClose={() => setIsModelManagerOpen(false)}
        systemVoiceCount={systemVoiceCount}
        wasmSupported={wasmSupported}
        cachedPiperList={cachedPiperList}
        downloadProgress={downloadProgress}
        modelActionError={modelActionError}
        selectedVoice={selectedVoice}
        onDownloadVoice={downloadVoiceModel}
        onRemovePiperModel={removePiperModel}
        onClearAllModels={clearAllModels}
      />

      {/* Full-Viewport File Drag & Drop Overlay */}
      {isGlobalDragging && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 backdrop-blur-sm transition-opacity"
        >
          <div className="flex max-w-md flex-col items-center rounded-3xl border-2 border-dashed border-[var(--accent-primary)] bg-[var(--bg-surface)] px-8 py-10 text-center shadow-2xl">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-sm">
              <Upload className="h-7 w-7" />
            </div>
            <p className="text-base font-bold text-[var(--text-primary)]">
              Drop your PDF, DOCX, TXT, or MD file to read aloud
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Text is extracted locally in your browser — nothing is uploaded to a server.
            </p>
          </div>
        </div>
      )}

      {/* Compact Glassmorphic Bottom Floating Playback Dock (Active Reading Workspace) */}
      <FloatingPlaybackDock
        isSupported={speechSupported && voicesSupported}
        status={status}
        isGeneratingAudio={isGeneratingAudio}
        isSystemSpeechActive={isSystemSpeechActive}
        analyserNode={analyserNode}
        telemetry={telemetry}
        rate={rate}
        onRateChange={setRate}
        voicesForSelectedLanguage={voicesForSelectedLanguage}
        selectedVoiceId={selectedVoiceId}
        selectedLanguageCode={selectedLanguageCode}
        onSelectVoice={handleManualVoiceSelect}
        onTogglePlayPause={togglePlayPause}
        onStop={stop}
        onPrevSentence={prevSentence}
        onNextSentence={nextSentence}
        onOpenSettings={() => setIsSettingsDrawerOpen(true)}
        voicePrepStatus={voicePrepStatus}
        hasText={hasActiveText}
        theme={activeTheme}
      />

      {/* Document Summarizer Modal */}
      <SummaryModal
        isOpen={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        documentTitle={
          isTranslatedViewActive
            ? `${documentTitle} (${translationResult.targetLabel})`
            : documentTitle
        }
        activeText={activeReadingText}
        activeLocale={detectedLanguage?.locale || selectedLanguageCode || 'en-US'}
        resolveVoiceForLocale={resolveVoiceForLocale}
        onReadSummaryAloud={(opts) => {
          if (opts?.targetLocale) {
            autoSelectVoiceForLocale(opts.targetLocale);
          }
          readSummaryAloud(opts);
        }}
        onStopSummaryPlayback={handleStopSummaryPlayback}
        onLoadSummaryIntoReader={(summaryText, targetLoc) => {
          handleTextChange(summaryText);
          setDocumentTitle(`Summary — ${documentTitle || 'Document'}`);
          setActiveTab('read');
          if (targetLoc) {
            autoSelectVoiceForLocale(targetLoc);
          }
        }}
      />

      {/* Ask Doubts AI Tutor Drawer */}
      <DoubtChatDrawer
        isOpen={isDoubtChatOpen}
        onClose={() => setIsDoubtChatOpen(false)}
        documentTitle={
          isTranslatedViewActive
            ? `${documentTitle} (${translationResult.targetLabel})`
            : documentTitle
        }
        activeText={activeReadingText}
        activeLocale={detectedLanguage?.locale || selectedLanguageCode || 'en-US'}
        initialSelectionPrompt={doubtSelectionPrompt}
        onConsumeInitialSelectionPrompt={() => setDoubtSelectionPrompt('')}
        onSpeakReply={(replyText) => {
          speakCustomSnippet(replyText);
        }}
        onStopSpeech={() => stopAllSpeech(false)}
        isSpeechPlaying={status === 'playing'}
        onJumpToParagraph={(paragraphIndex) => {
          const firstSentence = documentData.sentences.find(
            (s) => s.paragraphIndex === paragraphIndex
          );
          if (firstSentence) {
            setActiveTab('read');
            setIsDoubtChatOpen(false);
            window.setTimeout(() => {
              jumpToSentence(firstSentence.index, false);
            }, 60);
          }
        }}
      />

      {/* Subtle Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
