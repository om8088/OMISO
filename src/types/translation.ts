export type TranslationTone = 'natural' | 'formal' | 'casual' | 'literal';

export interface TokenBreakdown {
  surface: string;
  reading: string;
  romaji: string;
  partOfSpeech: string;
  meaning: string;
}

export interface TranslationAlternative {
  phrasing: string;
  context: string;
}

export interface TranslationResult {
  id: string;
  sourceText: string;
  tone: TranslationTone;
  english: string;
  reading: string;
  romaji: string;
  detectedRegister: string;
  nuanceNote: string;
  alternatives: TranslationAlternative[];
  tokens: TokenBreakdown[];
  createdAt: string;
}

export interface SamplePhrase {
  id: string;
  category: 'Daily' | 'Business' | 'Travel' | 'Idioms';
  japanese: string;
  reading: string;
  romaji: string;
  previewEnglish: string;
  tone: TranslationTone;
}

export type ActiveView = 'translator' | 'live' | 'study' | 'library';

export type LibraryTab = 'phrasebook' | 'history' | 'guide';

export type LiveAudioSource = 'microphone' | 'system';

export type ReadingTheme = 'light' | 'dark';

export type ReadingScale = 'normal' | 'large' | 'xl';

export type LiveDisplayLayout = 'bilingual' | 'english';

export interface LiveTurn {
  id: string;
  japanese: string;
  english: string;
  createdAt: string;
}

export interface StudyNote {
  id: string;
  title: string;
  japanese: string;
  reading: string;
  english: string;
  noteBody: string;
  tags: string[];
  source: 'translator' | 'live' | 'kanji' | 'manual';
  createdAt: string;
  updatedAt: string;
}

export interface KanjiCompound {
  word: string;
  reading: string;
  meaning: string;
}

export interface KanjiInsight {
  kanji: string;
  meaning: string;
  onyomi: string[];
  kunyomi: string[];
  radical: string;
  components: string;
  strokes: number;
  jlpt: string;
  understandingNote: string;
  compounds: KanjiCompound[];
}

export interface WordFrequencyItem {
  surface: string;
  reading: string;
  romaji: string;
  partOfSpeech: string;
  meaning: string;
  count: number;
  kanjiChars: string[];
  examples: string[];
}

export interface KanjiFrequencyItem {
  kanji: string;
  count: number;
  sampleWords: string[];
}

export type FlashcardMastery = 'learning' | 'known';

export interface KanjiFlashcard {
  id: string;
  kanji: string;
  meaning: string;
  onyomi: string[];
  kunyomi: string[];
  radical: string;
  components: string;
  understandingNote: string;
  exampleWord: string;
  exampleReading: string;
  deckName: string;
  mastery: FlashcardMastery;
  createdAt: string;
}

export type WallpaperPreset = 'none' | 'washi' | 'twilight' | 'matcha' | 'custom';

export interface WallpaperSettings {
  preset: WallpaperPreset;
  customDataUrl: string | null;
  customFileName: string | null;
  blurPx: number;
  overlayOpacity: number;
  surfaceOpacity: number;
  surfaceBlurPx: number;
}
