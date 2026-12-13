import test from 'node:test';
import assert from 'node:assert/strict';
import type { LiveTurn, StudyNote, TranslationResult } from '../types/translation';
import {
  computeKanjiFrequency,
  computeWordFrequency,
  extractKanjiChars,
  isContentPartOfSpeech,
  segmentJapaneseText,
} from './studyAnalytics';
import {
  buildFlashcardFromKanjiInsight,
  filterStudyNotes,
  removeFlashcardById,
  removeStudyNoteById,
  setFlashcardMastery,
  upsertFlashcard,
  upsertStudyNote,
} from './storage';
import { computeScaledDimensions } from './wallpaper';

const sampleEntries: TranslationResult[] = [
  {
    id: 't1',
    sourceText: '今日の会議は何時からですか',
    tone: 'natural',
    english: 'What time does today’s meeting start?',
    reading: 'きょう の かいぎ は なんじ から です か',
    romaji: 'kyō no kaigi wa nanji kara desu ka',
    detectedRegister: 'Polite',
    nuanceNote: '',
    alternatives: [],
    tokens: [
      { surface: '今日', reading: 'きょう', romaji: 'kyō', partOfSpeech: 'Noun', meaning: 'today' },
      { surface: 'の', reading: 'の', romaji: 'no', partOfSpeech: 'Particle', meaning: 'possessive' },
      { surface: '会議', reading: 'かいぎ', romaji: 'kaigi', partOfSpeech: 'Noun', meaning: 'meeting' },
      { surface: 'は', reading: 'は', romaji: 'wa', partOfSpeech: 'Particle', meaning: 'topic' },
      { surface: '何時', reading: 'なんじ', romaji: 'nanji', partOfSpeech: 'Pronoun', meaning: 'what time' },
    ],
    createdAt: '2026-12-13T10:00:00.000Z',
  },
  // Duplicate phrasebook save of same sourceText should not double-count
  {
    id: 't1-saved',
    sourceText: '今日の会議は何時からですか',
    tone: 'formal',
    english: 'When will today’s meeting begin?',
    reading: 'きょう の かいぎ は なんじ から です か',
    romaji: 'kyō no kaigi wa nanji kara desu ka',
    detectedRegister: 'Formal',
    nuanceNote: '',
    alternatives: [],
    tokens: [
      { surface: '今日', reading: 'きょう', romaji: 'kyō', partOfSpeech: 'Noun', meaning: 'today' },
      { surface: '会議', reading: 'かいぎ', romaji: 'kaigi', partOfSpeech: 'Noun', meaning: 'meeting' },
    ],
    createdAt: '2026-12-13T10:02:00.000Z',
  },
  {
    id: 't2',
    sourceText: '明日の会議も今日と同じ時間です',
    tone: 'natural',
    english: 'Tomorrow’s meeting is at the same time as today.',
    reading: 'あした の かいぎ も きょう と おなじ じかん です',
    romaji: 'ashita no kaigi mo kyō to onaji jikan desu',
    detectedRegister: 'Polite',
    nuanceNote: '',
    alternatives: [],
    tokens: [
      { surface: '明日', reading: 'あした', romaji: 'ashita', partOfSpeech: 'Noun', meaning: 'tomorrow' },
      { surface: '会議', reading: 'かいぎ', romaji: 'kaigi', partOfSpeech: 'Noun', meaning: 'meeting' },
      { surface: '今日', reading: 'きょう', romaji: 'kyō', partOfSpeech: 'Noun', meaning: 'today' },
      { surface: '時間', reading: 'じかん', romaji: 'jikan', partOfSpeech: 'Noun', meaning: 'time' },
    ],
    createdAt: '2026-12-13T10:05:00.000Z',
  },
];

const sampleNotes: StudyNote[] = [
  {
    id: 'n1',
    title: 'Meeting vocabulary',
    japanese: '会議の準備',
    reading: 'かいぎのじゅんび',
    english: 'Meeting preparation',
    noteBody: 'Remember 会議 means conference/meeting.',
    tags: ['business'],
    source: 'translator',
    createdAt: '2026-12-13T10:10:00.000Z',
    updatedAt: '2026-12-13T10:10:00.000Z',
  },
];

const sampleLive: LiveTurn[] = [
  {
    id: 'l1',
    japanese: '会議が始まります',
    english: 'The meeting is starting.',
    createdAt: '2026-12-13T10:15:00.000Z',
  },
];

test('extractKanjiChars and isContentPartOfSpeech classify tokens accurately', () => {
  assert.deepEqual(extractKanjiChars('今日の会議です'), ['今', '日', '会', '議']);
  assert.equal(isContentPartOfSpeech('Noun'), true);
  assert.equal(isContentPartOfSpeech('Particle'), false);
  assert.equal(isContentPartOfSpeech('Copula'), false);
});

test('segmentJapaneseText splits Japanese text into clean word-like segments', () => {
  const segs = segmentJapaneseText('会議の準備。');
  assert.ok(segs.includes('会議'));
  assert.ok(segs.includes('準備'));
  assert.ok(!segs.includes('。'));
});

test('computeWordFrequency ranks most used words across entries, notes, and live captions without double counting duplicates', () => {
  const contentWords = computeWordFrequency(sampleEntries, sampleNotes, sampleLive, false);
  assert.equal(contentWords[0].surface, '会議');
  assert.equal(contentWords[0].count, 4);
  assert.equal(contentWords[0].reading, 'かいぎ');
  assert.equal(contentWords[0].meaning, 'meeting');
  assert.deepEqual(contentWords[0].kanjiChars, ['会', '議']);

  const kyou = contentWords.find((w) => w.surface === '今日');
  assert.equal(kyou?.count, 2);
  assert.equal(contentWords.some((w) => w.surface === 'の'), false);

  const allWords = computeWordFrequency(sampleEntries, sampleNotes, sampleLive, true);
  assert.equal(allWords.some((w) => w.surface === 'の'), true);
});

test('computeKanjiFrequency ranks kanji occurrences and attaches sample words', () => {
  const kanji = computeKanjiFrequency(sampleEntries, sampleNotes, sampleLive);
  assert.equal(kanji[0].kanji, '会');
  assert.equal(kanji[0].count, 4);
  assert.ok(kanji[0].sampleWords.includes('会議'));

  const dayKanji = kanji.find((k) => k.kanji === '日');
  assert.equal(dayKanji?.count, 3);
});

test('study note helpers upsert, filter, and remove notes cleanly', () => {
  let list = upsertStudyNote([], sampleNotes[0]);
  assert.equal(list.length, 1);

  const updated = { ...sampleNotes[0], noteBody: 'Updated body', tags: ['work'] };
  list = upsertStudyNote(list, updated);
  assert.equal(list.length, 1);
  assert.equal(list[0].noteBody, 'Updated body');

  assert.equal(filterStudyNotes(list, 'work').length, 1);
  assert.equal(filterStudyNotes(list, '会議').length, 1);
  assert.equal(filterStudyNotes(list, 'nomatch').length, 0);

  list = removeStudyNoteById(list, 'n1');
  assert.equal(list.length, 0);
});

test('flashcard helpers build, deduplicate by kanji+deck, toggle mastery, and remove cards', () => {
  const card = buildFlashcardFromKanjiInsight(
    {
      kanji: '会',
      meaning: 'meet, meeting',
      onyomi: ['カイ'],
      kunyomi: ['あ.う'],
      radical: '人',
      components: '人 + 云',
      strokes: 6,
      jlpt: 'N4',
      understandingNote: 'People gathering under one roof.',
      compounds: [{ word: '会議', reading: 'かいぎ', meaning: 'meeting' }],
    },
    'Business',
  );

  let deck = upsertFlashcard([], card);
  assert.equal(deck.length, 1);
  assert.equal(deck[0].mastery, 'learning');

  // Re-adding same kanji to same deck updates instead of duplicating
  deck = upsertFlashcard(deck, { ...card, id: 'other-id', meaning: 'meet, association' });
  assert.equal(deck.length, 1);
  assert.equal(deck[0].meaning, 'meet, association');

  deck = setFlashcardMastery(deck, deck[0].id, 'known');
  assert.equal(deck[0].mastery, 'known');

  deck = removeFlashcardById(deck, deck[0].id);
  assert.equal(deck.length, 0);
});

test('computeScaledDimensions downscales oversized wallpapers while preserving aspect ratio', () => {
  assert.deepEqual(computeScaledDimensions(3840, 2160, 1920), { width: 1920, height: 1080 });
  assert.deepEqual(computeScaledDimensions(1080, 1920, 1920), { width: 1080, height: 1920 });
  assert.deepEqual(computeScaledDimensions(1280, 720, 1920), { width: 1280, height: 720 });
});
