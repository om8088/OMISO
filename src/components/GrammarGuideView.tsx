import { GRAMMAR_GUIDES } from '../data/samples';

interface GrammarGuideViewProps {
  surfaceClass: string;
  onTryExample: (japaneseText: string) => void;
}

export function GrammarGuideView({ surfaceClass, onTryExample }: GrammarGuideViewProps) {
  return (
    <section aria-labelledby="guide-heading" className="space-y-6">
      <div className="space-y-1">
        <h1
          id="guide-heading"
          className="font-display text-2xl font-semibold tracking-tight text-[#1d1c19] sm:text-3xl dark:text-[#ebe9e2]"
        >
          Japanese Nuance &amp; Grammar Guide
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 dark:text-zinc-400">
          Common Japanese sentence structures and politeness patterns that shape natural English translation.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {GRAMMAR_GUIDES.map((item) => (
          <article
            key={item.title}
            className={`flex flex-col justify-between rounded-xl border border-[#e4e0d5] p-6 dark:border-[#272b34] ${surfaceClass}`}
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-zinc-400">
                <span>{item.register}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-stone-600 dark:text-zinc-300">{item.pattern}</span>
              </div>
              <h2 className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]">
                {item.title}
              </h2>
              <p className="text-sm leading-relaxed text-stone-700 dark:text-zinc-300">
                {item.explanation}
              </p>

              <div className="space-y-1.5 border-t border-[#ece8df] pt-3 dark:border-[#232730]">
                <p lang="ja" className="text-base font-medium leading-relaxed text-[#1d1c19] dark:text-[#ebe9e2]">
                  {item.exampleJapanese}
                </p>
                <p lang="ja" className="text-xs text-stone-500 dark:text-zinc-400">
                  {item.exampleReading}
                </p>
                <p className="text-sm leading-relaxed text-stone-700 dark:text-zinc-200">
                  {item.exampleEnglish}
                </p>
              </div>
            </div>

            <div className="mt-5 border-t border-[#ece8df] pt-4 dark:border-[#232730]">
              <button
                type="button"
                onClick={() => onTryExample(item.exampleJapanese)}
                className="min-h-[38px] text-xs font-medium text-indigo-800 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-700 dark:text-indigo-400"
              >
                Translate this example
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

