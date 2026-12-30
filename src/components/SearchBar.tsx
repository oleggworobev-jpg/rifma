import { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { EXAMPLES } from '../lib/ui';

export function SearchBar({ showExamples = true }: { showExamples?: boolean }) {
  const query = useAppStore((s) => s.query);
  const setQuery = useAppStore((s) => s.setQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="w-full">
      <div className="group relative">
        <div className="pointer-events-none absolute -inset-1 rounded-[1.8rem] bg-gradient-to-r from-sun/35 via-coral/25 to-lilac/35 opacity-50 blur-2xl transition duration-500 group-focus-within:opacity-90" />
        <div className="relative flex items-center gap-3 rounded-[1.5rem] border border-white/10 bg-ink-900/80 px-5 py-3.5 shadow-[0_24px_70px_rgba(0,0,0,0.4)] backdrop-blur-xl transition duration-300 group-focus-within:border-amber-300/35 sm:px-6 sm:py-4">
          <Search className="h-5 w-5 shrink-0 text-amber-200/80 sm:h-6 sm:w-6" strokeWidth={2} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Введите слово…"
            className="search-input w-full min-w-0 bg-transparent py-1 font-serif text-2xl font-medium text-cream outline-none sm:text-[1.75rem] sm:leading-tight"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-label="Слово для поиска рифм"
          />
          {query ? (
            <button
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.08] text-white/45 transition hover:border-white/20 hover:text-cream"
              aria-label="Очистить поле"
            >
              <X size={16} />
            </button>
          ) : (
            <kbd className="hidden shrink-0 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] text-white/35 sm:block">
              /
            </kbd>
          )}
        </div>
      </div>

      {showExamples && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs uppercase tracking-[0.18em] text-white/30">Попробуйте</span>
          {EXAMPLES.map((word) => (
            <button
              key={word}
              onClick={() => setQuery(word)}
              className={`rounded-full border px-3.5 py-1.5 font-serif text-sm transition-all duration-200 ${
                query.trim().toLowerCase() === word
                  ? 'border-amber-300/40 bg-amber-300/[0.12] text-amber-100'
                  : 'border-white/[0.08] bg-white/[0.03] text-white/55 hover:border-amber-300/25 hover:bg-amber-300/[0.06] hover:text-amber-100'
              }`}
            >
              {word}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
