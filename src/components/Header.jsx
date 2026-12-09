import React, { useState, useRef, useEffect } from 'react';
import {
  Volume2,
  ChevronDown,
  Upload,
  BookOpen,
  Bookmark,
  Keyboard,
  Check,
  Cpu,
  Sparkles,
} from 'lucide-react';

export default function Header({
  presets,
  activePresetId,
  onSelectPreset,
  onOpenUpload,
  onOpenSummary,
  onOpenDictionary,
  onOpenLibrary,
  onOpenModels,
  onOpenShortcuts,
  libraryCount = 0,
  dictionaryCount = 0,
  cachedPiperCount = 0,
  hasText = true,
}) {
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setPresetMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activePreset = presets.find((p) => p.id === activePresetId);

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-xs">
            <Volume2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-[#0F172A]">
                VoxRead
              </span>
              <span className="hidden rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#4F46E5] sm:inline-block">
                Assistive TTS
              </span>
            </div>
            <p className="text-xs text-[#64748B]">Listen. Follow. Understand.</p>
          </div>
        </div>

        {/* Navigation & Actions */}
        <nav
          aria-label="Workspace actions"
          className="flex flex-wrap items-center gap-2"
        >
          {/* Demo Presets Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setPresetMenuOpen((prev) => !prev)}
              aria-expanded={presetMenuOpen}
              aria-haspopup="listbox"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
            >
              <span className="max-w-[140px] truncate sm:max-w-[180px]">
                {activePreset ? activePreset.category : 'Demo Presets'}
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#64748B] transition-transform ${
                  presetMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {presetMenuOpen && (
              <div
                role="listbox"
                aria-label="Demo document presets"
                className="absolute right-0 mt-2 w-80 origin-top-right rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg sm:w-96"
              >
                <div className="px-3 py-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
                  Built-in Demo Presets
                </div>
                {presets.map((preset) => {
                  const isSelected = preset.id === activePresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelectPreset(preset);
                        setPresetMenuOpen(false);
                      }}
                      className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition ${
                        isSelected
                          ? 'bg-[#EEF2FF] text-[#4F46E5]'
                          : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="mt-0.5 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">
                            {preset.category}
                          </span>
                          {isSelected && (
                            <Check className="h-4 w-4 shrink-0 text-[#4F46E5]" />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          {preset.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upload Trigger */}
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
          >
            <Upload className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
            <span className="hidden sm:inline">Upload</span>
          </button>

          {/* Summarize Document */}
          {onOpenSummary && (
            <button
              type="button"
              onClick={onOpenSummary}
              disabled={!hasText}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/70 px-3.5 py-2 text-sm font-semibold text-[#4F46E5] transition hover:bg-[#EEF2FF] disabled:opacity-40"
              aria-label="Summarize Document"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Summarize</span>
            </button>
          )}

          {/* Pronunciation Dictionary */}
          <button
            type="button"
            onClick={onOpenDictionary}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
            aria-label="Open Pronunciation Dictionary"
          >
            <BookOpen className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
            <span className="hidden md:inline">Dictionary</span>
            {dictionaryCount > 0 && (
              <span className="rounded-full bg-[#EEF2FF] px-1.5 py-0.5 text-[11px] font-semibold text-[#4F46E5]">
                {dictionaryCount}
              </span>
            )}
          </button>

          {/* Saved Library */}
          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
            aria-label="Open Saved Library"
          >
            <Bookmark className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
            <span className="hidden sm:inline">Library</span>
            {libraryCount > 0 && (
              <span className="rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                {libraryCount}
              </span>
            )}
          </button>

          {/* Piper Voices & Storage */}
          <button
            type="button"
            onClick={onOpenModels}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
            aria-label="Manage Piper Voice Models"
          >
            <Cpu className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
            <span className="hidden md:inline">Piper Voices</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                cachedPiperCount > 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              {cachedPiperCount > 0 ? `${cachedPiperCount} cached` : 'Tier 1'}
            </span>
          </button>

          {/* Keyboard Shortcuts */}
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            aria-label="Keyboard Shortcuts"
            title="Keyboard Shortcuts"
          >
            <Keyboard className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      </div>
    </header>
  );
}
