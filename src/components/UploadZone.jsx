import React, { useState, useRef } from 'react';
import { Upload, ShieldCheck, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { parseUploadedFile } from '../utils/fileParser';

const FILE_BADGES = ['PDF', 'DOCX', 'TXT', 'MD'];

export default function UploadZone({ onFileParsed, compact = false, theme = null }) {
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastUploaded, setLastUploaded] = useState('');
  const fileInputRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return;
    setError('');
    setLastUploaded('');
    setIsLoading(true);
    try {
      const parsed = await parseUploadedFile(file);
      setLastUploaded(`${parsed.fileName} (${parsed.fileType})`);
      onFileParsed(parsed);
    } catch (err) {
      setError(err?.message || 'Could not extract text from the uploaded file.');
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  return (
    <div className="space-y-2.5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isLoading && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isLoading) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-label="Upload TXT, Markdown, PDF, or DOCX document"
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition ${
          isDragging
            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] hover:border-[var(--accent-primary)]'
        } ${compact ? 'px-4 py-4' : 'px-6 py-8'} ${
          isLoading ? 'pointer-events-none opacity-75' : ''
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,.pdf,.docx"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        {isLoading ? (
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-primary)]" />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Extracting text locally in your browser...
            </p>
            <p className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              100% client-side processing — files never leave your device
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-xs">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Drag &amp; drop a file here, or{' '}
              <span className="text-[var(--accent-text)] underline underline-offset-4">
                click to browse
              </span>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {FILE_BADGES.map((ext) => (
                <span
                  key={ext}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]"
                >
                  .{ext.toLowerCase()}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-400/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {lastUploaded && !error && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Loaded {lastUploaded}</span>
        </div>
      )}
    </div>
  );
}
