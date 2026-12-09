import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let supabaseClient = null;
if (isSupabaseConfigured) {
  try {
    supabaseClient = createClient(supabaseUrl, supabaseAnonKey);
  } catch (err) {
    console.warn('Supabase initialization failed; falling back to localStorage:', err);
    supabaseClient = null;
  }
}

const LOCAL_LIBRARY_KEY = 'voxread_library_documents_v1';
const TABLE_NAME = 'voxread_documents';

function readLocalDocuments() {
  try {
    const raw = window.localStorage.getItem(LOCAL_LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDocuments(docs) {
  try {
    window.localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(docs));
  } catch (err) {
    console.warn('Failed to persist library documents to localStorage:', err);
  }
}

/**
 * Fetches saved documents ordered by most recently accessed/updated.
 * Uses Supabase when configured, with automatic localStorage fallback.
 */
export async function fetchLibraryDocuments() {
  const localDocs = readLocalDocuments();

  if (!supabaseClient) {
    return {
      documents: localDocs.sort((a, b) => new Date(b.lastAccessedAt || b.updatedAt) - new Date(a.lastAccessedAt || a.updatedAt)),
      source: 'local',
    };
  }

  try {
    const { data, error } = await supabaseClient
      .from(TABLE_NAME)
      .select('*')
      .order('last_accessed_at', { ascending: false });

    if (error) throw error;

    const normalized = (data || []).map((row) => ({
      id: row.id,
      title: row.title,
      text: row.text,
      lastSentenceIndex: row.last_sentence_index ?? 0,
      totalSentences: row.total_sentences ?? 0,
      wordCount: row.word_count ?? 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastAccessedAt: row.last_accessed_at,
    }));

    return { documents: normalized, source: 'supabase' };
  } catch (err) {
    console.warn('Supabase fetch failed; falling back to localStorage:', err);
    return {
      documents: localDocs.sort((a, b) => new Date(b.lastAccessedAt || b.updatedAt) - new Date(a.lastAccessedAt || a.updatedAt)),
      source: 'local',
    };
  }
}

export async function saveLibraryDocument(doc) {
  const now = new Date().toISOString();
  const payload = {
    id: doc.id || `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: (doc.title || 'Untitled Document').trim(),
    text: doc.text || '',
    lastSentenceIndex: Number.isFinite(doc.lastSentenceIndex) ? doc.lastSentenceIndex : 0,
    totalSentences: Number.isFinite(doc.totalSentences) ? doc.totalSentences : 0,
    wordCount: Number.isFinite(doc.wordCount) ? doc.wordCount : 0,
    createdAt: doc.createdAt || now,
    updatedAt: now,
    lastAccessedAt: now,
  };

  const localDocs = readLocalDocuments();
  const existingIdx = localDocs.findIndex((item) => item.id === payload.id);
  if (existingIdx >= 0) {
    localDocs[existingIdx] = { ...localDocs[existingIdx], ...payload };
  } else {
    localDocs.unshift(payload);
  }
  writeLocalDocuments(localDocs);

  if (supabaseClient) {
    try {
      const { error } = await supabaseClient.from(TABLE_NAME).upsert({
        id: payload.id,
        title: payload.title,
        text: payload.text,
        last_sentence_index: payload.lastSentenceIndex,
        total_sentences: payload.totalSentences,
        word_count: payload.wordCount,
        created_at: payload.createdAt,
        updated_at: payload.updatedAt,
        last_accessed_at: payload.lastAccessedAt,
      });
      if (error) throw error;
      return { document: payload, source: 'supabase' };
    } catch (err) {
      console.warn('Supabase save failed; stored in localStorage:', err);
    }
  }

  return { document: payload, source: 'local' };
}

export async function updateLibraryDocumentPosition(id, lastSentenceIndex, totalSentences) {
  if (!id) return;
  const now = new Date().toISOString();
  const localDocs = readLocalDocuments();
  const idx = localDocs.findIndex((item) => item.id === id);
  if (idx >= 0) {
    localDocs[idx] = {
      ...localDocs[idx],
      lastSentenceIndex,
      totalSentences: totalSentences ?? localDocs[idx].totalSentences,
      lastAccessedAt: now,
      updatedAt: now,
    };
    writeLocalDocuments(localDocs);
  }

  if (supabaseClient) {
    try {
      await supabaseClient
        .from(TABLE_NAME)
        .update({
          last_sentence_index: lastSentenceIndex,
          total_sentences: totalSentences,
          last_accessed_at: now,
          updated_at: now,
        })
        .eq('id', id);
    } catch {
      // Silent fallback; localStorage already updated
    }
  }
}

export async function deleteLibraryDocument(id) {
  const localDocs = readLocalDocuments().filter((item) => item.id !== id);
  writeLocalDocuments(localDocs);

  if (supabaseClient) {
    try {
      await supabaseClient.from(TABLE_NAME).delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase delete failed; removed from localStorage:', err);
    }
  }

  return localDocs;
}
