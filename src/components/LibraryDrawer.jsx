import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  BookmarkPlus,
  Play,
  Trash2,
  Clock,
  Cloud,
  HardDrive,
} from 'lucide-react';

export default function LibraryDrawer({
  isOpen,
  onClose,
  documents,
  storageSource,
  activeDocumentId,
  currentTitle,
  currentWordCount,
  onSaveCurrent,
  onOpenDocument,
  onDeleteDocument,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [customSaveTitle, setCustomSaveTitle] = useState(currentTitle || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setCustomSaveTitle(currentTitle || '');
  }, [currentTitle, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.text.toLowerCase().includes(q)
    );
  }, [documents, searchQuery]);

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveCurrent(customSaveTitle.trim() || 'Untitled Document');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2
              id="library-drawer-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Saved Reading Library
            </h2>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              {storageSource === 'supabase' ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Synced with Supabase + Local Cache</span>
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                  <span>Saved locally in browser storage</span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Saved Library"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Save Current Document Form */}
        <form
          onSubmit={handleSave}
          className="space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4"
        >
          <label
            htmlFor="library-save-title"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Save Current Document ({currentWordCount.toLocaleString()} words)
          </label>
          <div className="flex gap-2">
            <input
              id="library-save-title"
              type="text"
              value={customSaveTitle}
              onChange={(e) => setCustomSaveTitle(e.target.value)}
              placeholder="Document title..."
              className="min-h-11 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSaving || currentWordCount === 0}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
            >
              <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
              Save
            </button>
          </div>
        </form>

        {/* Search Bar */}
        <div className="border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved documents..."
              aria-label="Search saved documents"
              className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] pr-3 pl-9 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </div>
        </div>

        {/* Document List */}
        <div className="vox-scroll flex-1 overflow-y-auto p-4">
          {filteredDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
              {documents.length === 0
                ? 'Your reading library is empty. Save any article or uploaded file to resume later.'
                : 'No saved documents match your search.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Recently Accessed ({filteredDocs.length})</span>
              </div>

              {filteredDocs.map((doc) => {
                const isActive = doc.id === activeDocumentId;
                const savedSentence = doc.lastSentenceIndex || 0;
                const totalSentences = doc.totalSentences || 0;
                const hasBookmark = savedSentence > 0 && totalSentences > 0;

                return (
                  <div
                    key={doc.id}
                    className={`rounded-xl border p-3.5 transition ${
                      isActive
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {doc.title}
                        </h3>
                        <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                          {doc.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc.id)}
                        aria-label={`Delete ${doc.title}`}
                        className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {(doc.wordCount || 0).toLocaleString()} words
                        {hasBookmark
                          ? ` • Sentence ${savedSentence + 1}/${totalSentences}`
                          : ''}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onOpenDocument(doc, false);
                            onClose();
                          }}
                          className="inline-flex min-h-9 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenDocument(doc, true);
                            onClose();
                          }}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          {hasBookmark ? 'Resume' : 'Listen'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
