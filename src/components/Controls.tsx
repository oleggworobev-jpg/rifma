import { RotateCcw, SlidersHorizontal, Sparkles, Waves } from 'lucide-react';
import { CATEGORY_ALL, CATEGORY_BIT } from '../lib/rhyme';
import { formatCount, strictnessLabel } from '../lib/ui';
import { DEFAULT_OPTIONS, useAppStore } from '../store/useAppStore';

const GROUPS: { id: string; label: string; mask: number; dot: string }[] = [
  { id: 'all', label: 'Все', mask: CATEGORY_ALL, dot: 'bg-gradient-to-br from-sun to-lilac' },
  { id: 'exact', label: 'Точные', mask: CATEGORY_BIT.rich | CATEGORY_BIT.exact, dot: 'bg-amber-300' },
  { id: 'approx', label: 'Приблизительные', mask: CATEGORY_BIT.approx, dot: 'bg-rose-300' },
  { id: 'assonance', label: 'Ассонансы', mask: CATEGORY_BIT.assonance, dot: 'bg-teal-300' },
];

export function Controls() {
  const options = useAppStore((s) => s.options);
  const setOptions = useAppStore((s) => s.setOptions);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const counts = useAppStore((s) => s.result?.counts ?? null);
  const mask = options.categories;

  const countFor = (id: string): number | null => {
    if (!counts) return null;
    if (id === 'all') return counts.total;
    if (id === 'exact') return counts.rich + counts.exact;
    if (id === 'approx') return counts.approx;
    return counts.assonance;
  };

  const isActive = (groupMask: number): boolean => {
    if (groupMask === CATEGORY_ALL) return mask === CATEGORY_ALL;
    return mask !== CATEGORY_ALL && (mask & groupMask) === groupMask;
  };

  const clickGroup = (groupMask: number) => {
    if (groupMask === CATEGORY_ALL) {
      setOptions({ categories: CATEGORY_ALL });
      return;
    }
    if (mask === CATEGORY_ALL) {
      setOptions({ categories: groupMask });
      return;
    }
    const active = (mask & groupMask) === groupMask;
    const next = active ? mask & ~groupMask : mask | groupMask;
    setOptions({ categories: next === 0 || next === CATEGORY_ALL ? CATEGORY_ALL : next });
  };

  const isDefault =
    options.minScore === DEFAULT_OPTIONS.minScore &&
    options.categories === DEFAULT_OPTIONS.categories &&
    options.hideBanal === DEFAULT_OPTIONS.hideBanal &&
    options.sort === DEFAULT_OPTIONS.sort;

  return (
    <div className="glass rounded-3xl p-4 sm:p-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Категории рифм">
          {GROUPS.map((g) => {
            const active = isActive(g.mask);
            const cnt = countFor(g.id);
            return (
              <button
                key={g.id}
                onClick={() => clickGroup(g.mask)}
                aria-pressed={active}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-medium transition-all duration-200 ${
                  active
                    ? 'border-white/20 bg-white/[0.10] text-cream shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'border-white/[0.07] bg-white/[0.02] text-white/50 hover:border-white/15 hover:bg-white/[0.05] hover:text-white/80'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${g.dot} ${active ? 'shadow-[0_0_10px_currentColor]' : 'opacity-60'}`} />
                {g.label}
                {cnt !== null && <span className="text-[11px] tabular-nums text-white/35">{formatCount(cnt)}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="inline-flex items-center rounded-full border border-white/[0.07] bg-white/[0.025] p-1" role="group" aria-label="Сортировка">
            <button
              onClick={() => setOptions({ sort: 'sound' })}
              aria-pressed={options.sort === 'sound'}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] transition ${
                options.sort === 'sound' ? 'bg-white/[0.10] text-cream' : 'text-white/45 hover:text-white/80'
              }`}
            >
              <Waves size={14} />
              По звучанию
            </button>
            <button
              onClick={() => setOptions({ sort: 'fresh' })}
              aria-pressed={options.sort === 'fresh'}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] transition ${
                options.sort === 'fresh' ? 'bg-white/[0.10] text-cream' : 'text-white/45 hover:text-white/80'
              }`}
            >
              <Sparkles size={14} />
              Свежие
            </button>
          </div>

          <button
            role="switch"
            aria-checked={options.hideBanal}
            onClick={() => setOptions({ hideBanal: !options.hideBanal })}
            className="inline-flex items-center gap-2.5 text-left"
            title="Скрыть продуктивные суффиксные окончания и заезженные пары"
          >
            <span
              className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${
                options.hideBanal ? 'bg-gradient-to-r from-sun to-coral' : 'bg-white/[0.12]'
              }`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all duration-200 ${
                  options.hideBanal ? 'left-[1.15rem]' : 'left-0.5'
                }`}
              />
            </span>
            <span className={`text-[13px] transition-colors ${options.hideBanal ? 'text-cream' : 'text-white/55'}`}>
              Скрыть банальное
            </span>
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.06] pt-4 md:flex-row md:items-center md:gap-5">
        <div className="flex shrink-0 items-center gap-2 text-[13px] text-white/55">
          <SlidersHorizontal size={15} />
          Строгость
        </div>
        <input
          type="range"
          className="range flex-1"
          min={0.35}
          max={0.99}
          step={0.01}
          value={options.minScore}
          onChange={(e) => setOptions({ minScore: Number(e.target.value) })}
          aria-label="Минимальное фонетическое совпадение"
        />
        <div className="flex shrink-0 items-center justify-between gap-3 md:justify-end">
          <span className="text-[13px] font-medium text-white/80">{strictnessLabel(options.minScore)}</span>
          <span className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-white/45">
            от {Math.round(options.minScore * 100)}%
          </span>
        </div>
        {!isDefault && (
          <button
            onClick={resetFilters}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-white/[0.08] px-3 py-1.5 text-xs text-white/50 transition hover:border-amber-300/30 hover:text-amber-100 md:self-auto"
          >
            <RotateCcw size={12} />
            Сбросить
          </button>
        )}
      </div>
    </div>
  );
}
