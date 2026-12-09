import React, { useState, useEffect } from 'react';
import { X, Plus, Pencil, Trash2, Check, BookOpen, RotateCcw } from 'lucide-react';
import { DEFAULT_ACRONYMS } from '../utils/textNormalizer';

export default function PronunciationModal({
  isOpen,
  onClose,
  dictionary,
  onChangeDictionary,
  acronyms,
  onChangeAcronyms,
  prefillTerm = '',
  onRuleAdded,
}) {
  const [activeTab, setActiveTab] = useState('custom'); // 'custom' | 'acronyms'
  const [term, setTerm] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editTerm, setEditTerm] = useState('');
  const [editPronunciation, setEditPronunciation] = useState('');
  const [acronymKey, setAcronymKey] = useState('');
  const [acronymExpansion, setAcronymExpansion] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (prefillTerm) {
      setActiveTab('custom');
      setTerm(prefillTerm);
    }
  }, [isOpen, prefillTerm]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddEntry = (e) => {
    e.preventDefault();
    const cleanTerm = term.trim();
    const cleanPron = pronunciation.trim();
    if (!cleanTerm || !cleanPron) return;

    const newEntry = {
      id: `dict_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      term: cleanTerm,
      pronunciation: cleanPron,
    };
    onChangeDictionary([newEntry, ...dictionary]);
    onRuleAdded?.(cleanTerm, cleanPron);
    setTerm('');
    setPronunciation('');
  };

  const handleStartEdit = (entry) => {
    setEditingId(entry.id);
    setEditTerm(entry.term);
    setEditPronunciation(entry.pronunciation);
  };

  const handleSaveEdit = (id) => {
    if (!editTerm.trim() || !editPronunciation.trim()) return;
    onChangeDictionary(
      dictionary.map((item) =>
        item.id === id
          ? { ...item, term: editTerm.trim(), pronunciation: editPronunciation.trim() }
          : item
      )
    );
    setEditingId(null);
  };

  const handleDeleteEntry = (id) => {
    onChangeDictionary(dictionary.filter((item) => item.id !== id));
  };

  const handleAddAcronym = (e) => {
    e.preventDefault();
    const k = acronymKey.trim();
    const v = acronymExpansion.trim();
    if (!k || !v) return;
    onChangeAcronyms({ ...acronyms, [k]: v });
    onRuleAdded?.(k, v);
    setAcronymKey('');
    setAcronymExpansion('');
  };

  const handleDeleteAcronym = (key) => {
    const next = { ...acronyms };
    delete next[key];
    onChangeAcronyms(next);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pronunciation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="pronunciation-modal-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Pronunciation Dictionary &amp; Acronyms
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Customize how words and technical acronyms are spoken without changing display text.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pronunciation Dictionary"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-5 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('custom')}
            className={`min-h-10 border-b-2 px-4 text-xs font-semibold transition ${
              activeTab === 'custom'
                ? 'border-[var(--accent-primary)] text-[var(--accent-text)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Custom Dictionary ({dictionary.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('acronyms')}
            className={`min-h-10 border-b-2 px-4 text-xs font-semibold transition ${
              activeTab === 'acronyms'
                ? 'border-[var(--accent-primary)] text-[var(--accent-text)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Technical Acronyms ({Object.keys(acronyms).length})
          </button>
        </div>

        {/* Body */}
        <div className="vox-scroll flex-1 overflow-y-auto p-5">
          {activeTab === 'custom' ? (
            <div className="space-y-4">
              <form onSubmit={handleAddEntry} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input
                  type="text"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="Written word (e.g. VoxRead)"
                  aria-label="Written word"
                  className="min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={pronunciation}
                  onChange={(e) => setPronunciation(e.target.value)}
                  placeholder="Spoken as (e.g. Vox Reed)"
                  aria-label="Spoken pronunciation"
                  className="min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!term.trim() || !pronunciation.trim()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </button>
              </form>

              {dictionary.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-6 text-center text-xs text-[var(--text-secondary)]">
                  No custom entries yet. Add specialized names, domain terms, or symbols above.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
                  {dictionary.map((entry) => {
                    const isEditing = editingId === entry.id;
                    return (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editTerm}
                              onChange={(e) => setEditTerm(e.target.value)}
                              aria-label="Edit term"
                              className="min-h-10 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]"
                            />
                            <input
                              type="text"
                              value={editPronunciation}
                              onChange={(e) => setEditPronunciation(e.target.value)}
                              aria-label="Edit pronunciation"
                              className="min-h-10 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(entry.id)}
                              aria-label="Save entry"
                              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {entry.term}
                              </span>
                              <span className="text-[var(--text-secondary)]" aria-hidden="true">
                                →
                              </span>
                              <span className="text-[var(--accent-text)]">{entry.pronunciation}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(entry)}
                                aria-label={`Edit ${entry.term}`}
                                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry(entry.id)}
                                aria-label={`Delete ${entry.term}`}
                                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--text-secondary)]">
                  Case-sensitive uppercase acronyms expanded when &ldquo;Expand Tech Acronyms&rdquo; is enabled.
                </p>
                <button
                  type="button"
                  onClick={() => onChangeAcronyms(DEFAULT_ACRONYMS)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Defaults
                </button>
              </div>

              <form onSubmit={handleAddAcronym} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input
                  type="text"
                  value={acronymKey}
                  onChange={(e) => setAcronymKey(e.target.value)}
                  placeholder="Acronym (e.g. gRPC)"
                  aria-label="Acronym"
                  className="min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={acronymExpansion}
                  onChange={(e) => setAcronymExpansion(e.target.value)}
                  placeholder="Spoken expansion (e.g. G R P C)"
                  aria-label="Spoken expansion"
                  className="min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!acronymKey.trim() || !acronymExpansion.trim()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Save
                </button>
              </form>

              <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
                {Object.entries(acronyms).map(([key, val]) => (
                  <li
                    key={key}
                    className="flex items-center justify-between gap-2 px-3.5 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[var(--bg-surface-muted)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {key}
                      </span>
                      <span className="text-[var(--text-secondary)]" aria-hidden="true">
                        →
                      </span>
                      <span className="text-[var(--accent-text)]">{val}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAcronym(key)}
                      aria-label={`Remove acronym ${key}`}
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
