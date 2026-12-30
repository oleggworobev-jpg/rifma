import { ArrowUpRight, Bookmark, Copy, Leaf, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import type { RhymeCandidate } from '../lib/rhyme';
import { CATEGORY_META, formatNumber, freshnessInfo } from '../lib/ui';

function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, score));
  return (
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center" title={`Фонетическое совпадение: ${Math.round(clamped * 100)}%`}>
      <svg viewBox="0 0 44 44" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.5" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
        />
      </svg>
      <span className="relative text-[10px] font-semibold tabular-nums text-white/80">{Math.round(clamped * 100)}</span>
    </div>
  );
}

interface Props {
  candidate: RhymeCandidate;
  index: number;
  isFavorite: boolean;
  onSelect: (c: RhymeCandidate) => void;
  onCopy: (c: RhymeCandidate) => void;
  onFavorite: (c: RhymeCandidate) => void;
}

export function RhymeCard({ candidate: c, index, isFavorite, onSelect, onCopy, onFavorite }: Props) {
  const meta = CATEGORY_META[c.category];
  const fresh = freshnessInfo(c.freshness, c.banal);
  const isRich = c.category === 'rich';
  const sizeClass = c.word.length > 14 ? 'text-[1.35rem] sm:text-2xl' : c.word.length > 10 ? 'text-[1.55rem] sm:text-[1.7rem]' : 'text-[1.8rem] sm:text-[1.95rem]';

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: Math.min(index * 0.022, 0.22), ease: [0.22, 1, 0.36, 1] }}
      className={[
        'group relative flex flex-col overflow-hidden rounded-2xl border p-4 backdrop-blur-md transition-[border-color,background-color,box-shadow] duration-300 sm:p-5',
        isRich
          ? 'border-amber-300/25 bg-gradient-to-br from-amber-300/[0.09] via-white/[0.03] to-transparent hover:border-amber-300/45 hover:shadow-[0_18px_50px_-18px_rgba(255,184,107,0.35)]'
          : 'border-white/[0.07] bg-white/[0.03] hover:border-white/[0.15] hover:bg-white/[0.05]',
      ].join(' ')}
    >
      {isRich && <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/70 to-transparent" />}

      <div className="flex items-start justify-between gap-3">
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none ${meta.badge}`}>
          {isRich ? <Sparkles size={11} strokeWidth={2.4} /> : <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />}
          {meta.short}
        </span>
        <div className="flex items-center gap-2.5">
          <span className={`inline-flex items-center gap-1 text-[11px] ${fresh.className}`} title={`Свежесть: ${Math.round(c.freshness * 100)}% — редкость окончания и слова, богатство рифмы`}>
            <Leaf size={12} strokeWidth={2} />
            <span className="hidden sm:inline">{fresh.label}</span>
          </span>
          <ScoreRing score={c.score} color={meta.ring} />
        </div>
      </div>

      <button
        onClick={() => onSelect(c)}
        className="mt-3.5 block text-left focus-visible:rounded-md"
        title="Подобрать рифмы к этому слову"
      >
        <span
          className={`block break-words font-serif font-semibold leading-[1.12] tracking-[-0.01em] transition-colors duration-200 ${
            c.banal ? 'text-cream/75 group-hover:text-cream' : 'text-cream group-hover:text-amber-50'
          } ${sizeClass}`}
        >
          {c.display}
        </span>
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/35">
        <span className="font-mono text-white/45">[{c.tailPhonetic}]</span>
        {c.posLabel && <span className="rounded-md bg-white/[0.055] px-1.5 py-0.5 text-white/45">{c.posLabel}</span>}
        {c.tailCount > 1 && (
          <span title="Столько словоформ в словаре имеют такой же звуковой хвост">· хвост ×{formatNumber(c.tailCount)}</span>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <span className="truncate text-[11px] text-white/25">
          {c.category === 'rich'
            ? 'звук в звук + опорный согласный'
            : c.sameTail
              ? 'звук в звук'
              : c.category === 'approx'
                ? 'частичное совпадение'
                : c.score <= 0.36
                  ? 'только ударная гласная'
                  : 'созвучие на ударной гласной'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onCopy(c)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.07] text-white/45 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-cream"
            title="Скопировать слово"
            aria-label={`Скопировать «${c.word}»`}
          >
            <Copy size={14} />
          </button>
          <button
            onClick={() => onFavorite(c)}
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
              isFavorite
                ? 'border-amber-300/40 bg-amber-300/[0.12] text-amber-200'
                : 'border-white/[0.07] text-white/45 hover:border-amber-300/30 hover:bg-amber-300/[0.07] hover:text-amber-200'
            }`}
            title={isFavorite ? 'Убрать из избранного' : 'В избранное'}
            aria-label={isFavorite ? 'Убрать из избранного' : 'В избранное'}
            aria-pressed={isFavorite}
          >
            <Bookmark size={14} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={() => onSelect(c)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.07] text-white/45 transition hover:border-amber-300/35 hover:bg-amber-300/[0.08] hover:text-amber-200"
            title="Подобрать рифмы к этому слову"
            aria-label={`Подобрать рифмы к слову «${c.word}»`}
          >
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
    </motion.article>
  );
}
