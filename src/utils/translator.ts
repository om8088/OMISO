import type {
  TokenBreakdown,
  TranslationAlternative,
  TranslationResult,
  TranslationTone,
} from '../types/translation';

export const MAX_SOURCE_LENGTH = 4000;

export const TONE_OPTIONS: ReadonlyArray<{
  value: TranslationTone;
  label: string;
  hint: string;
}> = [
  {
    value: 'natural',
    label: 'Natural',
    hint: 'Idiomatic English matching the original register',
  },
  {
    value: 'formal',
    label: 'Formal',
    hint: 'Polished phrasing for business or polite contexts',
  },
  {
    value: 'casual',
    label: 'Casual',
    hint: 'Relaxed everyday conversational phrasing',
  },
  {
    value: 'literal',
    label: 'Literal',
    hint: 'Structure-preserving wording for study',
  },
];

const JAPANESE_SCRIPT_REGEX = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF\u3400-\u4DBF\uFF65-\uFF9F]/;

export function containsJapanese(text: string): boolean {
  return JAPANESE_SCRIPT_REGEX.test(text);
}

export interface InputValidationResult {
  valid: boolean;
  trimmed: string;
  error?: string;
  warning?: string;
}

export function validateTranslationInput(raw: string): InputValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      trimmed: '',
      error: 'Please enter Japanese text to translate.',
    };
  }

  if (trimmed.length > MAX_SOURCE_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Input exceeds ${MAX_SOURCE_LENGTH.toLocaleString()} characters. Please shorten your text.`,
    };
  }

  if (!containsJapanese(trimmed)) {
    return {
      valid: true,
      trimmed,
      warning: 'No Japanese characters detected — Romaji or mixed text will still be interpreted.',
    };
  }

  return { valid: true, trimmed };
}

export function createEntryId(prefix = 'tr'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeTranslationResponse(
  raw: unknown,
  fallbackSource: string,
  fallbackTone: TranslationTone,
): TranslationResult {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;

  const rawTokens = Array.isArray(data.tokens) ? data.tokens : [];
  const tokens: TokenBreakdown[] = rawTokens
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      surface: String(item.surface ?? '').trim(),
      reading: String(item.reading ?? '').trim(),
      romaji: String(item.romaji ?? '').trim(),
      partOfSpeech: String(item.partOfSpeech ?? '').trim(),
      meaning: String(item.meaning ?? '').trim(),
    }))
    .filter((t) => t.surface.length > 0);

  const rawAlts = Array.isArray(data.alternatives) ? data.alternatives : [];
  const alternatives: TranslationAlternative[] = rawAlts
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      phrasing: String(item.phrasing ?? '').trim(),
      context: String(item.context ?? '').trim(),
    }))
    .filter((a) => a.phrasing.length > 0);

  const toneCandidate = String(data.tone ?? fallbackTone) as TranslationTone;
  const validTones: TranslationTone[] = ['natural', 'formal', 'casual', 'literal'];
  const tone = validTones.includes(toneCandidate) ? toneCandidate : fallbackTone;

  return {
    id: createEntryId(),
    sourceText: String(data.sourceText ?? fallbackSource).trim(),
    tone,
    english: String(data.english ?? '').trim(),
    reading: String(data.reading ?? '').trim(),
    romaji: String(data.romaji ?? '').trim(),
    detectedRegister: String(data.detectedRegister ?? 'Standard').trim() || 'Standard',
    nuanceNote: String(data.nuanceNote ?? '').trim(),
    alternatives,
    tokens,
    createdAt: new Date().toISOString(),
  };
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ');
  if (safe.includes('"') || safe.includes(',')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatEntriesCsv(entries: TranslationResult[]): string {
  const header = ['Japanese', 'Reading', 'Romaji', 'English', 'Tone', 'Register', 'Saved At'];
  const rows = entries.map((entry) =>
    [
      entry.sourceText,
      entry.reading,
      entry.romaji,
      entry.english,
      entry.tone,
      entry.detectedRegister,
      entry.createdAt,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

export function formatRelativeTimestamp(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) {
    return '';
  }
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}
