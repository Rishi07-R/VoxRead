import React from 'react';
import { Eye, Focus, Highlighter } from 'lucide-react';

const THEMES = [
  { id: 'cream', label: 'Warm Paper', swatchBg: '#FBF8F3', swatchText: '#B45309' },
  { id: 'light', label: 'Clean Light', swatchBg: '#FFFFFF', swatchText: '#2563EB' },
  { id: 'dark', label: 'Dark Slate', swatchBg: '#0F172A', swatchText: '#F59E0B' },
  { id: 'contrast', label: 'High Contrast', swatchBg: '#000000', swatchText: '#FFFF00' },
];

const LINE_SPACING_OPTIONS = [
  { id: 'normal', label: 'Normal' },
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'extra', label: 'Extra Wide' },
];

export default function AccessibilityPanel({ accessibility, onChange }) {
  const updateField = (field, value) => {
    onChange((prev) => ({
      ...prev,
      [field]: typeof value === 'function' ? value(prev[field]) : value,
    }));
  };

  return (
    <div className="space-y-4">
      {/* Reading Themes */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-[var(--text-primary)]">
          Reading Theme
        </span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Reading theme">
          {THEMES.map((theme) => {
            const active = accessibility.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateField('theme', theme.id)}
                className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[10px] font-bold"
                  style={{
                    backgroundColor: theme.swatchBg,
                    color: theme.swatchText,
                  }}
                >
                  Aa
                </span>
                <span className="truncate">{theme.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Font Size Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="font-size-slider" className="font-semibold text-[var(--text-primary)]">
            Font Size
          </label>
          <span className="rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 font-mono font-semibold text-[var(--text-primary)]">
            {accessibility.fontSize}px
          </span>
        </div>
        <input
          id="font-size-slider"
          type="range"
          min="16"
          max="32"
          step="1"
          value={accessibility.fontSize}
          onChange={(e) => updateField('fontSize', parseInt(e.target.value, 10))}
          className="vox-slider w-full"
        />
      </div>

      {/* Line Spacing */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-[var(--text-primary)]">
          Line Spacing
        </span>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Line spacing">
          {LINE_SPACING_OPTIONS.map((opt) => {
            const active = accessibility.lineSpacing === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => updateField('lineSpacing', opt.id)}
                className={`min-h-11 rounded-lg border px-2 text-xs font-medium transition ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggles: Letter Spacing, Bionic Reading, Focus Mode */}
      <div className="space-y-1.5 pt-1">
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 transition hover:bg-[var(--bg-surface-muted)]">
          <div>
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Wide Letter Spacing
            </span>
            <span className="block text-[11px] text-[var(--text-secondary)]">
              Improves character separation for dyslexia
            </span>
          </div>
          <input
            type="checkbox"
            checked={accessibility.wideLetterSpacing}
            onChange={() =>
              updateField('wideLetterSpacing', !accessibility.wideLetterSpacing)
            }
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
        </label>

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 transition hover:bg-[var(--bg-surface-muted)]">
          <div className="flex items-start gap-2">
            <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <div>
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                Bionic Reading Mode
              </span>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                Bolds word prefixes to guide visual fixation
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={accessibility.bionicReading}
            onChange={() => updateField('bionicReading', !accessibility.bionicReading)}
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
        </label>

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 transition hover:bg-[var(--bg-surface-muted)]">
          <div className="flex items-start gap-2">
            <Focus className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <div>
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                Reading Focus Mode
              </span>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                Highlights active sentence, dims surroundings
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={accessibility.focusMode}
            onChange={() => updateField('focusMode', !accessibility.focusMode)}
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
        </label>

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 transition hover:bg-[var(--bg-surface-muted)]">
          <div className="flex items-start gap-2">
            <Highlighter className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <div>
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                Dyslexia Reading Ruler
              </span>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                Screen mask guide band tracking active line
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(accessibility.readingRuler)}
            onChange={() => updateField('readingRuler', !accessibility.readingRuler)}
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
        </label>
      </div>
    </div>
  );
}
