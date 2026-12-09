import React, { useState, useMemo } from 'react';
import { BookOpen, Eye, ChevronDown } from 'lucide-react';
import { buildNormalizedSentenceSpeech, DEFAULT_NORMALIZATION_SETTINGS } from '../utils/textNormalizer';

const RULE_ITEMS = [
  {
    key: 'normalizeUrls',
    label: 'Naturalize URLs',
    hint: 'Speak "Link to example.com"',
  },
  {
    key: 'stripMarkdown',
    label: 'Clean Markdown Symbols',
    hint: 'Skip **, ###, __, backticks',
  },
  {
    key: 'expandAbbreviations',
    label: 'Expand Abbreviations',
    hint: 'e.g., i.e., w.r.t., w.e.f., Dept.',
  },
  {
    key: 'expandAcronyms',
    label: 'Expand Tech & Academic Acronyms',
    hint: 'API, DBMS, SQL, COE, CGPA, etc.',
  },
  {
    key: 'normalizeStemNotation',
    label: 'Speak STEM & Math Notation',
    hint: 'O(n^2) -> "big O of n squared", x^3, <=',
  },
  {
    key: 'convertTables',
    label: 'Speak Structured Tables',
    hint: 'Convert pipe/tab rows with headers',
  },
  {
    key: 'useCustomDictionary',
    label: 'Custom Dictionary',
    hint: 'Apply custom pronunciations',
  },
];

function renderDiffSegments(rawText, spokenText, spans, words) {
  if (!spokenText) {
    return (
      <span className="italic text-[#94A3B8]">
        (Structural row skipped during speech)
      </span>
    );
  }
  if (!spans || spans.length === 0) {
    return spokenText;
  }

  const pieces = [];
  let cursor = 0;

  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    if (sp.start > cursor) {
      pieces.push({
        key: `gap-${i}`,
        text: spokenText.slice(cursor, sp.start),
        changed: false,
      });
    }
    const chunk = spokenText.slice(sp.start, sp.end);
    const origWord = words?.[sp.localWordIndex]?.text || '';
    const changed = chunk.trim() !== origWord.trim();
    pieces.push({
      key: `span-${i}`,
      text: chunk,
      changed,
    });
    cursor = sp.end;
  }
  if (cursor < spokenText.length) {
    pieces.push({
      key: 'tail',
      text: spokenText.slice(cursor),
      changed: false,
    });
  }

  return pieces.map((p) =>
    p.changed ? (
      <mark
        key={p.key}
        className="rounded bg-[#EEF2FF] px-1 py-0.5 font-semibold text-[#4F46E5]"
      >
        {p.text}
      </mark>
    ) : (
      <React.Fragment key={p.key}>{p.text}</React.Fragment>
    )
  );
}

export default function NormalizationPanel({
  settings,
  onChange,
  onOpenDictionary,
  dictionaryCount = 0,
  previewSentence,
  customDictionary,
  acronyms,
}) {
  const [showDiffPreview, setShowDiffPreview] = useState(false);

  const toggleRule = (key) => {
    onChange((prev) => {
      const base = { ...DEFAULT_NORMALIZATION_SETTINGS, ...prev };
      return {
        ...base,
        [key]: !base[key],
      };
    });
  };

  const diffData = useMemo(() => {
    if (!previewSentence) return null;
    const result = buildNormalizedSentenceSpeech(
      previewSentence,
      settings,
      customDictionary,
      acronyms
    );
    return {
      raw: previewSentence.text,
      spoken: result.speechText,
      spans: result.spans,
      words: previewSentence.words || [],
    };
  }, [previewSentence, settings, customDictionary, acronyms]);

  return (
    <div className="space-y-3">
      {/* Master Toggle */}
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
        <div>
          <span className="block text-sm font-semibold text-[#0F172A]">
            Smart Speech Normalization
          </span>
          <span className="block text-xs text-[#64748B]">
            Enhances spoken audio while keeping display text intact
          </span>
        </div>
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={() => toggleRule('enabled')}
          className="h-5 w-5 accent-[#4F46E5]"
          aria-label="Enable Smart Speech Normalization"
        />
      </label>

      {/* Individual Rule Toggles */}
      <div
        className={`space-y-1 transition-opacity ${
          settings.enabled ? 'opacity-100' : 'pointer-events-none opacity-45'
        }`}
      >
        {RULE_ITEMS.map((rule) => (
          <label
            key={rule.key}
            className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 transition hover:bg-[#F8FAFC]"
          >
            <div>
              <span className="block text-xs font-medium text-[#0F172A]">
                {rule.label}
              </span>
              <span className="block text-[11px] text-[#64748B]">{rule.hint}</span>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings[rule.key])}
              onChange={() => toggleRule(rule.key)}
              disabled={!settings.enabled}
              className="h-4 w-4 accent-[#4F46E5]"
            />
          </label>
        ))}
      </div>

      {/* Live Before / After Spoken Diff Preview */}
      {diffData && (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
          <button
            type="button"
            onClick={() => setShowDiffPreview((prev) => !prev)}
            aria-expanded={showDiffPreview}
            className="flex min-h-10 w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-[#0F172A] transition hover:bg-[#F1F5F9]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-[#4F46E5]" aria-hidden="true" />
              Preview Spoken Text
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#64748B] transition-transform duration-150 ${
                showDiffPreview ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showDiffPreview && (
            <div className="space-y-2.5 border-t border-[#E2E8F0] bg-white p-3 text-xs">
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                  Before (Displayed Text)
                </div>
                <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2 font-mono text-[11px] leading-relaxed text-[#334155]">
                  {diffData.raw}
                </p>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-semibold tracking-wider text-[#4F46E5] uppercase">
                  After (Spoken Audio String)
                </div>
                <p className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/35 p-2 text-[11px] leading-relaxed text-[#0F172A]">
                  {renderDiffSegments(
                    diffData.raw,
                    diffData.spoken,
                    diffData.spans,
                    diffData.words
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onOpenDictionary}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] active:scale-95"
      >
        <BookOpen className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
        Manage Custom Dictionary &amp; Acronyms ({dictionaryCount})
      </button>
    </div>
  );
}
