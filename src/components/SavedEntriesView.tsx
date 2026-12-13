import { useState } from 'react';
import { ArrowUpRight, Bookmark, Check, Copy, Download, FileText, Search, Trash2 } from 'lucide-react';
import type { TranslationResult, TranslationTone } from '../types/translation';
import { formatEntriesCsv, formatRelativeTimestamp, TONE_OPTIONS } from '../utils/translator';
import { filterTranslationEntries, isPhraseSaved } from '../utils/storage';

interface SavedEntriesViewProps {
  mode: 'phrasebook' | 'history';
  entries: TranslationResult[];
  savedEntries: TranslationResult[];
  surfaceClass: string;
  onLoadInTranslator: (entry: TranslationResult) => void;
  onToggleSave: (entry: TranslationResult) => void;
  onMakeNote: (entry: TranslationResult) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll?: () => void;
  onGoToTranslator: () => void;
}

export function SavedEntriesView({
  mode,
  entries,
  savedEntries,
  surfaceClass,
  onLoadInTranslator,
  onToggleSave,
  onMakeNote,
  onDeleteEntry,
  onClearAll,
  onGoToTranslator,
}: SavedEntriesViewProps) {
  const [query, setQuery] = useState('');
  const [toneFilter, setToneFilter] = useState<TranslationTone | 'all'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = filterTranslationEntries(entries, query, toneFilter);
  const isPhrasebook = mode === 'phrasebook';

  const handleCopy = async (entry: TranslationResult) => {
    try {
      await navigator.clipboard.writeText(entry.english);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const csv = formatEntriesCsv(entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'omiso-phrasebook.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="collection-heading" className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1
            id="collection-heading"
            className="font-display text-2xl font-semibold tracking-tight text-[#1d1c19] sm:text-3xl dark:text-[#ebe9e2]"
          >
            {isPhrasebook ? 'Saved Phrasebook' : 'Translation History'}
          </h1>
          <p className="text-sm text-stone-600 dark:text-zinc-400">
            {isPhrasebook
              ? 'Your bookmarked Japanese phrases with English translations and readings.'
              : 'Recent Japanese-to-English translations stored locally in this browser.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isPhrasebook && entries.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-[#f2efe8] focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#181b21] dark:text-zinc-200 dark:hover:bg-[#21252d]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </button>
          )}
          {!isPhrasebook && entries.length > 0 && onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-[#f2efe8] focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#181b21] dark:text-zinc-200 dark:hover:bg-[#21252d]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Clear History
            </button>
          )}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className={`rounded-xl border border-[#e4e0d5] px-6 py-14 text-center dark:border-[#272b34] ${surfaceClass}`}>
          <h2 className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
            {isPhrasebook ? 'No saved phrases yet' : 'No translation history yet'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone-600 dark:text-zinc-400">
            {isPhrasebook
              ? 'Translate a Japanese phrase and select "Save to Phrasebook" to keep it here for quick reference or CSV export.'
              : 'Your completed Japanese-to-English translations will automatically appear here.'}
          </p>
          <button
            type="button"
            onClick={onGoToTranslator}
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-indigo-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Go to Translator
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={`Search ${isPhrasebook ? 'phrasebook' : 'history'}`}
                placeholder="Search Japanese, English, or Romaji..."
                className="min-h-[42px] w-full rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] py-2 pr-4 pl-10 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:bg-[#181b21] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by tone"
              className="inline-flex items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4] p-1 dark:border-[#272b34] dark:bg-[#15181e]"
            >
              <button
                type="button"
                aria-pressed={toneFilter === 'all'}
                onClick={() => setToneFilter('all')}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  toneFilter === 'all'
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                    : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
                }`}
              >
                All
              </button>
              {TONE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={toneFilter === option.value}
                  onClick={() => setToneFilter(option.value)}
                  className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    toneFilter === option.value
                      ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                      : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className={`rounded-xl border border-[#e4e0d5] px-6 py-10 text-center dark:border-[#272b34] ${surfaceClass}`}>
              <p className="text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                No matching entries found
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                Try clearing your search query or switching the tone filter.
              </p>
            </div>
          ) : (
            <ul className={`divide-y divide-[#e4e0d5] rounded-xl border border-[#e4e0d5] dark:divide-[#272b34] dark:border-[#272b34] ${surfaceClass}`}>
              {filtered.map((entry) => {
                const saved = isPhraseSaved(savedEntries, entry);
                return (
                  <li
                    key={entry.id}
                    className="p-5 transition-colors hover:bg-[#f6f4ef]/70 dark:hover:bg-[#1f232b]/70"
                  >
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                          <span className="capitalize">{entry.tone} tone</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.detectedRegister}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatRelativeTimestamp(entry.createdAt)}
                          </span>
                        </div>
                        <p lang="ja" className="text-base font-medium leading-relaxed text-[#1d1c19] dark:text-[#ebe9e2]">
                          {entry.sourceText}
                        </p>
                        <p className="max-w-[68ch] text-base leading-relaxed text-stone-700 dark:text-zinc-300">
                          {entry.english}
                        </p>
                        {entry.romaji && (
                          <p className="font-mono text-xs text-stone-500 dark:text-zinc-400">
                            {entry.romaji}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onLoadInTranslator(entry)}
                          aria-label={`Open "${entry.sourceText}" in Translator`}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          Open
                        </button>

                        <button
                          type="button"
                          onClick={() => onMakeNote(entry)}
                          aria-label={`Create study note from "${entry.sourceText}"`}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          Note
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopy(entry)}
                          aria-label={`Copy English translation for "${entry.sourceText}"`}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                        >
                          {copiedId === entry.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>

                        {!isPhrasebook && (
                          <button
                            type="button"
                            onClick={() => onToggleSave(entry)}
                            aria-label={
                              saved
                                ? `Remove "${entry.sourceText}" from Phrasebook`
                                : `Save "${entry.sourceText}" to Phrasebook`
                            }
                            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                              saved
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-200'
                                : 'border-[#e4e0d5] bg-[#fcfbf8] text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]'
                            }`}
                          >
                            <Bookmark
                              className={`h-3.5 w-3.5 ${saved ? 'fill-indigo-900 dark:fill-indigo-300' : ''}`}
                              aria-hidden="true"
                            />
                            {saved ? 'Saved' : 'Save'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label={`Delete "${entry.sourceText}"`}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-stone-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-indigo-700 dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-300 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

