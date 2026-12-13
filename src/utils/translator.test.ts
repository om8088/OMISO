import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SOURCE_LENGTH,
  containsJapanese,
  formatEntriesCsv,
  normalizeTranslationResponse,
  validateTranslationInput,
} from './translator';
import {
  addHistoryEntry,
  filterTranslationEntries,
  isPhraseSaved,
  removeEntryById,
  toggleSavedPhrase,
} from './storage';
import type { TranslationResult } from '../types/translation';

function makeEntry(overrides: Partial<TranslationResult> = {}): TranslationResult {
  return {
    id: overrides.id ?? 'tr_test_1',
    sourceText: overrides.sourceText ?? 'おはようございます',
    tone: overrides.tone ?? 'natural',
    english: overrides.english ?? 'Good morning',
    reading: overrides.reading ?? 'おはようございます',
    romaji: overrides.romaji ?? 'Ohayō gozaimasu',
    detectedRegister: overrides.detectedRegister ?? 'Polite (Desu/Masu)',
    nuanceNote: overrides.nuanceNote ?? 'Standard polite morning greeting.',
    alternatives: overrides.alternatives ?? [],
    tokens: overrides.tokens ?? [],
    createdAt: overrides.createdAt ?? '2026-12-13T10:00:00.000Z',
  };
}

test('containsJapanese detects hiragana, katakana, and kanji accurately', () => {
  assert.equal(containsJapanese('こんにちは'), true);
  assert.equal(containsJapanese('ラーメン'), true);
  assert.equal(containsJapanese('東京駅'), true);
  assert.equal(containsJapanese('Hello Tokyo 2026'), false);
  assert.equal(containsJapanese('Ohayou gozaimasu'), false);
});

test('validateTranslationInput rejects empty or oversized text and warns on non-Japanese input', () => {
  const empty = validateTranslationInput('   \n\t  ');
  assert.equal(empty.valid, false);
  assert.ok(empty.error);

  const oversized = validateTranslationInput('あ'.repeat(MAX_SOURCE_LENGTH + 1));
  assert.equal(oversized.valid, false);
  assert.ok(oversized.error);

  const romaji = validateTranslationInput('  Arigatou gozaimasu  ');
  assert.equal(romaji.valid, true);
  assert.equal(romaji.trimmed, 'Arigatou gozaimasu');
  assert.ok(romaji.warning);

  const japanese = validateTranslationInput('  ありがとうございます  ');
  assert.equal(japanese.valid, true);
  assert.equal(japanese.trimmed, 'ありがとうございます');
  assert.equal(japanese.warning, undefined);
});

test('normalizeTranslationResponse sanitizes partial payloads and filters empty tokens', () => {
  const result = normalizeTranslationResponse(
    {
      english: ' Thank you very much. ',
      reading: 'ありがとう ございます',
      romaji: 'Arigatō gozaimasu',
      detectedRegister: 'Polite',
      tokens: [
        {
          surface: 'ありがとう',
          reading: 'ありがとう',
          romaji: 'arigatō',
          partOfSpeech: 'Expression',
          meaning: 'thank you',
        },
        {
          surface: '   ',
          reading: '',
          romaji: '',
          partOfSpeech: '',
          meaning: '',
        },
      ],
    },
    'ありがとうございます',
    'formal',
  );

  assert.equal(result.sourceText, 'ありがとうございます');
  assert.equal(result.english, 'Thank you very much.');
  assert.equal(result.tone, 'formal');
  assert.equal(result.tokens.length, 1);
  assert.equal(result.tokens[0].surface, 'ありがとう');
});

test('formatEntriesCsv escapes quotes, commas, and newlines', () => {
  const csv = formatEntriesCsv([
    makeEntry({
      sourceText: 'はい, 分かりました',
      english: 'Yes, "understood"\nRight away',
    }),
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"はい, 分かりました"'));
  assert.ok(lines[1].includes('"Yes, ""understood"" Right away"'));
});

test('addHistoryEntry deduplicates same sourceText and tone and preserves newest first', () => {
  const first = makeEntry({ id: 'tr_1', sourceText: 'ありがとう', tone: 'natural', english: 'Thanks' });
  const second = makeEntry({ id: 'tr_2', sourceText: 'すみません', tone: 'formal', english: 'Excuse me' });
  const updatedFirst = makeEntry({ id: 'tr_3', sourceText: 'ありがとう', tone: 'natural', english: 'Thank you' });

  let history = addHistoryEntry([], first);
  history = addHistoryEntry(history, second);
  history = addHistoryEntry(history, updatedFirst);

  assert.equal(history.length, 2);
  assert.equal(history[0].id, 'tr_3');
  assert.equal(history[1].id, 'tr_2');
});

test('toggleSavedPhrase, isPhraseSaved, and removeEntryById manage saved entries cleanly', () => {
  const entry = makeEntry({ id: 'tr_save_1' });
  assert.equal(isPhraseSaved([], entry), false);

  const added = toggleSavedPhrase([], entry);
  assert.equal(added.isSaved, true);
  assert.equal(added.next.length, 1);
  assert.equal(isPhraseSaved(added.next, entry), true);

  const removed = toggleSavedPhrase(added.next, entry);
  assert.equal(removed.isSaved, false);
  assert.equal(removed.next.length, 0);

  const afterDelete = removeEntryById([entry], 'tr_save_1');
  assert.equal(afterDelete.length, 0);
});

test('filterTranslationEntries matches across Japanese, English, Romaji, and tone filter', () => {
  const entries = [
    makeEntry({
      id: '1',
      sourceText: '東京駅はどこですか',
      english: 'Where is Tokyo Station?',
      romaji: 'Tōkyō-eki wa doko desu ka',
      tone: 'natural',
    }),
    makeEntry({
      id: '2',
      sourceText: '資料を確認してください',
      english: 'Please review the document.',
      romaji: 'Shiryō o kakunin shite kudasai',
      tone: 'formal',
    }),
  ];

  assert.equal(filterTranslationEntries(entries, 'station').length, 1);
  assert.equal(filterTranslationEntries(entries, 'Shiryō').length, 1);
  assert.equal(filterTranslationEntries(entries, '東京').length, 1);
  assert.equal(filterTranslationEntries(entries, '', 'formal').length, 1);
  assert.equal(filterTranslationEntries(entries, 'station', 'formal').length, 0);
});
