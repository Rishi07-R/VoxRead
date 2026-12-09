import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';

const SHORTCUTS = [
  { keys: 'Space', description: 'Play or Pause speech playback' },
  { keys: '← Left Arrow', description: 'Jump to previous sentence' },
  { keys: '→ Right Arrow', description: 'Jump to next sentence' },
  { keys: '↑ Up Arrow', description: 'Increase reading speed (+0.1x)' },
  { keys: '↓ Down Arrow', description: 'Decrease reading speed (-0.1x)' },
  { keys: 'B', description: 'Flag or unflag active sentence for review' },
  { keys: 'Escape', description: 'Stop playback and reset word focus' },
];

export default function ShortcutsModal({ isOpen, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2
              id="shortcuts-modal-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Keyboard Shortcuts"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
            {SHORTCUTS.map((item) => (
              <li
                key={item.keys}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm"
              >
                <span className="text-[var(--text-primary)]">{item.description}</span>
                <kbd className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2 py-1 font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {item.keys}
                </kbd>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            Global shortcuts are automatically paused while typing inside text inputs or editors.
          </p>
        </div>
      </div>
    </div>
  );
}
