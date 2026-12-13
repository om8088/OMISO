import type {
  FlashcardMastery,
  KanjiFlashcard,
  KanjiInsight,
  LiveTurn,
  ReadingScale,
  ReadingTheme,
  StudyNote,
  TranslationResult,
  TranslationTone,
} from '../types/translation';
import { createEntryId } from './translator';

export const HISTORY_STORAGE_KEY = 'kotonoha.history.v1';
export const PHRASEBOOK_STORAGE_KEY = 'kotonoha.phrasebook.v1';
export const NOTES_STORAGE_KEY = 'kotonoha.notes.v1';
export const FLASHCARDS_STORAGE_KEY = 'omiso.flashcards.v1';
export const LIVE_TURNS_STORAGE_KEY = 'kotonoha.live_turns.v1';
export const KANJI_CACHE_STORAGE_KEY = 'kotonoha.kanji_cache.v1';
export const THEME_STORAGE_KEY = 'kotonoha.theme.v1';
export const SCALE_STORAGE_KEY = 'kotonoha.scale.v1';

export function addHistoryEntry(
  entries: TranslationResult[],
  next: TranslationResult,
  maxItems = 50,
): TranslationResult[] {
  const filtered = entries.filter(
    (item) => !(item.sourceText === next.sourceText && item.tone === next.tone),
  );
  return [next, ...filtered].slice(0, maxItems);
}

export function isPhraseSaved(
  saved: TranslationResult[],
  candidate: TranslationResult | null,
): boolean {
  if (!candidate) return false;
  return saved.some(
    (item) =>
      item.id === candidate.id ||
      (item.sourceText === candidate.sourceText && item.tone === candidate.tone),
  );
}

export function toggleSavedPhrase(
  saved: TranslationResult[],
  candidate: TranslationResult,
): { next: TranslationResult[]; isSaved: boolean } {
  const exists = isPhraseSaved(saved, candidate);
  if (exists) {
    return {
      next: saved.filter(
        (item) =>
          item.id !== candidate.id &&
          !(item.sourceText === candidate.sourceText && item.tone === candidate.tone),
      ),
      isSaved: false,
    };
  }
  return {
    next: [candidate, ...saved],
    isSaved: true,
  };
}

export function removeEntryById(
  entries: TranslationResult[],
  id: string,
): TranslationResult[] {
  return entries.filter((item) => item.id !== id);
}

export function filterTranslationEntries(
  entries: TranslationResult[],
  query: string,
  toneFilter: TranslationTone | 'all' = 'all',
): TranslationResult[] {
  const normalizedQuery = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (toneFilter !== 'all' && entry.tone !== toneFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      entry.sourceText.toLowerCase().includes(normalizedQuery) ||
      entry.english.toLowerCase().includes(normalizedQuery) ||
      entry.reading.toLowerCase().includes(normalizedQuery) ||
      entry.romaji.toLowerCase().includes(normalizedQuery) ||
      entry.detectedRegister.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function upsertStudyNote(notes: StudyNote[], nextNote: StudyNote): StudyNote[] {
  const existingIdx = notes.findIndex((n) => n.id === nextNote.id);
  if (existingIdx >= 0) {
    const updated = [...notes];
    updated.splice(existingIdx, 1);
    return [nextNote, ...updated];
  }
  return [nextNote, ...notes];
}

export function removeStudyNoteById(notes: StudyNote[], id: string): StudyNote[] {
  return notes.filter((n) => n.id !== id);
}

export function filterStudyNotes(notes: StudyNote[], query: string): StudyNote[] {
  const q = query.trim().toLowerCase();
  if (!q) return notes;
  return notes.filter(
    (n) =>
      n.title.toLowerCase().includes(q) ||
      n.japanese.toLowerCase().includes(q) ||
      n.reading.toLowerCase().includes(q) ||
      n.english.toLowerCase().includes(q) ||
      n.noteBody.toLowerCase().includes(q) ||
      n.tags.some((t) => t.toLowerCase().includes(q)),
  );
}

export function buildFlashcardFromKanjiInsight(
  insight: KanjiInsight,
  deckName = 'General Kanji',
): KanjiFlashcard {
  const firstCompound = insight.compounds[0];
  return {
    id: createEntryId('fc'),
    kanji: insight.kanji,
    meaning: insight.meaning,
    onyomi: insight.onyomi,
    kunyomi: insight.kunyomi,
    radical: insight.radical,
    components: insight.components,
    understandingNote: insight.understandingNote,
    exampleWord: firstCompound?.word ?? '',
    exampleReading: firstCompound?.reading ?? '',
    deckName: deckName.trim() || 'General Kanji',
    mastery: 'learning',
    createdAt: new Date().toISOString(),
  };
}

export function upsertFlashcard(
  cards: KanjiFlashcard[],
  nextCard: KanjiFlashcard,
): KanjiFlashcard[] {
  const existingIdx = cards.findIndex(
    (c) =>
      c.id === nextCard.id ||
      (c.kanji === nextCard.kanji &&
        c.deckName.toLowerCase() === nextCard.deckName.toLowerCase()),
  );
  if (existingIdx >= 0) {
    const updated = [...cards];
    const existing = updated[existingIdx];
    updated.splice(existingIdx, 1);
    return [
      {
        ...nextCard,
        id: existing.id,
        createdAt: existing.createdAt,
      },
      ...updated,
    ];
  }
  return [nextCard, ...cards];
}

export function removeFlashcardById(
  cards: KanjiFlashcard[],
  id: string,
): KanjiFlashcard[] {
  return cards.filter((c) => c.id !== id);
}

export function setFlashcardMastery(
  cards: KanjiFlashcard[],
  id: string,
  mastery: FlashcardMastery,
): KanjiFlashcard[] {
  return cards.map((c) => (c.id === id ? { ...c, mastery } : c));
}

export function loadStoredEntries(key: string): TranslationResult[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredEntries(key: string, entries: TranslationResult[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadStudyNotes(): StudyNote[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStudyNotes(notes: StudyNote[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Ignore quota errors
  }
}

export function loadLiveTurns(): LiveTurn[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(LIVE_TURNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLiveTurns(turns: LiveTurn[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LIVE_TURNS_STORAGE_KEY, JSON.stringify(turns.slice(0, 100)));
  } catch {
    // Ignore quota errors
  }
}

export function loadFlashcards(): KanjiFlashcard[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(FLASHCARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFlashcards(cards: KanjiFlashcard[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(FLASHCARDS_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // Ignore quota errors
  }
}

export function loadKanjiCache(): Record<string, KanjiInsight> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(KANJI_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveKanjiCache(cache: Record<string, KanjiInsight>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(KANJI_CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }
}

export function loadReadingTheme(): ReadingTheme {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'light';
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveReadingTheme(theme: ReadingTheme): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadReadingScale(): ReadingScale {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'large';
  }
  try {
    const raw = window.localStorage.getItem(SCALE_STORAGE_KEY);
    if (raw === 'normal' || raw === 'large' || raw === 'xl') {
      return raw;
    }
    return 'large';
  } catch {
    return 'large';
  }
}

export function saveReadingScale(scale: ReadingScale): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(SCALE_STORAGE_KEY, scale);
  } catch {
    // Ignore storage errors
  }
}

