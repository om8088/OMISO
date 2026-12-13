import type {
  KanjiFrequencyItem,
  LiveTurn,
  StudyNote,
  TranslationResult,
  WordFrequencyItem,
} from '../types/translation';

const KANJI_RE = /[\u4E00-\u9FAF]/g;
const HAS_JA_WORD_RE = /[\u3040-\u30FF\u4E00-\u9FAF]/;
const PUNCT_ONLY_RE = /^[\s。、．，！？!?・…「」『』()（）\-~〜,.]+$/;

const GRAMMAR_PARTICLE_POS = new Set([
  'particle',
  'copula',
  'auxiliary',
  'auxiliary verb',
  'punctuation',
  'symbol',
]);

export function extractKanjiChars(text: string): string[] {
  const matches = text.match(KANJI_RE);
  return matches ?? [];
}

export function isContentPartOfSpeech(partOfSpeech: string): boolean {
  const norm = partOfSpeech.trim().toLowerCase();
  if (!norm) return true;
  return !GRAMMAR_PARTICLE_POS.has(norm);
}

export function segmentJapaneseText(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const IntlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locale: string,
      options: { granularity: 'word' | 'grapheme' | 'sentence' },
    ) => {
      segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }>;
    };
  };

  if (typeof IntlWithSegmenter.Segmenter === 'function') {
    const segmenter = new IntlWithSegmenter.Segmenter('ja', { granularity: 'word' });
    const out: string[] = [];
    for (const part of segmenter.segment(trimmed)) {
      const seg = part.segment.trim();
      if (!seg || PUNCT_ONLY_RE.test(seg) || !HAS_JA_WORD_RE.test(seg)) {
        continue;
      }
      out.push(seg);
    }
    return out;
  }

  return trimmed.match(/[\u4E00-\u9FAF]+[\u3040-\u309F]*|[\u30A0-\u30FF]+|[\u3040-\u309F]+/g) ?? [];
}

interface CorpusSlice {
  text: string;
  tokens: TranslationResult['tokens'];
}

function buildDeduplicatedCorpus(
  entries: TranslationResult[],
  notes: StudyNote[],
  liveTurns: LiveTurn[],
): CorpusSlice[] {
  const bySourceText = new Map<string, CorpusSlice>();

  for (const entry of entries) {
    const key = entry.sourceText.trim();
    if (!key) continue;
    const existing = bySourceText.get(key);
    if (!existing || entry.tokens.length > existing.tokens.length) {
      bySourceText.set(key, { text: key, tokens: entry.tokens });
    }
  }

  const slices: CorpusSlice[] = Array.from(bySourceText.values());

  for (const note of notes) {
    const clean = note.japanese.trim();
    if (!clean) continue;
    if (!bySourceText.has(clean)) {
      slices.push({ text: clean, tokens: [] });
    }
  }

  for (const turn of liveTurns) {
    const clean = turn.japanese.trim();
    if (!clean) continue;
    if (!bySourceText.has(clean)) {
      slices.push({ text: clean, tokens: [] });
    }
  }

  return slices;
}

export function computeWordFrequency(
  entries: TranslationResult[],
  notes: StudyNote[],
  liveTurns: LiveTurn[],
  includeParticles = false,
): WordFrequencyItem[] {
  const tokenGlossary = new Map<
    string,
    { reading: string; romaji: string; partOfSpeech: string; meaning: string }
  >();

  for (const entry of entries) {
    for (const tok of entry.tokens) {
      const key = tok.surface.trim();
      if (!key || PUNCT_ONLY_RE.test(key)) continue;
      if (!tokenGlossary.has(key) || (tok.meaning && !tokenGlossary.get(key)?.meaning)) {
        tokenGlossary.set(key, {
          reading: tok.reading,
          romaji: tok.romaji,
          partOfSpeech: tok.partOfSpeech,
          meaning: tok.meaning,
        });
      }
    }
  }

  const corpus = buildDeduplicatedCorpus(entries, notes, liveTurns);
  const counts = new Map<string, WordFrequencyItem>();

  const recordWord = (
    surface: string,
    meta: { reading: string; romaji: string; partOfSpeech: string; meaning: string },
    examplePhrase: string,
  ) => {
    const clean = surface.trim();
    if (!clean || PUNCT_ONLY_RE.test(clean) || !HAS_JA_WORD_RE.test(clean)) {
      return;
    }
    if (!includeParticles && !isContentPartOfSpeech(meta.partOfSpeech)) {
      return;
    }

    const existing = counts.get(clean);
    if (existing) {
      existing.count += 1;
      if (!existing.reading && meta.reading) existing.reading = meta.reading;
      if (!existing.romaji && meta.romaji) existing.romaji = meta.romaji;
      if (!existing.meaning && meta.meaning) existing.meaning = meta.meaning;
      if (!existing.partOfSpeech && meta.partOfSpeech) existing.partOfSpeech = meta.partOfSpeech;
      if (examplePhrase && existing.examples.length < 3 && !existing.examples.includes(examplePhrase)) {
        existing.examples.push(examplePhrase);
      }
    } else {
      const uniqueKanji = Array.from(new Set(extractKanjiChars(clean)));
      counts.set(clean, {
        surface: clean,
        reading: meta.reading,
        romaji: meta.romaji,
        partOfSpeech: meta.partOfSpeech,
        meaning: meta.meaning,
        count: 1,
        kanjiChars: uniqueKanji,
        examples: examplePhrase ? [examplePhrase] : [],
      });
    }
  };

  for (const slice of corpus) {
    if (slice.tokens.length > 0) {
      for (const tok of slice.tokens) {
        recordWord(
          tok.surface,
          {
            reading: tok.reading,
            romaji: tok.romaji,
            partOfSpeech: tok.partOfSpeech,
            meaning: tok.meaning,
          },
          slice.text,
        );
      }
    } else {
      const segments = segmentJapaneseText(slice.text);
      for (const seg of segments) {
        const known = tokenGlossary.get(seg);
        if (!includeParticles && !known && seg.length === 1 && /^[\u3040-\u309F]$/.test(seg)) {
          continue;
        }
        recordWord(
          seg,
          known ?? { reading: '', romaji: '', partOfSpeech: 'Word', meaning: '' },
          slice.text,
        );
      }
    }
  }

  return Array.from(counts.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return b.kanjiChars.length - a.kanjiChars.length;
  });
}

export function computeKanjiFrequency(
  entries: TranslationResult[],
  notes: StudyNote[],
  liveTurns: LiveTurn[],
): KanjiFrequencyItem[] {
  const corpus = buildDeduplicatedCorpus(entries, notes, liveTurns);
  const kanjiMap = new Map<string, KanjiFrequencyItem>();

  for (const slice of corpus) {
    const words =
      slice.tokens.length > 0
        ? slice.tokens.map((t) => t.surface)
        : segmentJapaneseText(slice.text);

    for (const word of words) {
      const chars = extractKanjiChars(word);
      for (const k of chars) {
        const existing = kanjiMap.get(k);
        if (existing) {
          existing.count += 1;
          if (word && existing.sampleWords.length < 4 && !existing.sampleWords.includes(word)) {
            existing.sampleWords.push(word);
          }
        } else {
          kanjiMap.set(k, {
            kanji: k,
            count: 1,
            sampleWords: word ? [word] : [],
          });
        }
      }
    }
  }

  return Array.from(kanjiMap.values()).sort((a, b) => b.count - a.count);
}
