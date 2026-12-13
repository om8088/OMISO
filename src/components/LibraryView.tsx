import { useState } from 'react';
import { GrammarGuideView } from './GrammarGuideView';
import { SavedEntriesView } from './SavedEntriesView';
import type { LibraryTab, TranslationResult } from '../types/translation';

interface LibraryViewProps {
  history: TranslationResult[];
  phrasebook: TranslationResult[];
  surfaceClass: string;
  onLoadInTranslator: (entry: TranslationResult) => void;
  onToggleSave: (entry: TranslationResult) => void;
  onMakeNote: (entry: TranslationResult) => void;
  onDeletePhrasebookEntry: (id: string) => void;
  onDeleteHistoryEntry: (id: string) => void;
  onClearHistory: () => void;
  onGoToTranslator: () => void;
  onTryGrammarExample: (japaneseText: string) => void;
}

export function LibraryView({
  history,
  phrasebook,
  surfaceClass,
  onLoadInTranslator,
  onToggleSave,
  onMakeNote,
  onDeletePhrasebookEntry,
  onDeleteHistoryEntry,
  onClearHistory,
  onGoToTranslator,
  onTryGrammarExample,
}: LibraryViewProps) {
  const [activeTab, setActiveTab] = useState<LibraryTab>('phrasebook');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Library sections"
          className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4] p-1 dark:border-[#272b34] dark:bg-[#15181e]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'phrasebook'}
            onClick={() => setActiveTab('phrasebook')}
            className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'phrasebook'
                ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
            }`}
          >
            {phrasebook.length > 0 ? `Phrasebook (${phrasebook.length})` : 'Phrasebook'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'history'
                ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
            }`}
          >
            {history.length > 0 ? `History (${history.length})` : 'History'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'guide'}
            onClick={() => setActiveTab('guide')}
            className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium ${
              activeTab === 'guide'
                ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-[#232730] dark:text-[#ebe9e2]'
                : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]'
            }`}
          >
            Grammar Guide
          </button>
        </div>
      </div>

      {activeTab === 'phrasebook' && (
        <SavedEntriesView
          mode="phrasebook"
          entries={phrasebook}
          savedEntries={phrasebook}
          surfaceClass={surfaceClass}
          onLoadInTranslator={onLoadInTranslator}
          onToggleSave={onToggleSave}
          onMakeNote={onMakeNote}
          onDeleteEntry={onDeletePhrasebookEntry}
          onGoToTranslator={onGoToTranslator}
        />
      )}

      {activeTab === 'history' && (
        <SavedEntriesView
          mode="history"
          entries={history}
          savedEntries={phrasebook}
          surfaceClass={surfaceClass}
          onLoadInTranslator={onLoadInTranslator}
          onToggleSave={onToggleSave}
          onMakeNote={onMakeNote}
          onDeleteEntry={onDeleteHistoryEntry}
          onClearAll={onClearHistory}
          onGoToTranslator={onGoToTranslator}
        />
      )}

      {activeTab === 'guide' && (
        <GrammarGuideView
          surfaceClass={surfaceClass}
          onTryExample={onTryGrammarExample}
        />
      )}
    </div>
  );
}
