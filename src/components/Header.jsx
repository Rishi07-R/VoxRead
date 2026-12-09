import React from 'react';
import {
  Volume2,
  Bookmark,
  Keyboard,
  Cpu,
  BookOpen,
  FilePlus2,
  MessageSquareText,
  SlidersHorizontal,
} from 'lucide-react';

export default function Header({
  activeTitle = '',
  onTitleChange,
  hasActiveWorkspace = false,
  hasActiveText = false,
  onNewDocument,
  onOpenLibrary,
  onOpenDoubtChat,
  onOpenSettings,
  onOpenDictionary,
  onOpenModels,
  onOpenShortcuts,
  libraryCount = 0,
  dictionaryCount = 0,
  cachedPiperCount = 0,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] backdrop-blur-md transition-colors">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Left Group: Brand Mark + Editable Document Title + New Document */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs">
            <Volume2 className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-bold tracking-tight">VoxRead</span>
              {hasActiveWorkspace ? (
                <>
                  <span aria-hidden="true" className="hidden text-sm opacity-35 sm:inline">
                    /
                  </span>
                  <input
                    id="header-doc-title-input"
                    type="text"
                    value={activeTitle}
                    onChange={(e) => onTitleChange?.(e.target.value)}
                    placeholder="Untitled Document"
                    aria-label="Document title"
                    className="min-h-8 min-w-[140px] max-w-[280px] flex-1 truncate rounded-lg border border-transparent bg-[var(--bg-surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none sm:text-sm"
                  />
                  {onNewDocument && (
                    <button
                      type="button"
                      onClick={onNewDocument}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)] active:scale-95"
                    >
                      <FilePlus2
                        className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                      <span className="hidden sm:inline">New Document</span>
                      <span className="sm:hidden">New</span>
                    </button>
                  )}
                </>
              ) : (
                <span className="hidden rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)] sm:inline-block">
                  Editorial Studio
                </span>
              )}
            </div>
            {!hasActiveWorkspace && (
              <p className="text-xs text-[var(--text-secondary)]">
                Listen. Follow. Understand.
              </p>
            )}
          </div>
        </div>

        {/* Right Group: Library, Ask Doubts, Settings & Utility Tools */}
        <nav
          aria-label="Workspace navigation"
          className="flex flex-wrap items-center gap-2"
        >
          {/* Library */}
          <button
            type="button"
            onClick={onOpenLibrary}
            aria-label="Open Saved Library"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)]"
          >
            <Bookmark
              className="h-4 w-4 text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Library</span>
            {libraryCount > 0 && (
              <span className="rounded-full bg-[var(--bg-surface-muted)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
                {libraryCount}
              </span>
            )}
          </button>

          {/* Ask Doubts (muted/disabled cleanly until a document is loaded) */}
          {onOpenDoubtChat && (
            <button
              type="button"
              disabled={!hasActiveText}
              onClick={onOpenDoubtChat}
              title={hasActiveText ? 'Open Ask Doubts AI Tutor' : 'Load a document first'}
              aria-label="Open Ask Doubts AI Tutor"
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                hasActiveText
                  ? 'border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:opacity-90 active:scale-95'
                  : 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] opacity-50'
              }`}
            >
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
              <span>Ask Doubts</span>
            </button>
          )}

          {/* Accessibility & Voice Settings Drawer */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Accessibility Settings"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)] active:scale-95"
          >
            <SlidersHorizontal
              className="h-4 w-4 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <span className="hidden md:inline">Accessibility Settings</span>
            <span className="md:hidden">Settings</span>
          </button>

          {/* Compact Utility Icons: Dictionary, Piper Storage, Shortcuts */}
          <button
            type="button"
            onClick={onOpenDictionary}
            aria-label="Open Pronunciation Dictionary"
            title="Pronunciation Dictionary"
            className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            {dictionaryCount > 0 && (
              <span className="text-[10px] font-bold text-[var(--accent-text)]">
                {dictionaryCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenModels}
            aria-label="Manage Piper Voice Models"
            title="Piper Offline AI Voices"
            className="hidden min-h-10 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            <Cpu className="h-4 w-4" aria-hidden="true" />
            {cachedPiperCount > 0 && (
              <span className="text-[10px] font-bold text-emerald-600">
                {cachedPiperCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            aria-label="Keyboard Shortcuts"
            title="Keyboard Shortcuts"
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            <Keyboard className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      </div>
    </header>
  );
}
