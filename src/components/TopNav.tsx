import type { ActiveView } from '../types/translation';

interface TopNavProps {
  activeView: ActiveView;
  notesCount: number;
  flashcardsCount: number;
  libraryCount: number;
  onSelectView: (view: ActiveView) => void;
  onNewTranslation: () => void;
}

export function TopNav({
  activeView,
  notesCount,
  flashcardsCount,
  libraryCount,
  onSelectView,
  onNewTranslation,
}: TopNavProps) {
  const studyTotal = notesCount + flashcardsCount;
  const navItems: ReadonlyArray<{ id: ActiveView; label: string }> = [
    { id: 'live', label: 'Live Screen' },
    { id: 'translator', label: 'Translator' },
    {
      id: 'study',
      label: studyTotal > 0 ? `Study & Kanji (${studyTotal})` : 'Study & Kanji',
    },
    {
      id: 'library',
      label: libraryCount > 0 ? `Library (${libraryCount})` : 'Library',
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#e4e0d5]/85 bg-[#fcfbf8]/75 backdrop-blur-md dark:border-white/12 dark:bg-black/60">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('live');
          }}
          className="flex shrink-0 items-baseline gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-700"
        >
          <span className="font-display text-lg font-bold tracking-tight text-[#1d1c19] dark:text-white">
            Omiso
          </span>
          <span className="font-mono text-[11px] font-medium text-stone-500 dark:text-zinc-400">
            JP → EN
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`shrink-0 whitespace-nowrap border-b-2 py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-700 ${
                  isActive
                    ? 'border-indigo-800 text-[#1d1c19] dark:border-indigo-400 dark:text-white'
                    : 'border-transparent text-stone-600 hover:border-stone-300 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onNewTranslation}
            className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg bg-indigo-900 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            New Translation
          </button>
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-4 overflow-x-auto border-t border-[#ece8df]/80 px-4 py-1.5 md:hidden dark:border-white/10"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[36px] shrink-0 whitespace-nowrap border-b-2 px-1 text-sm font-medium transition-colors duration-150 ${
                isActive
                  ? 'border-indigo-800 text-[#1d1c19] dark:border-indigo-400 dark:text-white'
                  : 'border-transparent text-stone-600 dark:text-zinc-300'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
