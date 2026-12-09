import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  MessageSquareText,
  Send,
  Volume2,
  Square,
  Sparkles,
  Mic,
  MicOff,
  Trash2,
  KeyRound,
  BookOpen,
  Loader2,
  Quote,
} from 'lucide-react';
import { askDocumentQuestion } from '../utils/docChatEngine';
import { useLocalStorage } from '../hooks/useLocalStorage';

const STARTER_CHIPS = [
  'Explain this simply',
  'Key takeaways',
  'Important dates & formulas',
  'Generate 3 practice questions',
];

export default function DoubtChatDrawer({
  isOpen,
  onClose,
  documentTitle,
  activeText,
  activeLocale = 'en-US',
  initialSelectionPrompt = '',
  onConsumeInitialSelectionPrompt,
  onSpeakReply,
  onStopSpeech,
  isSpeechPlaying,
  onJumpToParagraph,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [selectionQuote, setSelectionQuote] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [autoSpeakReplies, setAutoSpeakReplies] = useLocalStorage(
    'voxread_chat_autospeak_v1',
    false
  );
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [geminiKey, setGeminiKey] = useLocalStorage('voxread_opt_gemini_key', '');
  const [groqKey, setGroqKey] = useLocalStorage('voxread_opt_groq_key', '');
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [isListeningMic, setIsListeningMic] = useState(false);

  const abortRef = useRef(null);
  const endOfMessagesRef = useRef(null);
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);

  const speechRecSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  // Sync speaking indicator when global speech stops
  useEffect(() => {
    if (!isSpeechPlaying) {
      setSpeakingMessageId(null);
    }
  }, [isSpeechPlaying]);

  // Handle opening with highlighted text selection ("Ask AI About Selection")
  useEffect(() => {
    if (!isOpen || !initialSelectionPrompt) return;
    setSelectionQuote(initialSelectionPrompt);
    onConsumeInitialSelectionPrompt?.();
    window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [isOpen, initialSelectionPrompt, onConsumeInitialSelectionPrompt]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isThinking]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const handleToggleMic = () => {
    if (!speechRecSupported) return;
    if (isListeningMic) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListeningMic(false);
      return;
    }

    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new Rec();
    rec.lang = activeLocale || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (ev) => {
      const transcript = Array.from(ev.results || [])
        .map((r) => r[0]?.transcript || '')
        .join(' ')
        .trim();
      if (transcript) {
        setInput(transcript);
      }
    };
    rec.onerror = () => setIsListeningMic(false);
    rec.onend = () => setIsListeningMic(false);

    recognitionRef.current = rec;
    setIsListeningMic(true);
    try {
      rec.start();
    } catch {
      setIsListeningMic(false);
    }
  };

  const handleListenMessage = (msg) => {
    if (speakingMessageId === msg.id && isSpeechPlaying) {
      onStopSpeech?.();
      setSpeakingMessageId(null);
      return;
    }
    setSpeakingMessageId(msg.id);
    onSpeakReply?.(msg.content);
  };

  const submitQuestion = async (questionText) => {
    const cleanQ = (questionText || '').trim();
    if (!cleanQ || isThinking) return;

    const quoteUsed = selectionQuote;
    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: cleanQ,
      quote: quoteUsed,
    };

    const assistantMsgId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSelectionQuote('');
    setIsThinking(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const historySnapshot = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await askDocumentQuestion({
        question: cleanQ,
        documentText: activeText,
        activeLocale,
        history: historySnapshot,
        selectionContext: quoteUsed,
        apiKeys: { geminiKey, groqKey },
        signal: controller.signal,
        onToken: (partial) => {
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === assistantMsgId);
            if (exists) {
              return prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: partial } : m
              );
            }
            return [
              ...prev,
              {
                id: assistantMsgId,
                role: 'assistant',
                content: partial,
                engineLabel: 'Tier 1 · On-Device Chrome AI',
                citations: [],
                definitions: [],
              },
            ];
          });
        },
      });

      if (controller.signal.aborted) return;

      const finalMsg = {
        id: assistantMsgId,
        role: 'assistant',
        content: res.answer,
        engineLabel: res.engineLabel,
        citations: res.citations || [],
        definitions: res.definitions || [],
      };

      setMessages((prev) => {
        const exists = prev.some((m) => m.id === assistantMsgId);
        if (exists) {
          return prev.map((m) => (m.id === assistantMsgId ? finalMsg : m));
        }
        return [...prev, finalMsg];
      });

      if (autoSpeakReplies && res.answer) {
        setSpeakingMessageId(assistantMsgId);
        onSpeakReply?.(res.answer);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: err?.message || 'Could not generate an answer. Please try again.',
          engineLabel: 'Error',
          citations: [],
          definitions: [],
          isError: true,
        },
      ]);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsThinking(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="doubt-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs">
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="doubt-drawer-title"
                className="text-sm font-bold text-[var(--text-primary)]"
              >
                Ask Doubts · AI Study Tutor
              </h2>
              <p className="max-w-[260px] truncate text-[11px] text-[var(--text-secondary)]">
                Grounded in: {documentTitle || 'Active Document'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowKeyConfig((prev) => !prev)}
              title="Optional free Gemini / Groq API key"
              aria-label="Configure optional API keys"
              className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border text-xs transition ${
                showKeyConfig || geminiKey || groqKey
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <KeyRound className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                setMessages([]);
                setIsThinking(false);
              }}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ask Doubts drawer"
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Auto-Speak Replies & Optional Free API Keys Bar */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={autoSpeakReplies}
                onChange={(e) => setAutoSpeakReplies(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>Auto-Speak Replies aloud</span>
            </label>
            <span className="text-[11px] text-[var(--text-secondary)]">
              {geminiKey || groqKey
                ? 'Free Cloud Tier Ready'
                : '0-Key Grounded Mode'}
            </span>
          </div>

          {showKeyConfig && (
            <div className="mt-2.5 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
              <p className="font-semibold text-[var(--text-primary)]">
                Optional Free Cloud AI Keys (stored locally in your browser)
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Works out-of-the-box without keys via on-device Chrome AI or grounded document retrieval. Add a free Gemini or Groq key only if you want generative rephrasing in any browser.
              </p>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="Optional Gemini API Key (AIza...)"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <input
                type="password"
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder="Optional Groq API Key (gsk_...)"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Messages & Starter Chips */}
        <div className="vox-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 && (
            <div className="space-y-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                Ask anything about the loaded text or PDF
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Replies cite exact paragraphs from your document and can be read aloud in your selected language voice.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => submitQuestion(chip)}
                    disabled={isThinking || !activeText?.trim()}
                    className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)] disabled:opacity-40"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isThisSpeaking = speakingMessageId === msg.id && isSpeechPlaying;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm ${
                    isUser
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : msg.isError
                        ? 'border border-red-400/40 bg-red-500/10 text-red-700'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                  }`}
                >
                  {msg.quote && (
                    <div className="mb-2 flex items-start gap-1.5 rounded-lg bg-black/15 px-2.5 py-1.5 text-[11px] opacity-90">
                      <Quote className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="line-clamp-2 italic">“{msg.quote}”</span>
                    </div>
                  )}

                  {!isUser && msg.engineLabel && (
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold tracking-wide text-[var(--accent-text)] uppercase">
                        {msg.engineLabel}
                      </span>
                    </div>
                  )}

                  <div className="whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </div>

                  {/* Plain-language key term definitions */}
                  {!isUser && Array.isArray(msg.definitions) && msg.definitions.length > 0 && (
                    <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs">
                      <div className="flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                        <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                        Term Reference
                      </div>
                      {msg.definitions.map((d, i) => (
                        <p key={i} className="text-[var(--text-primary)]">
                          <strong>{d.term}:</strong> {d.definition}{' '}
                          <span className="text-[10px] text-[var(--text-secondary)]">({d.source})</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Citation Badges + Listen to Answer */}
                  {!isUser && !msg.isError && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                      <div className="flex flex-wrap gap-1">
                        {(msg.citations || []).slice(0, 3).map((cit) => (
                          <button
                            key={cit.paraLabel}
                            type="button"
                            onClick={() => onJumpToParagraph?.(cit.paragraphIndex)}
                            title={cit.snippet}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-soft)]"
                          >
                            {cit.paraLabel}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleListenMessage(msg)}
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          isThisSpeaking
                            ? 'bg-red-600 text-white hover:bg-red-700'
                            : 'bg-[var(--accent-soft)] text-[var(--accent-text)] hover:opacity-85'
                        }`}
                      >
                        {isThisSpeaking ? (
                          <>
                            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Listen
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isThinking && (
            <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-3 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
              Searching document &amp; preparing grounded answer...
            </div>
          )}

          <div ref={endOfMessagesRef} />
        </div>

        {/* Quick Starter Chips when chat already started */}
        {messages.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-2">
            {STARTER_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => submitQuestion(chip)}
                disabled={isThinking}
                className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-text)] disabled:opacity-40"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(input);
          }}
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          {selectionQuote && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs text-[var(--accent-text)]">
              <span className="truncate">
                Asking about: <strong>“{selectionQuote}”</strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectionQuote('')}
                aria-label="Clear selected context"
                className="text-[var(--accent-text)] hover:opacity-75"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            {speechRecSupported && (
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={isListeningMic ? 'Stop voice input' : 'Ask doubt by voice'}
                title={isListeningMic ? 'Listening...' : 'Speak your question'}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border transition ${
                  isListeningMic
                    ? 'border-red-400/50 bg-red-500/10 text-red-600'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isListeningMic ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}

            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a doubt about this document..."
              disabled={isThinking}
              className="min-h-11 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none disabled:opacity-50"
            />

            <button
              type="submit"
              disabled={!input.trim() || isThinking}
              aria-label="Send question"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-[var(--accent-contrast)] shadow-xs transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
