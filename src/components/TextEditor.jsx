import React, { useEffect, useRef } from 'react';
import { ClipboardPaste, Trash2, BookOpenCheck } from 'lucide-react';
import UploadZone from './UploadZone';

export default function TextEditor({
  title,
  onTitleChange,
  text,
  onTextChange,
  onFileParsed,
  onSwitchToReader,
  wordCount,
  charCount,
  autoFocusEditor = false,
  theme = null,
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    if (autoFocusEditor && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocusEditor]);
  const handlePasteFromClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        onTextChange(clipText);
      }
    } catch {
      // Clipboard API may be blocked without permission; users can still Ctrl+V directly in textarea
    }
  };

  return (
    <div className="space-y-4">
      {/* File Upload Dropzone */}
      <UploadZone onFileParsed={onFileParsed} compact theme={theme} />

      {/* Title Input */}
      <div>
        <label
          htmlFor="doc-title-input"
          className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase"
        >
          Document Title
        </label>
        <input
          id="doc-title-input"
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Enter a title for this reading session..."
          className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] placeholder:opacity-55 focus:border-[var(--accent-primary)] focus:outline-none"
        />
      </div>

      {/* Textarea Editor */}
      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="doc-text-editor"
            className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase"
          >
            Written Content
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-muted)]"
            >
              <ClipboardPaste
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              Paste
            </button>
            <button
              type="button"
              onClick={() => onTextChange('')}
              disabled={!text}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:text-red-500 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        <textarea
          ref={textareaRef}
          id="doc-text-editor"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          rows={13}
          placeholder="Paste or type articles, study notes, Markdown notices, pipe/tab tables, or multilingual text here..."
          className="vox-scroll w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 font-sans text-sm leading-relaxed text-[var(--text-primary)] placeholder:opacity-55 focus:border-[var(--accent-primary)] focus:outline-none"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
            <span>{wordCount.toLocaleString()} words</span>
            <span aria-hidden="true">•</span>
            <span>{charCount.toLocaleString()} characters</span>
          </div>

          <button
            type="button"
            onClick={onSwitchToReader}
            disabled={!text.trim()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-contrast)] shadow-xs transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
          >
            <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
            Read Aloud
          </button>
        </div>
      </div>
    </div>
  );
}
