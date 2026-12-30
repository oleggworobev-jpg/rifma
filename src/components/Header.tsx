import { Bookmark, PenLine, Search } from 'lucide-react';
import { useAppStore, type Tab } from '../store/useAppStore';
import { formatNumber, plural } from '../lib/ui';
import { LogoMark } from './Logo';

const TABS: { id: Tab; label: string; icon: typeof Search }[] = [
  { id: 'search', label: 'Поиск', icon: Search },
  { id: 'workshop', label: 'Мастерская', icon: PenLine },
];

export function Header() {
  const tab = useAppStore((s) => s.tab);
  const setTab = useAppStore((s) => s.setTab);
  const favCount = useAppStore((s) => s.favorites.length);
  const setFavoritesOpen = useAppStore((s) => s.setFavoritesOpen);
  const stats = useAppStore((s) => s.engine.stats);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <button onClick={() => setTab('search')} className="group flex items-center gap-3 text-left" aria-label="Рифма — на главную">
          <LogoMark className="h-9 w-9 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105" />
          <span className="flex flex-col leading-none">
            <span className="font-display text-[13px] font-bold tracking-[0.32em] text-cream">РИФМА</span>
            <span className="mt-1 hidden text-[10px] tracking-wide text-white/35 md:block">слова, которые звучат вдвоём</span>
          </span>
        </button>

        <nav className="flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1" aria-label="Разделы">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-200 sm:px-4 ${
                  active
                    ? 'bg-gradient-to-r from-sun to-coral text-ink-950 shadow-[0_4px_20px_rgba(255,184,107,0.3)]'
                    : 'text-white/55 hover:text-cream'
                }`}
              >
                <Icon size={15} strokeWidth={2.2} />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {stats && (
            <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[11px] text-white/40 xl:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
              {formatNumber(stats.words)} {plural(stats.words, ['словоформа', 'словоформы', 'словоформ'])}
            </span>
          )}
          <button
            onClick={() => setFavoritesOpen(true)}
            className="relative inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-sm text-white/70 transition hover:border-amber-300/30 hover:bg-amber-300/[0.07] hover:text-amber-100"
          >
            <Bookmark size={16} />
            <span className="hidden sm:inline">Избранное</span>
            {favCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-sun to-coral px-1.5 text-[11px] font-bold text-ink-950">
                {favCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
