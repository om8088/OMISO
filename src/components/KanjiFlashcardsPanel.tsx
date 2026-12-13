import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  Layers,
  Plus,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { STARTER_KANJI_INSIGHTS } from '../data/kanjiSeeds';
import type {
  FlashcardMastery,
  KanjiFlashcard,
  KanjiFrequencyItem,
  KanjiInsight,
} from '../types/translation';
import { extractKanjiChars } from '../utils/studyAnalytics';
import { createEntryId } from '../utils/translator';

interface KanjiFlashcardsPanelProps {
  flashcards: KanjiFlashcard[];
  kanjiCache: Record<string, KanjiInsight>;
  trackedKanji: KanjiFrequencyItem[];
  surfaceClass: string;
  onAddFlashcard: (card: KanjiFlashcard) => void;
  onAddStarterDeck: () => void;
  onAddTrackedDeck: () => void;
  onSetMastery: (id: string, mastery: FlashcardMastery) => void;
  onDeleteFlashcard: (id: string) => void;
  onInspectKanji: (kanji: string) => void;
}

export function KanjiFlashcardsPanel({
  flashcards,
  kanjiCache,
  trackedKanji,
  surfaceClass,
  onAddFlashcard,
  onAddStarterDeck,
  onAddTrackedDeck,
  onSetMastery,
  onDeleteFlashcard,
  onInspectKanji,
}: KanjiFlashcardsPanelProps) {
  const [selectedDeck, setSelectedDeck] = useState<string>('all');
  const [masteryFilter, setMasteryFilter] = useState<'all' | FlashcardMastery>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [formKanji, setFormKanji] = useState('');
  const [formMeaning, setFormMeaning] = useState('');
  const [formOnyomi, setFormOnyomi] = useState('');
  const [formKunyomi, setFormKunyomi] = useState('');
  const [formExample, setFormExample] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formDeckName, setFormDeckName] = useState('General Kanji');
  const [formError, setFormError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const deckNames = useMemo(() => {
    const set = new Set<string>();
    for (const card of flashcards) {
      if (card.deckName) set.add(card.deckName);
    }
    return Array.from(set).sort();
  }, [flashcards]);

  const filteredCards = useMemo(() => {
    let base = flashcards.filter((card) => {
      if (selectedDeck !== 'all' && card.deckName !== selectedDeck) return false;
      if (masteryFilter !== 'all' && card.mastery !== masteryFilter) return false;
      return true;
    });

    if (shuffledOrder && shuffledOrder.length > 0) {
      const rank = new Map(shuffledOrder.map((id, idx) => [id, idx]));
      base = [...base].sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
    }
    return base;
  }, [flashcards, selectedDeck, masteryFilter, shuffledOrder]);

  useEffect(() => {
    if (currentIndex >= filteredCards.length) {
      setCurrentIndex(0);
      setIsFlipped(false);
      setShowHint(false);
    }
  }, [filteredCards.length, currentIndex]);

  const activeCard = filteredCards[currentIndex] ?? null;
  const knownCount = useMemo(
    () =>
      flashcards.filter(
        (c) => (selectedDeck === 'all' || c.deckName === selectedDeck) && c.mastery === 'known',
      ).length,
    [flashcards, selectedDeck],
  );
  const deckTotalCount = useMemo(
    () =>
      flashcards.filter((c) => selectedDeck === 'all' || c.deckName === selectedDeck).length,
    [flashcards, selectedDeck],
  );

  const availableTrackedToAdd = useMemo(() => {
    const existingSet = new Set(flashcards.map((c) => c.kanji));
    return trackedKanji.filter(
      (item) =>
        !existingSet.has(item.kanji) &&
        Boolean(kanjiCache[item.kanji] || STARTER_KANJI_INSIGHTS[item.kanji]),
    );
  }, [flashcards, trackedKanji, kanjiCache]);

  const handleShuffle = () => {
    const ids = filteredCards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffledOrder(ids);
    setCurrentIndex(0);
    setIsFlipped(false);
    setShowHint(false);
  };

  const handleStep = (delta: number) => {
    if (filteredCards.length === 0) return;
    setCurrentIndex((prev) => (prev + delta + filteredCards.length) % filteredCards.length);
    setIsFlipped(false);
    setShowHint(false);
  };

  const handleMarkMastery = (card: KanjiFlashcard, mastery: FlashcardMastery) => {
    onSetMastery(card.id, mastery);
    if (filteredCards.length > 1) {
      const nextIdx = (currentIndex + 1) % filteredCards.length;
      setCurrentIndex(nextIdx);
    }
    setIsFlipped(false);
    setShowHint(false);
  };

  const handleAutofillKanji = async () => {
    const chars = extractKanjiChars(formKanji);
    const char = chars[0];
    if (!char) {
      setFormError('Enter a Japanese Kanji character first (e.g., 桜, 会, 時).');
      return;
    }
    setFormError(null);
    const local = kanjiCache[char] ?? STARTER_KANJI_INSIGHTS[char];
    if (local) {
      setFormKanji(local.kanji);
      setFormMeaning(local.meaning);
      setFormOnyomi(local.onyomi.join(', '));
      setFormKunyomi(local.kunyomi.join(', '));
      setFormExample(local.compounds[0] ? `${local.compounds[0].word} (${local.compounds[0].reading})` : '');
      setFormNote(local.understandingNote);
      return;
    }

    setIsLookingUp(true);
    try {
      const res = await fetch('/api/kanji', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kanji: char }),
      });
      const payload = (await res.json().catch(() => ({}))) as Partial<KanjiInsight> & {
        error?: string;
      };
      if (!res.ok || !payload.kanji) {
        setFormError(payload.error || 'Could not auto-fill this Kanji. You can enter its meaning manually.');
        return;
      }
      setFormKanji(payload.kanji);
      setFormMeaning(payload.meaning ?? '');
      setFormOnyomi(Array.isArray(payload.onyomi) ? payload.onyomi.join(', ') : '');
      setFormKunyomi(Array.isArray(payload.kunyomi) ? payload.kunyomi.join(', ') : '');
      const comp = Array.isArray(payload.compounds) ? payload.compounds[0] : undefined;
      setFormExample(comp ? `${comp.word} (${comp.reading})` : '');
      setFormNote(payload.understandingNote ?? '');
    } catch {
      setFormError('Network error while looking up Kanji details.');
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleCreateFlashcard = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKanji = formKanji.trim();
    const cleanMeaning = formMeaning.trim();
    if (!cleanKanji || !cleanMeaning) {
      setFormError('Both the Kanji (front) and English meaning (back) are required.');
      return;
    }

    const newCard: KanjiFlashcard = {
      id: createEntryId('fc'),
      kanji: cleanKanji,
      meaning: cleanMeaning,
      onyomi: formOnyomi
        .split(/[,、]/)
        .map((s) => s.trim())
        .filter(Boolean),
      kunyomi: formKunyomi
        .split(/[,、]/)
        .map((s) => s.trim())
        .filter(Boolean),
      radical: '',
      components: '',
      understandingNote: formNote.trim(),
      exampleWord: formExample.trim(),
      exampleReading: '',
      deckName: formDeckName.trim() || 'General Kanji',
      mastery: 'learning',
      createdAt: new Date().toISOString(),
    };

    onAddFlashcard(newCard);
    setFormKanji('');
    setFormMeaning('');
    setFormOnyomi('');
    setFormKunyomi('');
    setFormExample('');
    setFormNote('');
    setFormError(null);
    setIsComposerOpen(false);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  return (
    <section aria-label="Kanji Flashcard Deck" className="space-y-6">
      {/* Top Action & Filter Row */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          {deckNames.length > 0 && (
            <select
              aria-label="Filter by flashcard deck"
              value={selectedDeck}
              onChange={(e) => {
                setSelectedDeck(e.target.value);
                setCurrentIndex(0);
                setIsFlipped(false);
              }}
              className={`min-h-[38px] rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-[#1d1c19] focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-[#ebe9e2] dark:focus:border-indigo-400 ${surfaceClass}`}
            >
              <option value="all">All Decks ({flashcards.length})</option>
              {deckNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}

          <div
            role="group"
            aria-label="Filter cards by mastery"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4]/90 p-0.5 dark:border-white/12 dark:bg-black/40"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'learning', label: 'Learning' },
                { id: 'known', label: 'Known' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={masteryFilter === opt.id}
                onClick={() => {
                  setMasteryFilter(opt.id);
                  setCurrentIndex(0);
                  setIsFlipped(false);
                }}
                className={`min-h-[30px] whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                  masteryFilter === opt.id
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {deckTotalCount > 0 && (
            <span className="font-mono text-xs tabular-nums text-stone-600 dark:text-zinc-300">
              {knownCount} / {deckTotalCount} known
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filteredCards.length > 1 && (
            <button
              type="button"
              onClick={handleShuffle}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10 ${surfaceClass}`}
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              Shuffle
            </button>
          )}

          {availableTrackedToAdd.length > 0 && (
            <button
              type="button"
              onClick={onAddTrackedDeck}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-indigo-800 hover:bg-[#f2efe8] dark:border-white/15 dark:text-indigo-300 dark:hover:bg-white/10 ${surfaceClass}`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Add Tracked Kanji ({availableTrackedToAdd.length})
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsComposerOpen((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {isComposerOpen ? 'Close Card Form' : 'New Flashcard'}
          </button>
        </div>
      </div>

      {/* Inline Custom Flashcard Builder */}
      {isComposerOpen && (
        <form
          onSubmit={handleCreateFlashcard}
          className={`space-y-4 rounded-xl border border-[#e4e0d5] p-5 sm:p-6 dark:border-white/12 ${surfaceClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece8df] pb-3 dark:border-white/10">
            <h2 className="font-display text-base font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
              Add Kanji Flashcard
            </h2>
            <span className="text-xs text-stone-500 dark:text-zinc-400">
              Front shows Kanji · Back shows English meaning &amp; readings
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="fc-kanji-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Kanji (Front)
              </label>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  id="fc-kanji-input"
                  lang="ja"
                  type="text"
                  value={formKanji}
                  onChange={(e) => setFormKanji(e.target.value)}
                  placeholder="会 or 会議"
                  className="min-h-[38px] w-full rounded-lg border border-[#e4e0d5] bg-transparent px-3 py-1.5 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
                />
                <button
                  type="button"
                  disabled={isLookingUp}
                  onClick={() => void handleAutofillKanji()}
                  className="min-h-[38px] shrink-0 rounded-lg border border-[#e4e0d5] px-2.5 py-1.5 text-xs font-medium text-indigo-800 hover:bg-[#f2efe8] disabled:opacity-55 dark:border-white/15 dark:text-indigo-300 dark:hover:bg-white/10"
                >
                  {isLookingUp ? '...' : 'Auto-fill'}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="fc-meaning-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                English Meaning (Back)
              </label>
              <input
                id="fc-meaning-input"
                type="text"
                value={formMeaning}
                onChange={(e) => setFormMeaning(e.target.value)}
                placeholder="meet, meeting, association"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[#e4e0d5] bg-transparent px-3 py-1.5 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>

            <div>
              <label
                htmlFor="fc-deck-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Deck Name
              </label>
              <input
                id="fc-deck-input"
                type="text"
                value={formDeckName}
                onChange={(e) => setFormDeckName(e.target.value)}
                placeholder="General Kanji"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[#e4e0d5] bg-transparent px-3 py-1.5 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="fc-on-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Onyomi (optional)
              </label>
              <input
                id="fc-on-input"
                lang="ja"
                type="text"
                value={formOnyomi}
                onChange={(e) => setFormOnyomi(e.target.value)}
                placeholder="カイ, エ"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[#e4e0d5] bg-transparent px-3 py-1.5 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>

            <div>
              <label
                htmlFor="fc-kun-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Kunyomi (optional)
              </label>
              <input
                id="fc-kun-input"
                lang="ja"
                type="text"
                value={formKunyomi}
                onChange={(e) => setFormKunyomi(e.target.value)}
                placeholder="あ.う"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[#e4e0d5] bg-transparent px-3 py-1.5 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>

            <div>
              <label
                htmlFor="fc-example-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Example Word (optional)
              </label>
              <input
                id="fc-example-input"
                lang="ja"
                type="text"
                value={formExample}
                onChange={(e) => setFormExample(e.target.value)}
                placeholder="会議 (かいぎ)"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[#e4e0d5] bg-transparent px-3 py-1.5 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="fc-note-input"
              className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
            >
              Memory Hint / Components (shown on back)
            </label>
            <input
              id="fc-note-input"
              type="text"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="People gathering under one roof..."
              className="mt-1 min-h-[38px] w-full rounded-lg border border-[#e4e0d5] bg-transparent px-3 py-1.5 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-white/15 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsComposerOpen(false)}
              className="min-h-[38px] rounded-lg border border-[#e4e0d5] px-4 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[38px] rounded-lg bg-indigo-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Add to Deck
            </button>
          </div>
        </form>
      )}

      {/* Empty State */}
      {flashcards.length === 0 ? (
        <div
          className={`rounded-xl border border-[#e4e0d5] px-6 py-14 text-center dark:border-white/12 ${surfaceClass}`}
        >
          <Layers className="mx-auto h-8 w-8 text-indigo-800 dark:text-indigo-400" aria-hidden="true" />
          <h2 className="font-display mt-3 text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
            Build your Kanji flashcard deck
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone-600 dark:text-zinc-400">
            Practice Kanji with the character on the front and English meaning, readings, and visual memory hints on the back.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddStarterDeck}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-indigo-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Create Essential Kanji Deck (10 Cards)
            </button>
            <button
              type="button"
              onClick={() => setIsComposerOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#e4e0d5] px-4 py-2.5 text-sm font-medium text-[#1d1c19] hover:bg-[#f2efe8] dark:border-white/15 dark:text-[#ebe9e2] dark:hover:bg-white/10"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Custom Card
            </button>
          </div>
        </div>
      ) : filteredCards.length === 0 ? (
        <div
          className={`rounded-xl border border-[#e4e0d5] px-6 py-10 text-center dark:border-white/12 ${surfaceClass}`}
        >
          <p className="text-sm text-stone-600 dark:text-zinc-300">
            No flashcards match this filter. Switch to <strong>All</strong> or add new cards.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Flip Card Stage */}
          {activeCard && (
            <div className="mx-auto max-w-2xl space-y-4">
              <div
                data-testid="flashcard-stage"
                className={`rounded-2xl border border-[#e4e0d5] shadow-sm transition-all dark:border-white/15 ${surfaceClass}`}
              >
                <div className="flex items-center justify-between border-b border-[#ece8df] px-6 py-3.5 text-xs text-stone-500 dark:border-white/10 dark:text-zinc-400">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                      {activeCard.deckName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{isFlipped ? 'Back (Meaning)' : 'Front (Kanji)'}</span>
                  </div>
                  <span
                    className={`font-medium ${
                      activeCard.mastery === 'known'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {activeCard.mastery === 'known' ? 'Known' : 'Still Learning'}
                  </span>
                </div>

                {!isFlipped ? (
                  <div className="flex min-h-[290px] flex-col items-center justify-center px-6 py-10 text-center">
                    <button
                      type="button"
                      onClick={() => setIsFlipped(true)}
                      aria-label={`Flip flashcard ${activeCard.kanji} to reveal meaning`}
                      className="group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-indigo-700"
                    >
                      <span
                        lang="ja"
                        className="text-7xl font-semibold tracking-tight text-[#1d1c19] transition-transform duration-150 group-hover:scale-105 sm:text-8xl dark:text-white"
                      >
                        {activeCard.kanji}
                      </span>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-800 group-hover:underline dark:text-indigo-300">
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Flip to see English meaning
                      </span>
                    </button>

                    {(activeCard.onyomi.length > 0 || activeCard.kunyomi.length > 0) && (
                      <div className="mt-4">
                        {showHint ? (
                          <p lang="ja" className="text-sm text-stone-600 dark:text-zinc-300">
                            {[...activeCard.kunyomi, ...activeCard.onyomi].join(' · ')}
                          </p>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowHint(true)}
                            className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Show reading hint
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    data-testid="flashcard-back"
                    className="flex min-h-[290px] flex-col justify-between px-6 py-7 sm:px-8"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                            Meaning
                          </span>
                          <h3 className="font-display mt-0.5 text-2xl font-semibold text-[#1d1c19] sm:text-3xl dark:text-white">
                            {activeCard.meaning}
                          </h3>
                        </div>
                        <span
                          lang="ja"
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#e4e0d5] text-3xl font-semibold text-[#1d1c19] dark:border-white/15 dark:text-white"
                        >
                          {activeCard.kanji}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-3 border-t border-[#ece8df] pt-4 sm:grid-cols-2 dark:border-white/10">
                        <div>
                          <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                            Onyomi
                          </span>
                          <p lang="ja" className="mt-0.5 text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                            {activeCard.onyomi.length > 0 ? activeCard.onyomi.join('、 ') : '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                            Kunyomi
                          </span>
                          <p lang="ja" className="mt-0.5 text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                            {activeCard.kunyomi.length > 0 ? activeCard.kunyomi.join('、 ') : '—'}
                          </p>
                        </div>
                      </div>

                      {(activeCard.components || activeCard.understandingNote) && (
                        <div className="space-y-1 border-t border-[#ece8df] pt-3.5 dark:border-white/10">
                          {activeCard.components && (
                            <p className="text-xs font-medium text-indigo-800 dark:text-indigo-300">
                              {activeCard.components}
                            </p>
                          )}
                          {activeCard.understandingNote && (
                            <p className="text-sm leading-relaxed text-stone-700 dark:text-zinc-300">
                              {activeCard.understandingNote}
                            </p>
                          )}
                        </div>
                      )}

                      {activeCard.exampleWord && (
                        <div className="border-t border-[#ece8df] pt-3 text-xs text-stone-600 dark:border-white/10 dark:text-zinc-300">
                          <span className="font-medium text-stone-500 dark:text-zinc-400">
                            Example:{' '}
                          </span>
                          <span lang="ja" className="font-medium text-[#1d1c19] dark:text-white">
                            {activeCard.exampleWord}
                          </span>
                          {activeCard.exampleReading && (
                            <span lang="ja" className="ml-1.5 text-stone-500 dark:text-zinc-400">
                              ({activeCard.exampleReading})
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#ece8df] pt-4 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => setIsFlipped(false)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-white"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Flip to Kanji (Front)
                      </button>

                      {extractKanjiChars(activeCard.kanji).length > 0 && (
                        <button
                          type="button"
                          onClick={() => onInspectKanji(extractKanjiChars(activeCard.kanji)[0])}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-800 hover:underline dark:text-indigo-300"
                        >
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          Full Kanji Breakdown
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation & Mastery Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label="Previous flashcard"
                    className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10 ${surfaceClass}`}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Prev
                  </button>
                  <span className="px-2 font-mono text-xs tabular-nums text-stone-600 dark:text-zinc-300">
                    {currentIndex + 1} / {filteredCards.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label="Next flashcard"
                    className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10 ${surfaceClass}`}
                  >
                    Next
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleMarkMastery(activeCard, 'learning')}
                    className={`min-h-[38px] rounded-lg border border-[#e4e0d5] px-3.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50/60 dark:border-white/15 dark:text-amber-300 dark:hover:bg-amber-950/40 ${surfaceClass}`}
                  >
                    Still Learning
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkMastery(activeCard, 'known')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Know It
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Deck Card Index */}
          <div className={`rounded-xl border border-[#e4e0d5] p-5 dark:border-white/12 ${surfaceClass}`}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
                Cards in Deck
              </h3>
              <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-zinc-400">
                {filteredCards.length} cards
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCards.map((card, idx) => {
                const isSelected = idx === currentIndex;
                return (
                  <div
                    key={card.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-3 transition-colors ${
                      isSelected
                        ? 'border-indigo-700 bg-indigo-50/40 dark:border-indigo-400 dark:bg-indigo-950/40'
                        : 'border-[#e4e0d5] hover:border-stone-400 dark:border-white/10 dark:hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setIsFlipped(false);
                        setShowHint(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        lang="ja"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#e4e0d5] text-lg font-semibold text-[#1d1c19] dark:border-white/12 dark:text-white"
                      >
                        {card.kanji}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                          {card.meaning}
                        </p>
                        <p className="truncate text-xs text-stone-500 dark:text-zinc-400">
                          {card.mastery === 'known' ? 'Known' : 'Learning'} · {card.deckName}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteFlashcard(card.id)}
                      aria-label={`Delete flashcard ${card.kanji}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-stone-400 hover:text-red-700 dark:text-zinc-500 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
