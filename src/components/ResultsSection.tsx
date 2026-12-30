import { ChevronDown } from 'lucide-react';
import type { RhymeCandidate } from '../lib/rhyme';
import type { Favorite } from '../store/useAppStore';
import { formatNumber } from '../lib/ui';
import { RhymeCard } from './RhymeCard';

interface Props {
  title: string;
  subtitle: string;
  dotClass: string;
  count: number;
  items: RhymeCandidate[];
  visible: number;
  step: number;
  onShowMore: () => void;
  favorites: Favorite[];
  onSelect: (c: RhymeCandidate) => void;
  onCopy: (c: RhymeCandidate) => void;
  onFavorite: (c: RhymeCandidate) => void;
}

export function ResultsSection({ title, subtitle, dotClass, count, items, visible, step, onShowMore, favorites, onSelect, onCopy, onFavorite }: Props) {
  if (items.length === 0) return null;
  const shown = items.slice(0, visible);
  const remaining = items.length - shown.length;

  return (
    <section className="animate-fade-up" data-section={title}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-full ${dotClass} shadow-[0_0_14px_currentColor]`} />
            <h2 className="font-display text-[15px] font-semibold tracking-wide text-cream sm:text-base">{title}</h2>
            <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-[11px] tabular-nums text-white/50">
              {formatNumber(count)}
            </span>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-white/40">{subtitle}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((c, i) => (
          <RhymeCard
            key={`${c.word}|${c.stressOrdinal}|${c.tail}`}
            candidate={c}
            index={i}
            isFavorite={favorites.some((f) => f.word === c.word && f.ordinal === c.stressOrdinal)}
            onSelect={onSelect}
            onCopy={onCopy}
            onFavorite={onFavorite}
          />
        ))}
      </div>

      {remaining > 0 && (
        <div className="mt-5 flex justify-center">
          <button
            onClick={onShowMore}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.035] px-5 py-2.5 text-sm text-white/65 transition hover:border-amber-300/30 hover:bg-amber-300/[0.07] hover:text-amber-100"
          >
            Показать ещё {Math.min(remaining, step)}
            <ChevronDown size={15} />
          </button>
        </div>
      )}
    </section>
  );
}
