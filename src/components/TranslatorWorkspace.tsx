import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  Copy,
  Eraser,
  FileText,
  Languages,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { SAMPLE_PHRASES } from '../data/samples';
import type { ReadingScale, SamplePhrase, TranslationResult, TranslationTone } from '../types/translation';
import { extractKanjiChars } from '../utils/studyAnalytics';
import { MAX_SOURCE_LENGTH, TONE_OPTIONS } from '../utils/translator';

interface TranslatorWorkspaceProps {
  sourceText: string;
  tone: TranslationTone;
  readingScale: ReadingScale;
  surfaceClass: string;
  result: TranslationResult | null;
  isLoading: boolean;
  errorMessage: string | null;
  validationWarning: string | null;
  isSaved: boolean;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  onSourceChange: (value: string) => void;
  onToneChange: (tone: TranslationTone) => void;
  onTranslate: () => void;
  onClear: () => void;
  onToggleSave: () => void;
  onMakeNote: (result: TranslationResult) => void;
  onInspectKanji: (kanji: string) => void;
  onSelectSample: (sample: SamplePhrase) => void;
}

const TRANSLATION_SIZE_CLASSES: Record<ReadingScale, string> = {
  normal: 'text-lg leading-[1.7] sm:text-xl',
  large: 'text-xl leading-[1.75] sm:text-2xl',
  xl: 'text-2xl leading-[1.7] sm:text-[1.7rem]',
};

export function TranslatorWorkspace({
  sourceText,
  tone,
  readingScale,
  surfaceClass,
  result,
  isLoading,
  errorMessage,
  validationWarning,
  isSaved,
  inputRef,
  onSourceChange,
  onToneChange,
  onTranslate,
  onClear,
  onToggleSave,
  onMakeNote,
  onInspectKanji,
  onSelectSample,
}: TranslatorWorkspaceProps) {
  const [copiedTarget, setCopiedTarget] = useState<'main' | string | null>(null);
  const [showReadingGuide, setShowReadingGuide] = useState(true);
  const copyTimerRef = useRef<number | null>(null);

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const handleCopy = async (text: string, key: 'main' | string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(key);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const handleSpeak = (text: string, lang: 'ja-JP' | 'en-US') => {
    if (!canSpeak || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = lang === 'ja-JP' ? 0.92 : 1;
    window.speechSynthesis.speak(utterance);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onTranslate();
    }
  };

  const charCount = sourceText.length;

  return (
    <div className="space-y-10">
      <section aria-labelledby="workspace-heading" className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h1
              id="workspace-heading"
              className="font-display text-2xl font-semibold tracking-tight text-[#1d1c19] sm:text-3xl dark:text-[#ebe9e2]"
            >
              Japanese to English Translation
            </h1>
            <p className="max-w-2xl text-sm text-stone-600 dark:text-zinc-400">
              Translate Kanji, Hiragana, Katakana, or Romaji with register nuance, reading guides, and word-by-word analysis.
            </p>
          </div>

          <div className="flex flex-col gap-1.5 sm:items-end">
            <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
              Output tone
            </span>
            <div
              role="group"
              aria-label="Translation tone"
              className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4] p-1 dark:border-[#272b34] dark:bg-[#15181e]"
            >
              {TONE_OPTIONS.map((option) => {
                const active = tone === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    title={option.hint}
                    onClick={() => onToneChange(option.value)}
                    className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                      active
                        ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                        : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
          {/* Left Pane: Japanese Source Input */}
          <div className={`flex flex-col justify-between rounded-xl border border-[#e4e0d5] dark:border-[#272b34] ${surfaceClass}`}>
            <div className="flex items-center justify-between border-b border-[#ece8df] px-5 py-3.5 dark:border-[#232730]">
              <div className="flex items-center gap-2 text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                <label htmlFor="japanese-source-input">Japanese</label>
                <span aria-hidden="true" className="text-stone-300 dark:text-zinc-600">
                  ·
                </span>
                <span className="text-xs font-normal text-stone-500 dark:text-zinc-400">
                  日本語
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span
                  data-testid="source-char-count"
                  className={`font-mono text-xs tabular-nums ${
                    charCount > MAX_SOURCE_LENGTH
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-stone-500 dark:text-zinc-400'
                  }`}
                >
                  {charCount.toLocaleString()} / {MAX_SOURCE_LENGTH.toLocaleString()}
                </span>

                {sourceText.length > 0 && (
                  <button
                    type="button"
                    onClick={onClear}
                    aria-label="Clear Japanese input"
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-[#efece4] hover:text-[#1d1c19] focus-visible:outline-2 focus-visible:outline-indigo-700 dark:text-zinc-400 dark:hover:bg-[#232730] dark:hover:text-[#ebe9e2]"
                  >
                    <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-1 flex-col p-6">
              <textarea
                ref={inputRef}
                id="japanese-source-input"
                lang="ja"
                rows={7}
                value={sourceText}
                onChange={(e) => onSourceChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="日本語を入力してください — Type or paste Japanese text here..."
                className={`min-h-[210px] w-full flex-1 resize-y bg-transparent text-[#1d1c19] placeholder:text-stone-400 focus:outline-none dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 ${TRANSLATION_SIZE_CLASSES[readingScale]}`}
              />

              {validationWarning && !errorMessage && (
                <p className="mt-3 text-xs text-amber-800 dark:text-amber-300" role="status">
                  {validationWarning}
                </p>
              )}

              {errorMessage && !result && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ece8df] px-5 py-3.5 dark:border-[#232730]">
              <div className="flex items-center gap-2">
                {canSpeak && (
                  <button
                    type="button"
                    disabled={!sourceText.trim()}
                    onClick={() => handleSpeak(sourceText, 'ja-JP')}
                    aria-label="Listen to Japanese pronunciation"
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] px-3 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-[#f2efe8] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:text-zinc-200 dark:hover:bg-[#21252d]"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    Listen (JA)
                  </button>
                )}
                <span className="hidden text-xs text-stone-400 sm:inline dark:text-zinc-500">
                  Ctrl/Cmd + Enter
                </span>
              </div>

              <button
                type="button"
                onClick={onTranslate}
                disabled={isLoading}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-indigo-900 px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-indigo-800 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Languages className="h-4 w-4" aria-hidden="true" />
                {isLoading ? 'Translating...' : 'Translate'}
              </button>
            </div>
          </div>

          {/* Right Pane: English Translation Output */}
          <div
            data-testid="translation-output-pane"
            className={`flex flex-col justify-between rounded-xl border border-[#e4e0d5] dark:border-[#272b34] ${surfaceClass}`}
          >
            <div className="flex items-center justify-between border-b border-[#ece8df] px-5 py-3.5 dark:border-[#232730]">
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                <span>English</span>
                {result && (
                  <>
                    <span aria-hidden="true" className="text-stone-300 dark:text-zinc-600">
                      ·
                    </span>
                    <span className="text-xs font-normal text-stone-500 dark:text-zinc-400">
                      {result.detectedRegister}
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-zinc-600">
                      ·
                    </span>
                    <span className="text-xs font-normal capitalize text-stone-500 dark:text-zinc-400">
                      {result.tone} tone
                    </span>
                  </>
                )}
              </div>

              {result && !isLoading && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReadingGuide((prev) => !prev)}
                    aria-pressed={showReadingGuide}
                    className="min-h-[32px] shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-[#efece4] hover:text-[#1d1c19] focus-visible:outline-2 focus-visible:outline-indigo-700 dark:text-zinc-400 dark:hover:bg-[#232730] dark:hover:text-[#ebe9e2]"
                  >
                    {showReadingGuide ? 'Hide reading' : 'Show reading'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col justify-between p-6">
              {isLoading ? (
                <div
                  aria-busy="true"
                  aria-label="Translating Japanese text"
                  className="space-y-4 py-2"
                >
                  <div className="h-6 w-4/5 animate-pulse rounded bg-[#ece8df] dark:bg-[#232730]" />
                  <div className="h-6 w-3/5 animate-pulse rounded bg-[#ece8df] dark:bg-[#232730]" />
                  <div className="mt-6 border-t border-[#ece8df] pt-4 dark:border-[#232730]">
                    <div className="h-4 w-2/3 animate-pulse rounded bg-[#ece8df] dark:bg-[#232730]" />
                    <div className="mt-2 h-4 w-1/2 animate-pulse rounded bg-[#ece8df] dark:bg-[#232730]" />
                  </div>
                </div>
              ) : errorMessage && result ? (
                <div
                  role="alert"
                  className="flex flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onTranslate}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50 dark:border-red-800 dark:bg-[#21252d] dark:text-red-200 dark:hover:bg-[#2a2f3a]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              ) : result ? (
                <div className="space-y-5">
                  <p
                    data-testid="english-translation-text"
                    className={`max-w-[65ch] font-medium text-[#1d1c19] dark:text-[#ebe9e2] ${TRANSLATION_SIZE_CLASSES[readingScale]}`}
                  >
                    {result.english}
                  </p>

                  {showReadingGuide && (result.reading || result.romaji) && (
                    <div className="space-y-2 border-t border-[#ece8df] pt-4 dark:border-[#232730]">
                      {result.reading && (
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
                          <span className="w-20 shrink-0 text-xs font-medium text-stone-500 dark:text-zinc-400">
                            Reading
                          </span>
                          <span lang="ja" className="text-sm leading-relaxed text-stone-800 dark:text-zinc-200">
                            {result.reading}
                          </span>
                        </div>
                      )}
                      {result.romaji && (
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
                          <span className="w-20 shrink-0 text-xs font-medium text-stone-500 dark:text-zinc-400">
                            Romaji
                          </span>
                          <span className="font-mono text-sm leading-relaxed text-stone-700 dark:text-zinc-300">
                            {result.romaji}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {result.nuanceNote && (
                    <div className="border-t border-[#ece8df] pt-4 dark:border-[#232730]">
                      <h2 className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                        Nuance &amp; grammar note
                      </h2>
                      <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-stone-700 dark:text-zinc-300">
                        {result.nuanceNote}
                      </p>
                    </div>
                  )}

                  {result.alternatives.length > 0 && (
                    <div className="border-t border-[#ece8df] pt-4 dark:border-[#232730]">
                      <h2 className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                        Alternative phrasings
                      </h2>
                      <ul className="mt-2 space-y-2.5">
                        {result.alternatives.map((alt, idx) => (
                          <li
                            key={`${alt.phrasing}-${idx}`}
                            className="flex items-start justify-between gap-3 text-sm"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-medium leading-snug text-stone-800 dark:text-zinc-200">
                                {alt.phrasing}
                              </p>
                              <p className="text-xs text-stone-500 dark:text-zinc-400">
                                {alt.context}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(alt.phrasing, `alt-${idx}`)}
                              aria-label={`Copy alternative phrasing: ${alt.phrasing}`}
                              className="shrink-0 whitespace-nowrap pt-0.5 text-xs font-medium text-indigo-800 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-700 dark:text-indigo-400"
                            >
                              {copiedTarget === `alt-${idx}` ? 'Copied' : 'Copy'}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-start justify-center py-8 text-left">
                  <p className="text-base font-medium text-stone-800 dark:text-zinc-200">
                    Ready to translate
                  </p>
                  <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500 dark:text-zinc-400">
                    Enter any Japanese sentence on the left or choose a sample phrase below to view the English translation, Kana reading, Romaji, and word-by-word breakdown.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ece8df] px-5 py-3.5 dark:border-[#232730]">
              <div className="flex items-center gap-2">
                {canSpeak && (
                  <button
                    type="button"
                    disabled={!result?.english || isLoading}
                    onClick={() => result && handleSpeak(result.english, 'en-US')}
                    aria-label="Listen to English translation"
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] px-3 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-[#f2efe8] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:text-zinc-200 dark:hover:bg-[#21252d]"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    Listen (EN)
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!result || isLoading}
                  onClick={() => result && onMakeNote(result)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-3.5 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-[#f2efe8] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Make Note
                </button>

                <button
                  type="button"
                  disabled={!result || isLoading}
                  onClick={onToggleSave}
                  aria-pressed={isSaved}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                    isSaved
                      ? 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-[#e4e0d5] bg-[#fcfbf8] text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]'
                  }`}
                >
                  <Bookmark
                    className={`h-4 w-4 ${isSaved ? 'fill-indigo-900 dark:fill-indigo-300' : ''}`}
                    aria-hidden="true"
                  />
                  {isSaved ? 'Saved' : 'Save to Phrasebook'}
                </button>

                <button
                  type="button"
                  disabled={!result?.english || isLoading}
                  onClick={() => result && handleCopy(result.english, 'main')}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-3.5 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-[#f2efe8] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                >
                  {copiedTarget === 'main' ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Word-by-Word Linguistic Breakdown */}
      {result && result.tokens.length > 0 && !isLoading && (
        <section
          aria-labelledby="breakdown-heading"
          data-testid="word-breakdown-section"
          className={`rounded-xl border border-[#e4e0d5] p-6 dark:border-[#272b34] ${surfaceClass}`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#ece8df] pb-4 dark:border-[#232730]">
            <div>
              <h2
                id="breakdown-heading"
                className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]"
              >
                Word-by-Word Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                Sequential morphemes, readings, parts of speech, and English glosses.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-zinc-400">
              {result.tokens.length} segments
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#e4e0d5] text-xs font-medium text-stone-500 dark:border-[#272b34] dark:text-zinc-400">
                  <th className="py-2.5 pr-4 font-medium">Japanese</th>
                  <th className="py-2.5 pr-4 font-medium">Reading</th>
                  <th className="py-2.5 pr-4 font-medium">Romaji</th>
                  <th className="py-2.5 pr-4 font-medium">Part of Speech</th>
                  <th className="py-2.5 font-medium">Meaning</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece8df] dark:divide-[#232730]">
                {result.tokens.map((token, idx) => {
                  const kanjiChars = Array.from(new Set(extractKanjiChars(token.surface)));
                  return (
                    <tr
                      key={`${token.surface}-${idx}`}
                      className="transition-colors hover:bg-[#f6f4ef]/70 dark:hover:bg-[#1f232b]/70"
                    >
                      <td lang="ja" className="py-3 pr-4 text-base font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{token.surface}</span>
                          {kanjiChars.map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => onInspectKanji(k)}
                              title={`Understand Kanji ${k}`}
                              className="inline-flex h-6 min-w-[24px] items-center justify-center rounded border border-[#e4e0d5] px-1 text-xs font-medium text-indigo-800 hover:border-indigo-400 dark:border-[#272b34] dark:text-indigo-300"
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td lang="ja" className="py-3 pr-4 text-stone-700 dark:text-zinc-300">
                        {token.reading}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-stone-600 dark:text-zinc-400">
                        {token.romaji}
                      </td>
                      <td className="py-3 pr-4 text-xs text-stone-500 dark:text-zinc-400">
                        {token.partOfSpeech}
                      </td>
                      <td className="py-3 text-stone-800 dark:text-zinc-200">{token.meaning}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Curated Sample Phrases */}
      <section aria-labelledby="samples-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="samples-heading"
              className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]"
            >
              Sample Japanese Phrases
            </h2>
            <p className="mt-0.5 text-sm text-stone-600 dark:text-zinc-400">
              Select any example to load and translate it immediately.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {SAMPLE_PHRASES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onSelectSample(sample)}
              className={`group flex flex-col justify-between rounded-xl border border-[#e4e0d5] p-5 text-left transition-colors duration-150 hover:border-indigo-300 hover:bg-indigo-50/25 focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:hover:border-indigo-500/50 dark:hover:bg-[#1f232c] ${surfaceClass}`}
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                  <span>{sample.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{sample.tone}</span>
                </div>
                <p lang="ja" className="text-base font-medium leading-snug text-[#1d1c19] dark:text-[#ebe9e2]">
                  {sample.japanese}
                </p>
                <p className="font-mono text-xs text-stone-500 dark:text-zinc-400">
                  {sample.romaji}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#ece8df] pt-3 text-xs dark:border-[#232730]">
                <span className="truncate pr-3 text-stone-600 dark:text-zinc-300">
                  {sample.previewEnglish}
                </span>
                <span className="shrink-0 whitespace-nowrap font-medium text-indigo-800 group-hover:underline dark:text-indigo-400">
                  Translate
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

