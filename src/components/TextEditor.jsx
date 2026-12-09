import React from 'react';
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
}) {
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
      <UploadZone onFileParsed={onFileParsed} compact />

      {/* Title Input */}
      <div>
        <label
          htmlFor="doc-title-input"
          className="mb-1.5 block text-xs font-semibold tracking-wide text-[#64748B] uppercase"
        >
          Document Title
        </label>
        <input
          id="doc-title-input"
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Enter a title for this reading session..."
          className="min-h-11 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none"
        />
      </div>

      {/* Textarea Editor */}
      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="doc-text-editor"
            className="text-xs font-semibold tracking-wide text-[#64748B] uppercase"
          >
            Written Content
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
            >
              <ClipboardPaste className="h-3.5 w-3.5 text-[#4F46E5]" aria-hidden="true" />
              Paste
            </button>
            <button
              type="button"
              onClick={() => onTextChange('')}
              disabled={!text}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#64748B] transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        <textarea
          id="doc-text-editor"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          rows={14}
          placeholder="Paste or type articles, study notes, Markdown notices, pipe/tab tables, or multilingual text here..."
          className="vox-scroll w-full rounded-xl border border-[#E2E8F0] bg-white p-4 font-sans text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-[#64748B]">
            <span>{wordCount.toLocaleString()} words</span>
            <span aria-hidden="true">•</span>
            <span>{charCount.toLocaleString()} characters</span>
          </div>

          <button
            type="button"
            onClick={onSwitchToReader}
            disabled={!text.trim()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#4338CA] disabled:opacity-40"
          >
            <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
            Read Aloud
          </button>
        </div>
      </div>
    </div>
  );
}
