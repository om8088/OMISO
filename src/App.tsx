import { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Moon, Sun } from 'lucide-react';
import { LibraryView } from './components/LibraryView';
import { LiveTranslateView } from './components/LiveTranslateView';
import { NoteComposerModal, type NoteDraftInput } from './components/NoteComposerModal';
import { StudyStudioView, type StudyTab } from './components/StudyStudioView';
import { TopNav } from './components/TopNav';
import { TranslatorWorkspace } from './components/TranslatorWorkspace';
import { WallpaperModal } from './components/WallpaperModal';
import { STARTER_KANJI_INSIGHTS } from './data/kanjiSeeds';
import type {
  ActiveView,
  FlashcardMastery,
  KanjiFlashcard,
  KanjiInsight,
  LiveTurn,
  ReadingScale,
  ReadingTheme,
  SamplePhrase,
  StudyNote,
  TranslationResult,
  TranslationTone,
  WallpaperSettings,
} from './types/translation';
import {
  HISTORY_STORAGE_KEY,
  PHRASEBOOK_STORAGE_KEY,
  addHistoryEntry,
  buildFlashcardFromKanjiInsight,
  isPhraseSaved,
  loadFlashcards,
  loadKanjiCache,
  loadLiveTurns,
  loadReadingScale,
  loadReadingTheme,
  loadStoredEntries,
  loadStudyNotes,
  removeEntryById,
  removeFlashcardById,
  removeStudyNoteById,
  saveFlashcards,
  saveKanjiCache,
  saveLiveTurns,
  saveReadingScale,
  saveReadingTheme,
  saveStoredEntries,
  saveStudyNotes,
  setFlashcardMastery,
  toggleSavedPhrase,
  upsertFlashcard,
  upsertStudyNote,
} from './utils/storage';
import { computeKanjiFrequency } from './utils/studyAnalytics';
import {
  normalizeTranslationResponse,
  validateTranslationInput,
} from './utils/translator';
import {
  loadCustomWallpaperBlob,
  loadWallpaperSettingsMeta,
  saveCustomWallpaperBlob,
  saveWallpaperSettingsMeta,
} from './utils/wallpaper';

const SCALE_LABELS: ReadonlyArray<{ value: ReadingScale; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Large' },
  { value: 'xl', label: 'XL' },
];

const STARTER_DECK_KANJI = ['日', '本', '語', '時', '間', '会', '議', '駅', '行', '食'];

function getWallpaperBlurClass(blurPx: number): string {
  if (blurPx <= 0) return 'blur-none scale-100';
  if (blurPx <= 6) return 'blur-xs scale-[1.02]';
  if (blurPx <= 12) return 'blur-md scale-[1.04]';
  return 'blur-xl scale-[1.06]';
}

function getWallpaperScrimClass(overlayOpacity: number): string {
  if (overlayOpacity <= 45) return 'bg-[#f6f4ef]/40 dark:bg-[#090b10]/40';
  if (overlayOpacity <= 68) return 'bg-[#f6f4ef]/65 dark:bg-[#090b10]/62';
  if (overlayOpacity <= 82) return 'bg-[#f6f4ef]/80 dark:bg-[#090b10]/78';
  return 'bg-[#f6f4ef]/90 dark:bg-[#090b10]/90';
}

function getSurfaceBlurClass(surfaceBlurPx: number): string {
  if (surfaceBlurPx <= 0) return 'backdrop-blur-none';
  if (surfaceBlurPx <= 8) return 'backdrop-blur-sm';
  if (surfaceBlurPx <= 16) return 'backdrop-blur-md';
  return 'backdrop-blur-xl';
}

function getSurfaceClass(
  hasBackdrop: boolean,
  surfaceOpacity: number,
  surfaceBlurPx: number,
): string {
  const blurToken = getSurfaceBlurClass(surfaceBlurPx);
  if (!hasBackdrop) {
    if (surfaceOpacity <= 65) {
      return `bg-[#fcfbf8]/80 dark:bg-black/65 ${blurToken}`;
    }
    return `bg-[#fcfbf8] dark:bg-[#12141a] ${blurToken}`;
  }
  if (surfaceOpacity <= 44) {
    return `bg-[#fcfbf8]/55 dark:bg-black/38 ${blurToken}`;
  }
  if (surfaceOpacity <= 65) {
    return `bg-[#fcfbf8]/72 dark:bg-black/55 ${blurToken}`;
  }
  if (surfaceOpacity <= 85) {
    return `bg-[#fcfbf8]/85 dark:bg-[#0c0e13]/75 ${blurToken}`;
  }
  return `bg-[#fcfbf8] dark:bg-[#181b21]/95 ${blurToken}`;
}

function getPresetBackdropClass(preset: WallpaperSettings['preset']): string {
  switch (preset) {
    case 'washi':
      return 'kotonoha-preset-washi';
    case 'twilight':
      return 'kotonoha-preset-twilight';
    case 'matcha':
      return 'kotonoha-preset-matcha';
    default:
      return '';
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('live');
  const [studyTab, setStudyTab] = useState<StudyTab>('notes');
  const [selectedKanji, setSelectedKanji] = useState<string | null>(null);

  const [sourceText, setSourceText] = useState('');
  const [tone, setTone] = useState<TranslationTone>('natural');
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationWarning, setValidationWarning] = useState<string | null>(null);

  const [readingTheme, setReadingTheme] = useState<ReadingTheme>(() => loadReadingTheme());
  const [readingScale, setReadingScale] = useState<ReadingScale>(() => loadReadingScale());

  const [history, setHistory] = useState<TranslationResult[]>(() =>
    loadStoredEntries(HISTORY_STORAGE_KEY),
  );
  const [phrasebook, setPhrasebook] = useState<TranslationResult[]>(() =>
    loadStoredEntries(PHRASEBOOK_STORAGE_KEY),
  );
  const [studyNotes, setStudyNotes] = useState<StudyNote[]>(() => loadStudyNotes());
  const [flashcards, setFlashcards] = useState<KanjiFlashcard[]>(() => loadFlashcards());
  const [liveTurns, setLiveTurns] = useState<LiveTurn[]>(() => loadLiveTurns());
  const [kanjiCache, setKanjiCache] = useState<Record<string, KanjiInsight>>(() =>
    loadKanjiCache(),
  );

  const [wallpaperSettings, setWallpaperSettings] = useState<WallpaperSettings>(() =>
    loadWallpaperSettingsMeta(),
  );
  const [isWallpaperOpen, setIsWallpaperOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState<NoteDraftInput | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    saveStoredEntries(HISTORY_STORAGE_KEY, history);
  }, [history]);

  useEffect(() => {
    saveStoredEntries(PHRASEBOOK_STORAGE_KEY, phrasebook);
  }, [phrasebook]);

  useEffect(() => {
    saveStudyNotes(studyNotes);
  }, [studyNotes]);

  useEffect(() => {
    saveFlashcards(flashcards);
  }, [flashcards]);

  useEffect(() => {
    saveLiveTurns(liveTurns);
  }, [liveTurns]);

  useEffect(() => {
    saveKanjiCache(kanjiCache);
  }, [kanjiCache]);

  useEffect(() => {
    saveWallpaperSettingsMeta(wallpaperSettings);
  }, [wallpaperSettings]);

  useEffect(() => {
    let active = true;
    void loadCustomWallpaperBlob().then((dataUrl) => {
      if (!active || !dataUrl) return;
      setWallpaperSettings((prev) => ({
        ...prev,
        customDataUrl: dataUrl,
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveReadingTheme(readingTheme);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', readingTheme === 'dark');
    }
  }, [readingTheme]);

  useEffect(() => {
    saveReadingScale(readingScale);
  }, [readingScale]);

  const executeTranslation = async (textToTranslate: string, targetTone: TranslationTone) => {
    const validation = validateTranslationInput(textToTranslate);
    if (!validation.valid) {
      setErrorMessage(validation.error ?? 'Invalid input.');
      setValidationWarning(null);
      return;
    }

    setErrorMessage(null);
    setValidationWarning(validation.warning ?? null);
    setIsLoading(true);

    const currentRequestId = ++requestIdRef.current;

    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: validation.trimmed,
          tone: targetTone,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      if (!response.ok) {
        const msg =
          typeof payload?.error === 'string' && payload.error
            ? payload.error
            : 'Unable to complete translation right now. Please try again.';
        setErrorMessage(msg);
        return;
      }

      const normalized = normalizeTranslationResponse(
        payload,
        validation.trimmed,
        targetTone,
      );
      setResult(normalized);
      setHistory((prev) => addHistoryEntry(prev, normalized));
    } catch {
      if (currentRequestId === requestIdRef.current) {
        setErrorMessage('Network error while translating. Please check your connection and try again.');
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleSourceChange = (value: string) => {
    setSourceText(value);
    if (errorMessage) {
      setErrorMessage(null);
    }
    if (validationWarning) {
      setValidationWarning(null);
    }
  };

  const handleToneChange = (nextTone: TranslationTone) => {
    setTone(nextTone);
    if (result && sourceText.trim() && nextTone !== result.tone) {
      void executeTranslation(sourceText, nextTone);
    }
  };

  const handleClear = () => {
    requestIdRef.current += 1;
    setSourceText('');
    setResult(null);
    setErrorMessage(null);
    setValidationWarning(null);
    setIsLoading(false);
    inputRef.current?.focus();
  };

  const handleNewTranslation = () => {
    setActiveView('translator');
    handleClear();
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleSelectSample = (sample: SamplePhrase) => {
    setActiveView('translator');
    setSourceText(sample.japanese);
    setTone(sample.tone);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void executeTranslation(sample.japanese, sample.tone);
  };

  const handleAnalyzeJapanese = (japaneseText: string) => {
    setActiveView('translator');
    setSourceText(japaneseText);
    setTone('natural');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void executeTranslation(japaneseText, 'natural');
  };

  const handleToggleSaveCurrent = () => {
    if (!result) return;
    setPhrasebook((prev) => toggleSavedPhrase(prev, result).next);
  };

  const handleToggleSaveEntry = (entry: TranslationResult) => {
    setPhrasebook((prev) => toggleSavedPhrase(prev, entry).next);
  };

  const handleLoadEntry = (entry: TranslationResult) => {
    setActiveView('translator');
    setSourceText(entry.sourceText);
    setTone(entry.tone);
    setResult(entry);
    setErrorMessage(null);
    setValidationWarning(null);
  };

  const handleMakeNoteFromTranslation = (entry: TranslationResult) => {
    setNoteDraft({
      title: (entry.english || entry.sourceText).slice(0, 48),
      japanese: entry.sourceText,
      reading: entry.reading,
      english: entry.english,
      noteBody: entry.nuanceNote || '',
      tags: entry.detectedRegister ? [entry.detectedRegister.toLowerCase()] : [],
      source: 'translator',
    });
  };

  const handleMakeNoteFromTurn = (turn: { japanese: string; english: string }) => {
    setNoteDraft({
      title: (turn.english || turn.japanese).slice(0, 48),
      japanese: turn.japanese,
      reading: '',
      english: turn.english,
      noteBody: '',
      tags: ['live-audio'],
      source: 'live',
    });
  };

  const handleSaveNote = (note: StudyNote) => {
    setStudyNotes((prev) => upsertStudyNote(prev, note));
  };

  const handleInspectKanji = (kanji: string) => {
    setSelectedKanji(kanji);
    setStudyTab('kanji');
    setActiveView('study');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCacheKanji = (insight: KanjiInsight) => {
    setKanjiCache((prev) => ({
      ...prev,
      [insight.kanji]: insight,
    }));
  };

  const handleAddFlashcard = (card: KanjiFlashcard) => {
    setFlashcards((prev) => upsertFlashcard(prev, card));
  };

  const handleAddFlashcardFromKanji = (insight: KanjiInsight) => {
    const card = buildFlashcardFromKanjiInsight(insight, 'General Kanji');
    setFlashcards((prev) => upsertFlashcard(prev, card));
  };

  const handleAddStarterDeck = () => {
    setFlashcards((prev) => {
      let next = prev;
      for (const kanji of [...STARTER_DECK_KANJI].reverse()) {
        const insight = kanjiCache[kanji] ?? STARTER_KANJI_INSIGHTS[kanji];
        if (insight) {
          next = upsertFlashcard(next, buildFlashcardFromKanjiInsight(insight, 'Essential Kanji'));
        }
      }
      return next;
    });
  };

  const combinedAnalyticsEntries = useMemo(
    () => [...phrasebook, ...history],
    [phrasebook, history],
  );

  const handleAddTrackedDeck = () => {
    const tracked = computeKanjiFrequency(combinedAnalyticsEntries, studyNotes, liveTurns);
    setFlashcards((prev) => {
      const existing = new Set(prev.map((c) => c.kanji));
      let next = prev;
      for (const item of [...tracked].reverse()) {
        if (existing.has(item.kanji)) continue;
        const insight = kanjiCache[item.kanji] ?? STARTER_KANJI_INSIGHTS[item.kanji];
        if (insight) {
          next = upsertFlashcard(next, buildFlashcardFromKanjiInsight(insight, 'My Study Kanji'));
        }
      }
      return next;
    });
  };

  const handleSetFlashcardMastery = (id: string, mastery: FlashcardMastery) => {
    setFlashcards((prev) => setFlashcardMastery(prev, id, mastery));
  };

  const handleDeleteFlashcard = (id: string) => {
    setFlashcards((prev) => removeFlashcardById(prev, id));
  };

  const handleSetCustomWallpaper = (dataUrl: string, fileName: string) => {
    setWallpaperSettings((prev) => ({
      ...prev,
      preset: 'custom',
      customDataUrl: dataUrl,
      customFileName: fileName,
    }));
    void saveCustomWallpaperBlob(dataUrl);
  };

  const handleClearCustomWallpaper = () => {
    setWallpaperSettings((prev) => ({
      ...prev,
      preset: prev.preset === 'custom' ? 'none' : prev.preset,
      customDataUrl: null,
      customFileName: null,
    }));
    void saveCustomWallpaperBlob(null);
  };

  const hasCustomImage =
    wallpaperSettings.preset === 'custom' && Boolean(wallpaperSettings.customDataUrl);
  const hasPresetBackdrop =
    wallpaperSettings.preset !== 'none' && wallpaperSettings.preset !== 'custom';
  const hasWallpaperBackdrop = hasCustomImage || hasPresetBackdrop;

  const surfaceClass = getSurfaceClass(
    hasWallpaperBackdrop,
    wallpaperSettings.surfaceOpacity,
    wallpaperSettings.surfaceBlurPx,
  );
  const blurClass = getWallpaperBlurClass(wallpaperSettings.blurPx);
  const scrimClass = getWallpaperScrimClass(wallpaperSettings.overlayOpacity);
  const presetClass = getPresetBackdropClass(wallpaperSettings.preset);

  return (
    <div
      id="top"
      className={`relative isolate flex min-h-screen flex-col text-[#1d1c19] transition-colors duration-150 dark:text-[#ebe9e2] ${
        hasWallpaperBackdrop ? '' : 'bg-[#f6f4ef] dark:bg-[#111317]'
      }`}
    >
      {hasWallpaperBackdrop && (
        <div
          aria-hidden="true"
          data-testid="wallpaper-backdrop"
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          {hasCustomImage && wallpaperSettings.customDataUrl ? (
            <img
              src={wallpaperSettings.customDataUrl}
              alt=""
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover transition-all duration-300 ${blurClass}`}
            />
          ) : (
            <div className={`h-full w-full transition-all duration-300 ${presetClass} ${blurClass}`} />
          )}
          <div className={`absolute inset-0 transition-colors duration-200 ${scrimClass}`} />
        </div>
      )}

      <TopNav
        activeView={activeView}
        notesCount={studyNotes.length}
        flashcardsCount={flashcards.length}
        libraryCount={phrasebook.length + history.length}
        onSelectView={setActiveView}
        onNewTranslation={handleNewTranslation}
      />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-5 pb-10 sm:px-6 sm:pt-6">
        {/* Reading Comfort & Wallpaper Strip */}
        <div className="mb-6 flex flex-wrap items-center justify-end gap-2.5 text-xs">
          <div
            role="group"
            aria-label="Reading text size"
            className="inline-flex items-center gap-1 rounded-lg border border-[#e4e0d5] bg-[#efece4]/90 p-0.5 backdrop-blur-xs dark:border-white/12 dark:bg-black/45"
          >
            {SCALE_LABELS.map((item) => {
              const active = readingScale === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setReadingScale(item.value)}
                  className={`min-h-[30px] shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                    active
                      ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Reading color theme"
            className="inline-flex items-center gap-1 rounded-lg border border-[#e4e0d5] bg-[#efece4]/90 p-0.5 backdrop-blur-xs dark:border-white/12 dark:bg-black/45"
          >
            <button
              type="button"
              aria-pressed={readingTheme === 'light'}
              onClick={() => setReadingTheme('light')}
              className={`inline-flex min-h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                readingTheme === 'light'
                  ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              Paper
            </button>
            <button
              type="button"
              aria-pressed={readingTheme === 'dark'}
              onClick={() => setReadingTheme('dark')}
              className={`inline-flex min-h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                readingTheme === 'dark'
                  ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              Night
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsWallpaperOpen(true)}
            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-medium backdrop-blur-xs transition-colors ${
              hasWallpaperBackdrop
                ? 'border-indigo-300 bg-[#fcfbf8]/85 text-indigo-900 hover:bg-[#fcfbf8] dark:border-white/15 dark:bg-black/50 dark:text-indigo-200 dark:hover:bg-black/70'
                : 'border-[#e4e0d5] bg-[#efece4]/90 text-stone-700 hover:bg-[#e7e3d8] dark:border-white/12 dark:bg-black/45 dark:text-zinc-200 dark:hover:bg-black/65'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Wallpaper &amp; Glass
          </button>
        </div>

        {activeView === 'live' && (
          <LiveTranslateView
            turns={liveTurns}
            savedEntries={phrasebook}
            readingScale={readingScale}
            surfaceClass={surfaceClass}
            onTurnsChange={setLiveTurns}
            onSaveTurn={handleToggleSaveEntry}
            onMakeNoteFromTurn={handleMakeNoteFromTurn}
            onInspectKanji={handleInspectKanji}
            onOpenInTranslator={handleAnalyzeJapanese}
          />
        )}

        {activeView === 'translator' && (
          <TranslatorWorkspace
            sourceText={sourceText}
            tone={tone}
            readingScale={readingScale}
            surfaceClass={surfaceClass}
            result={result}
            isLoading={isLoading}
            errorMessage={errorMessage}
            validationWarning={validationWarning}
            isSaved={isPhraseSaved(phrasebook, result)}
            inputRef={inputRef}
            onSourceChange={handleSourceChange}
            onToneChange={handleToneChange}
            onTranslate={() => void executeTranslation(sourceText, tone)}
            onClear={handleClear}
            onToggleSave={handleToggleSaveCurrent}
            onMakeNote={handleMakeNoteFromTranslation}
            onInspectKanji={handleInspectKanji}
            onSelectSample={handleSelectSample}
          />
        )}

        {activeView === 'study' && (
          <StudyStudioView
            notes={studyNotes}
            flashcards={flashcards}
            entries={combinedAnalyticsEntries}
            liveTurns={liveTurns}
            readingScale={readingScale}
            kanjiCache={kanjiCache}
            activeTab={studyTab}
            selectedKanji={selectedKanji}
            surfaceClass={surfaceClass}
            onTabChange={setStudyTab}
            onSelectKanji={setSelectedKanji}
            onCacheKanji={handleCacheKanji}
            onOpenNoteComposer={setNoteDraft}
            onDeleteNote={(id) => setStudyNotes((prev) => removeStudyNoteById(prev, id))}
            onAddFlashcardFromKanji={handleAddFlashcardFromKanji}
            onAddFlashcard={handleAddFlashcard}
            onAddStarterDeck={handleAddStarterDeck}
            onAddTrackedDeck={handleAddTrackedDeck}
            onSetFlashcardMastery={handleSetFlashcardMastery}
            onDeleteFlashcard={handleDeleteFlashcard}
            onOpenInTranslator={handleAnalyzeJapanese}
          />
        )}

        {activeView === 'library' && (
          <LibraryView
            history={history}
            phrasebook={phrasebook}
            surfaceClass={surfaceClass}
            onLoadInTranslator={handleLoadEntry}
            onToggleSave={handleToggleSaveEntry}
            onMakeNote={handleMakeNoteFromTranslation}
            onDeletePhrasebookEntry={(id) => setPhrasebook((prev) => removeEntryById(prev, id))}
            onDeleteHistoryEntry={(id) => setHistory((prev) => removeEntryById(prev, id))}
            onClearHistory={() => setHistory([])}
            onGoToTranslator={() => setActiveView('translator')}
            onTryGrammarExample={handleAnalyzeJapanese}
          />
        )}
      </main>

      <footer
        className={`border-t border-[#e4e0d5] dark:border-white/12 ${
          hasWallpaperBackdrop ? surfaceClass : 'bg-[#fcfbf8] dark:bg-[#12141a]'
        }`}
      >
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-2 px-4 py-5 text-xs text-stone-500 sm:flex-row sm:items-center sm:px-6 dark:text-zinc-400">
          <span>Omiso · Live Japanese Screen &amp; Study Studio</span>
          <span>Notes, flashcards, phrasebook, history, and custom wallpapers stay locally in your browser.</span>
        </div>
      </footer>

      <NoteComposerModal
        draft={noteDraft}
        onClose={() => setNoteDraft(null)}
        onSave={handleSaveNote}
      />

      <WallpaperModal
        isOpen={isWallpaperOpen}
        settings={wallpaperSettings}
        onClose={() => setIsWallpaperOpen(false)}
        onUpdateSettings={setWallpaperSettings}
        onSetCustomImage={handleSetCustomWallpaper}
        onClearCustomImage={handleClearCustomWallpaper}
      />
    </div>
  );
}
