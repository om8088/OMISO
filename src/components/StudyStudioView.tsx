import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Check,
  Edit3,
  FileText,
  Languages,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { STARTER_KANJI_INSIGHTS } from '../data/kanjiSeeds';
import type {
  FlashcardMastery,
  KanjiFlashcard,
  KanjiInsight,
  LiveTurn,
  ReadingScale,
  StudyNote,
  TranslationResult,
} from '../types/translation';
import { filterStudyNotes } from '../utils/storage';
import {
  computeKanjiFrequency,
  computeWordFrequency,
  extractKanjiChars,
} from '../utils/studyAnalytics';
import { formatRelativeTimestamp } from '../utils/translator';
import { KanjiFlashcardsPanel } from './KanjiFlashcardsPanel';
import type { NoteDraftInput } from './NoteComposerModal';

export type StudyTab = 'notes' | 'words' | 'kanji' | 'flashcards';

interface StudyStudioViewProps {
  notes: StudyNote[];
  flashcards: KanjiFlashcard[];
  entries: TranslationResult[];
  liveTurns: LiveTurn[];
  readingScale: ReadingScale;
  kanjiCache: Record<string, KanjiInsight>;
  activeTab: StudyTab;
  selectedKanji: string | null;
  surfaceClass: string;
  onTabChange: (tab: StudyTab) => void;
  onSelectKanji: (kanji: string) => void;
  onCacheKanji: (insight: KanjiInsight) => void;
  onOpenNoteComposer: (draft: NoteDraftInput) => void;
  onDeleteNote: (id: string) => void;
  onAddFlashcardFromKanji: (insight: KanjiInsight) => void;
  onAddFlashcard: (card: KanjiFlashcard) => void;
  onAddStarterDeck: () => void;
  onAddTrackedDeck: () => void;
  onSetFlashcardMastery: (id: string, mastery: FlashcardMastery) => void;
  onDeleteFlashcard: (id: string) => void;
  onOpenInTranslator: (japaneseText: string) => void;
}

const NOTE_PROSE_SCALE: Record<ReadingScale, string> = {
  normal: 'text-sm leading-relaxed',
  large: 'text-base leading-[1.7]',
  xl: 'text-lg leading-[1.75]',
};

const SOURCE_LABEL: Record<StudyNote['source'], string> = {
  translator: 'Translator',
  live: 'Live Audio',
  kanji: 'Kanji Study',
  manual: 'Manual Note',
};

export function StudyStudioView({
  notes,
  flashcards,
  entries,
  liveTurns,
  readingScale,
  kanjiCache,
  activeTab,
  selectedKanji,
  surfaceClass,
  onTabChange,
  onSelectKanji,
  onCacheKanji,
  onOpenNoteComposer,
  onDeleteNote,
  onAddFlashcardFromKanji,
  onAddFlashcard,
  onAddStarterDeck,
  onAddTrackedDeck,
  onSetFlashcardMastery,
  onDeleteFlashcard,
  onOpenInTranslator,
}: StudyStudioViewProps) {
  const [noteQuery, setNoteQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');

  const [wordQuery, setWordQuery] = useState('');
  const [includeParticles, setIncludeParticles] = useState(false);

  const [kanjiQueryInput, setKanjiQueryInput] = useState('');
  const [kanjiLoading, setKanjiLoading] = useState(false);
  const [kanjiError, setKanjiError] = useState<string | null>(null);

  const wordFrequencies = useMemo(
    () => computeWordFrequency(entries, notes, liveTurns, includeParticles),
    [entries, notes, liveTurns, includeParticles],
  );

  const kanjiFrequencies = useMemo(
    () => computeKanjiFrequency(entries, notes, liveTurns),
    [entries, notes, liveTurns],
  );

  const filteredWords = useMemo(() => {
    const q = wordQuery.trim().toLowerCase();
    if (!q) return wordFrequencies;
    return wordFrequencies.filter(
      (item) =>
        item.surface.toLowerCase().includes(q) ||
        item.reading.toLowerCase().includes(q) ||
        item.romaji.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q),
    );
  }, [wordFrequencies, wordQuery]);

  const allNoteTags = useMemo(() => {
    const set = new Set<string>();
    for (const note of notes) {
      for (const tag of note.tags) {
        if (tag) set.add(tag);
      }
    }
    return Array.from(set).sort();
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const byQuery = filterStudyNotes(notes, noteQuery);
    if (selectedTag === 'all') return byQuery;
    return byQuery.filter((n) => n.tags.includes(selectedTag));
  }, [notes, noteQuery, selectedTag]);

  const effectiveKanji =
    selectedKanji ?? kanjiFrequencies[0]?.kanji ?? Object.keys(STARTER_KANJI_INSIGHTS)[2] ?? '語';

  const resolvedKanjiInsight =
    kanjiCache[effectiveKanji] ?? STARTER_KANJI_INSIGHTS[effectiveKanji] ?? null;

  const fetchKanjiInsight = async (kanjiChar: string) => {
    setKanjiError(null);
    setKanjiLoading(true);
    try {
      const res = await fetch('/api/kanji', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kanji: kanjiChar }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setKanjiError(
          typeof payload?.error === 'string' && payload.error
            ? payload.error
            : 'Unable to load Kanji breakdown right now.',
        );
        return;
      }
      if (payload?.kanji) {
        onCacheKanji(payload as KanjiInsight);
      }
    } catch {
      setKanjiError('Network error while looking up Kanji details.');
    } finally {
      setKanjiLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab !== 'kanji') return;
    if (!effectiveKanji || resolvedKanjiInsight) {
      setKanjiError(null);
      return;
    }
    void fetchKanjiInsight(effectiveKanji);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, effectiveKanji]);

  const handleManualKanjiSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const chars = extractKanjiChars(kanjiQueryInput);
    if (chars.length === 0) {
      setKanjiError('Type or paste at least one Japanese Kanji character (e.g., 語, 会, 駅).');
      return;
    }
    setKanjiError(null);
    onSelectKanji(chars[0]);
  };

  const handleInspectKanji = (kanjiChar: string) => {
    onSelectKanji(kanjiChar);
    onTabChange('kanji');
  };

  const handleSaveKanjiToNote = (insight: KanjiInsight) => {
    const onText = insight.onyomi.length > 0 ? `On: ${insight.onyomi.join(', ')}` : '';
    const kunText = insight.kunyomi.length > 0 ? `Kun: ${insight.kunyomi.join(', ')}` : '';
    const compoundLines = insight.compounds
      .map((c) => `• ${c.word} (${c.reading}) — ${c.meaning}`)
      .join('\n');

    onOpenNoteComposer({
      title: `Kanji: ${insight.kanji} (${insight.meaning})`,
      japanese: insight.kanji,
      reading: [...insight.kunyomi, ...insight.onyomi].slice(0, 2).join(' / '),
      english: insight.meaning,
      noteBody: [
        `Components: ${insight.components} (Radical: ${insight.radical})`,
        [onText, kunText].filter(Boolean).join(' · '),
        insight.understandingNote,
        compoundLines ? `\nCompounds:\n${compoundLines}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      tags: ['kanji', insight.jlpt.toLowerCase()],
      source: 'kanji',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1d1c19] sm:text-3xl dark:text-[#ebe9e2]">
            Study Notes &amp; Kanji Studio
          </h1>
          <p className="max-w-2xl text-sm text-stone-600 dark:text-zinc-400">
            Save study notes from translations or live audio, track your most frequent words, and explore how each Kanji works.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenNoteComposer({
              title: '',
              japanese: '',
              reading: '',
              english: '',
              noteBody: '',
              tags: [],
              source: 'manual',
            })
          }
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-900 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Note
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Study studio sections"
          className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4] p-1 dark:border-[#272b34] dark:bg-[#15181e]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notes'}
            onClick={() => onTabChange('notes')}
            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'notes'
                ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            {notes.length > 0 ? `Study Notes (${notes.length})` : 'Study Notes'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'words'}
            onClick={() => onTabChange('words')}
            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'words'
                ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
            }`}
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            {wordFrequencies.length > 0
              ? `Most Used Words (${wordFrequencies.length})`
              : 'Most Used Words'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kanji'}
            onClick={() => onTabChange('kanji')}
            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'kanji'
                ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Kanji Understanding
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'flashcards'}
            onClick={() => onTabChange('flashcards')}
            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'flashcards'
                ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {flashcards.length > 0 ? `Flashcards (${flashcards.length})` : 'Flashcards'}
          </button>
        </div>

        <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-zinc-400">
          {wordFrequencies.length} words · {kanjiFrequencies.length} kanji · {flashcards.length} cards
        </span>
      </div>

      {/* TAB 1: STUDY NOTES */}
      {activeTab === 'notes' && (
        <section aria-label="Study Notes" className="space-y-5">
          {notes.length > 0 && (
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:max-w-sm">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={noteQuery}
                  onChange={(e) => setNoteQuery(e.target.value)}
                  aria-label="Search study notes"
                  placeholder="Search notes, Japanese, English, or tags..."
                  className={`min-h-[40px] w-full rounded-lg border border-[#e4e0d5] py-2 pr-4 pl-10 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400 ${surfaceClass}`}
                />
              </div>

              {allNoteTags.length > 0 && (
                <div
                  role="group"
                  aria-label="Filter notes by tag"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <button
                    type="button"
                    aria-pressed={selectedTag === 'all'}
                    onClick={() => setSelectedTag('all')}
                    className={`min-h-[32px] rounded-md border px-2.5 py-1 text-xs font-medium ${
                      selectedTag === 'all'
                        ? 'border-indigo-700 bg-indigo-50/50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                        : 'border-[#e4e0d5] text-stone-600 hover:text-[#1d1c19] dark:border-[#272b34] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
                    }`}
                  >
                    All tags
                  </button>
                  {allNoteTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={selectedTag === tag}
                      onClick={() => setSelectedTag(tag)}
                      className={`min-h-[32px] rounded-md border px-2.5 py-1 text-xs font-medium ${
                        selectedTag === tag
                          ? 'border-indigo-700 bg-indigo-50/50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'border-[#e4e0d5] text-stone-600 hover:text-[#1d1c19] dark:border-[#272b34] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {notes.length === 0 ? (
            <div
              className={`rounded-xl border border-[#e4e0d5] px-6 py-14 text-center dark:border-[#272b34] ${surfaceClass}`}
            >
              <h2 className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
                Your study notebook is ready
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-stone-600 dark:text-zinc-400">
                Click <strong>Make Note</strong> inside the Translator, Live Audio feed, or any Kanji card to build your personal Japanese reference notebook.
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenNoteComposer({
                    title: '',
                    japanese: '',
                    reading: '',
                    english: '',
                    noteBody: '',
                    tags: [],
                    source: 'manual',
                  })
                }
                className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-indigo-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Write Your First Note
              </button>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div
              className={`rounded-xl border border-[#e4e0d5] px-6 py-10 text-center dark:border-[#272b34] ${surfaceClass}`}
            >
              <p className="text-sm text-stone-600 dark:text-zinc-400">
                No study notes match your current filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredNotes.map((note) => {
                const kanjiList = Array.from(new Set(extractKanjiChars(note.japanese)));
                return (
                  <article
                    key={note.id}
                    className={`flex flex-col justify-between rounded-xl border border-[#e4e0d5] p-6 dark:border-[#272b34] ${surfaceClass}`}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                        <span>{SOURCE_LABEL[note.source]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTimestamp(note.updatedAt)}
                        </span>
                        {note.tags.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-stone-600 dark:text-zinc-300">
                              {note.tags.map((t) => `#${t}`).join(' ')}
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
                        {note.title}
                      </h2>

                      {note.japanese && (
                        <div className="space-y-0.5 border-t border-[#ece8df] pt-3 dark:border-[#232730]">
                          <p
                            lang="ja"
                            className="text-lg font-medium text-[#1d1c19] dark:text-[#ebe9e2]"
                          >
                            {note.japanese}
                          </p>
                          {note.reading && (
                            <p lang="ja" className="text-xs text-stone-500 dark:text-zinc-400">
                              {note.reading}
                            </p>
                          )}
                          {note.english && (
                            <p className="pt-1 text-sm font-medium text-indigo-900 dark:text-indigo-300">
                              {note.english}
                            </p>
                          )}
                        </div>
                      )}

                      {note.noteBody && (
                        <p
                          className={`whitespace-pre-line border-t border-[#ece8df] pt-3 text-stone-700 dark:border-[#232730] dark:text-zinc-300 ${NOTE_PROSE_SCALE[readingScale]}`}
                        >
                          {note.noteBody}
                        </p>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#ece8df] pt-3.5 dark:border-[#232730]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {kanjiList.slice(0, 6).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => handleInspectKanji(k)}
                            title={`Understand Kanji ${k}`}
                            className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-md border border-[#e4e0d5] px-2 text-sm font-medium text-[#1d1c19] hover:border-indigo-400 hover:text-indigo-900 dark:border-[#272b34] dark:text-[#ebe9e2] dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                          >
                            {k}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {note.japanese && (
                          <button
                            type="button"
                            onClick={() => onOpenInTranslator(note.japanese)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#e4e0d5] px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:text-zinc-200 dark:hover:bg-[#232730]"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            Analyze
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenNoteComposer({
                              id: note.id,
                              title: note.title,
                              japanese: note.japanese,
                              reading: note.reading,
                              english: note.english,
                              noteBody: note.noteBody,
                              tags: note.tags,
                              source: note.source,
                              createdAt: note.createdAt,
                            })
                          }
                          aria-label={`Edit note ${note.title}`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#e4e0d5] px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:text-zinc-200 dark:hover:bg-[#232730]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label={`Delete note ${note.title}`}
                          className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#e4e0d5] px-2.5 py-1 text-stone-500 hover:text-red-700 dark:border-[#272b34] dark:text-zinc-400 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: MOST USED WORDS */}
      {activeTab === 'words' && (
        <section aria-label="Most Used Words" className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={wordQuery}
                onChange={(e) => setWordQuery(e.target.value)}
                aria-label="Filter vocabulary frequency"
                placeholder="Filter words, kana, or meaning..."
                className={`min-h-[40px] w-full rounded-lg border border-[#e4e0d5] py-2 pr-4 pl-10 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400 ${surfaceClass}`}
              />
            </div>

            <div
              role="group"
              aria-label="Word filter mode"
              className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4] p-1 dark:border-[#272b34] dark:bg-[#15181e]"
            >
              <button
                type="button"
                aria-pressed={!includeParticles}
                onClick={() => setIncludeParticles(false)}
                className={`min-h-[32px] whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                  !includeParticles
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                    : 'text-stone-600 dark:text-zinc-400'
                }`}
              >
                Content Words
              </button>
              <button
                type="button"
                aria-pressed={includeParticles}
                onClick={() => setIncludeParticles(true)}
                className={`min-h-[32px] whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                  includeParticles
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                    : 'text-stone-600 dark:text-zinc-400'
                }`}
              >
                All Words &amp; Particles
              </button>
            </div>
          </div>

          {filteredWords.length === 0 ? (
            <div
              className={`rounded-xl border border-[#e4e0d5] px-6 py-14 text-center dark:border-[#272b34] ${surfaceClass}`}
            >
              <h2 className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
                No frequent words collected yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-stone-600 dark:text-zinc-400">
                Translate phrases, save study notes, or capture live audio—your most recurring Japanese words and Kanji will rank here automatically.
              </p>
            </div>
          ) : (
            <div
              className={`overflow-x-auto rounded-xl border border-[#e4e0d5] p-5 dark:border-[#272b34] ${surfaceClass}`}
            >
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e4e0d5] text-xs font-medium text-stone-500 dark:border-[#272b34] dark:text-zinc-400">
                    <th className="w-12 py-2.5 pr-3 font-medium">#</th>
                    <th className="py-2.5 pr-4 font-medium">Word</th>
                    <th className="py-2.5 pr-4 font-medium">Reading</th>
                    <th className="py-2.5 pr-4 font-medium">Meaning &amp; POS</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Uses</th>
                    <th className="py-2.5 text-right font-medium">Explore</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ece8df] dark:divide-[#232730]">
                  {filteredWords.slice(0, 60).map((word, index) => (
                    <tr
                      key={word.surface}
                      className="transition-colors hover:bg-[#f6f4ef]/60 dark:hover:bg-[#1f232b]/70"
                    >
                      <td className="py-3 pr-3 font-mono text-xs tabular-nums text-stone-400 dark:text-zinc-500">
                        {index + 1}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            lang="ja"
                            className="text-base font-semibold text-[#1d1c19] dark:text-[#ebe9e2]"
                          >
                            {word.surface}
                          </span>
                          {word.kanjiChars.map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => handleInspectKanji(k)}
                              className="inline-flex h-6 min-w-[24px] items-center justify-center rounded border border-[#e4e0d5] px-1.5 text-xs font-medium text-indigo-800 hover:border-indigo-400 dark:border-[#272b34] dark:text-indigo-300"
                              title={`Understand Kanji ${k}`}
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="text-sm text-stone-700 dark:text-zinc-300">
                          {word.reading || '—'}
                        </div>
                        {word.romaji && (
                          <div className="font-mono text-xs text-stone-500 dark:text-zinc-400">
                            {word.romaji}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="text-stone-800 dark:text-zinc-200">
                          {word.meaning || 'Seen in live speech / notes'}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-zinc-400">
                          {word.partOfSpeech}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-sm font-semibold tabular-nums text-[#1d1c19] dark:text-[#ebe9e2]">
                        {word.count}×
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenNoteComposer({
                                title: `${word.surface} — ${word.meaning || 'Vocabulary'}`,
                                japanese: word.surface,
                                reading: word.reading,
                                english: word.meaning,
                                noteBody: word.examples[0]
                                  ? `Example sentence:\n${word.examples[0]}`
                                  : '',
                                tags: ['vocabulary'],
                                source: 'manual',
                              })
                            }
                            className="rounded-md border border-[#e4e0d5] px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:text-zinc-200 dark:hover:bg-[#232730]"
                          >
                            Note
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenInTranslator(word.examples[0] || word.surface)}
                            className="rounded-md border border-[#e4e0d5] px-2.5 py-1 text-xs font-medium text-indigo-800 hover:bg-[#f2efe8] dark:border-[#272b34] dark:text-indigo-300 dark:hover:bg-[#232730]"
                          >
                            Analyze
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: KANJI UNDERSTANDING */}
      {activeTab === 'kanji' && (
        <section aria-label="Kanji Understanding" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Lookup + Kanji Index */}
          <div className="space-y-5 lg:col-span-5">
            <form
              onSubmit={handleManualKanjiSearch}
              className={`rounded-xl border border-[#e4e0d5] p-5 dark:border-[#272b34] ${surfaceClass}`}
            >
              <label
                htmlFor="kanji-lookup-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Understand Any Kanji
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  id="kanji-lookup-input"
                  lang="ja"
                  type="text"
                  value={kanjiQueryInput}
                  onChange={(e) => setKanjiQueryInput(e.target.value)}
                  placeholder="Enter a Kanji (e.g. 時, 会, 駅)"
                  className="min-h-[40px] flex-1 rounded-lg border border-[#e4e0d5] bg-transparent px-3.5 py-2 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
                />
                <button
                  type="submit"
                  className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg bg-indigo-900 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  Inspect
                </button>
              </div>
            </form>

            {kanjiFrequencies.length > 0 && (
              <div
                className={`rounded-xl border border-[#e4e0d5] p-5 dark:border-[#272b34] ${surfaceClass}`}
              >
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display text-sm font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
                    Your Most Used Kanji
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-zinc-400">
                    {kanjiFrequencies.length} found
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {kanjiFrequencies.slice(0, 20).map((item) => {
                    const active = effectiveKanji === item.kanji;
                    return (
                      <button
                        key={item.kanji}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSelectKanji(item.kanji)}
                        className={`flex flex-col items-center justify-center rounded-lg border py-2.5 transition-colors ${
                          active
                            ? 'border-indigo-700 bg-indigo-50/50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                            : 'border-[#e4e0d5] text-[#1d1c19] hover:border-stone-400 dark:border-[#272b34] dark:text-[#ebe9e2] dark:hover:border-zinc-500'
                        }`}
                      >
                        <span lang="ja" className="text-xl font-semibold">
                          {item.kanji}
                        </span>
                        <span className="mt-0.5 font-mono text-[11px] tabular-nums text-stone-500 dark:text-zinc-400">
                          {item.count}×
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              className={`rounded-xl border border-[#e4e0d5] p-5 dark:border-[#272b34] ${surfaceClass}`}
            >
              <h2 className="font-display text-sm font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
                Essential Starter Kanji
              </h2>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                Select any character to explore its radical, components, and readings.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Object.keys(STARTER_KANJI_INSIGHTS).map((k) => {
                  const active = effectiveKanji === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSelectKanji(k)}
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border text-base font-medium transition-colors ${
                        active
                          ? 'border-indigo-700 bg-indigo-50/50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'border-[#e4e0d5] text-[#1d1c19] hover:border-stone-400 dark:border-[#272b34] dark:text-[#ebe9e2] dark:hover:border-zinc-500'
                      }`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Detailed Kanji Understanding Card */}
          <div className="lg:col-span-7">
            <div
              className={`rounded-xl border border-[#e4e0d5] p-6 sm:p-8 dark:border-[#272b34] ${surfaceClass}`}
            >
              {kanjiLoading ? (
                <div aria-busy="true" className="space-y-5 py-6">
                  <div className="flex items-center gap-5">
                    <div className="h-20 w-20 animate-pulse rounded-xl bg-[#ece8df] dark:bg-[#232730]" />
                    <div className="flex-1 space-y-2">
                      <div className="h-6 w-1/2 animate-pulse rounded bg-[#ece8df] dark:bg-[#232730]" />
                      <div className="h-4 w-2/3 animate-pulse rounded bg-[#ece8df] dark:bg-[#232730]" />
                    </div>
                  </div>
                  <div className="h-20 animate-pulse rounded-lg bg-[#ece8df] dark:bg-[#232730]" />
                </div>
              ) : kanjiError ? (
                <div role="alert" className="space-y-3 py-4">
                  <div className="flex items-start gap-2.5 text-sm text-red-700 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{kanjiError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchKanjiInsight(effectiveKanji)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:text-zinc-200 dark:hover:bg-[#232730]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry Lookup
                  </button>
                </div>
              ) : resolvedKanjiInsight ? (
                <div className="space-y-6">
                  <div className="flex flex-col justify-between gap-4 border-b border-[#ece8df] pb-6 sm:flex-row sm:items-start dark:border-[#232730]">
                    <div className="flex items-center gap-5">
                      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-[#e4e0d5] bg-[#f6f4ef]/80 text-6xl font-medium text-[#1d1c19] dark:border-[#272b34] dark:bg-[#12151a] dark:text-[#ebe9e2]">
                        <span lang="ja">{resolvedKanjiInsight.kanji}</span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                          <span>{resolvedKanjiInsight.strokes} strokes</span>
                          <span aria-hidden="true">·</span>
                          <span>JLPT {resolvedKanjiInsight.jlpt}</span>
                          <span aria-hidden="true">·</span>
                          <span>Radical {resolvedKanjiInsight.radical}</span>
                        </div>
                        <h2 className="font-display text-xl font-semibold text-[#1d1c19] sm:text-2xl dark:text-[#ebe9e2]">
                          {resolvedKanjiInsight.meaning}
                        </h2>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onAddFlashcardFromKanji(resolvedKanjiInsight)}
                        className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                          flashcards.some((c) => c.kanji === resolvedKanjiInsight.kanji)
                            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'border-[#e4e0d5] text-indigo-800 hover:bg-[#f2efe8] dark:border-white/15 dark:text-indigo-300 dark:hover:bg-white/10'
                        }`}
                      >
                        {flashcards.some((c) => c.kanji === resolvedKanjiInsight.kanji) ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            In Flashcard Deck
                          </>
                        ) : (
                          <>
                            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                            Add to Flashcards
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveKanjiToNote(resolvedKanjiInsight)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Save Kanji Note
                      </button>
                    </div>
                  </div>

                  {/* Readings */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <h3 className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                        Onyomi (音読み · Sino-Japanese)
                      </h3>
                      <p lang="ja" className="mt-1 text-base font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                        {resolvedKanjiInsight.onyomi.length > 0
                          ? resolvedKanjiInsight.onyomi.join('、 ')
                          : 'None commonly used'}
                      </p>
                    </div>
                    <div>
                      <h3 className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                        Kunyomi (訓読み · Native Japanese)
                      </h3>
                      <p lang="ja" className="mt-1 text-base font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                        {resolvedKanjiInsight.kunyomi.length > 0
                          ? resolvedKanjiInsight.kunyomi.join('、 ')
                          : 'None commonly used'}
                      </p>
                    </div>
                  </div>

                  {/* Visual Structure & Meaning */}
                  <div className="space-y-2 border-t border-[#ece8df] pt-5 dark:border-[#232730]">
                    <h3 className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                      Structure &amp; Meaning Insight
                    </h3>
                    <p className="text-sm font-medium text-indigo-900 dark:text-indigo-300">
                      {resolvedKanjiInsight.components}
                    </p>
                    <p
                      className={`max-w-[65ch] text-stone-700 dark:text-zinc-300 ${NOTE_PROSE_SCALE[readingScale]}`}
                    >
                      {resolvedKanjiInsight.understandingNote}
                    </p>
                  </div>

                  {/* Common Compounds */}
                  {resolvedKanjiInsight.compounds.length > 0 && (
                    <div className="space-y-3 border-t border-[#ece8df] pt-5 dark:border-[#232730]">
                      <h3 className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                        Common Compound Words (熟語)
                      </h3>
                      <div className="divide-y divide-[#ece8df] rounded-lg border border-[#e4e0d5] dark:divide-[#232730] dark:border-[#272b34]">
                        {resolvedKanjiInsight.compounds.map((comp) => (
                          <div
                            key={`${comp.word}-${comp.reading}`}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                          >
                            <div className="flex flex-wrap items-baseline gap-3">
                              <span
                                lang="ja"
                                className="text-base font-semibold text-[#1d1c19] dark:text-[#ebe9e2]"
                              >
                                {comp.word}
                              </span>
                              <span lang="ja" className="text-xs text-stone-500 dark:text-zinc-400">
                                {comp.reading}
                              </span>
                              <span className="text-sm text-stone-700 dark:text-zinc-300">
                                {comp.meaning}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenInTranslator(comp.word)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-800 hover:underline dark:text-indigo-400"
                            >
                              Analyze
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: KANJI FLASHCARDS */}
      {activeTab === 'flashcards' && (
        <KanjiFlashcardsPanel
          flashcards={flashcards}
          kanjiCache={kanjiCache}
          trackedKanji={kanjiFrequencies}
          surfaceClass={surfaceClass}
          onAddFlashcard={onAddFlashcard}
          onAddStarterDeck={onAddStarterDeck}
          onAddTrackedDeck={onAddTrackedDeck}
          onSetMastery={onSetFlashcardMastery}
          onDeleteFlashcard={onDeleteFlashcard}
          onInspectKanji={handleInspectKanji}
        />
      )}
    </div>
  );
}
