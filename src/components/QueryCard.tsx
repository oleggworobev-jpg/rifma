import { BookOpen, Info, MousePointerClick } from 'lucide-react';
import type { QueryInfo, StressVariant } from '../lib/engine';
import { renderPhonemes } from '../lib/phonetics';
import { plural } from '../lib/ui';

interface Props {
  query: QueryInfo;
  onVariant: (v: StressVariant) => void;
}

export function QueryCard({ query, onVariant }: Props) {
  const onset = query.onset >= 0 ? renderPhonemes([query.onset]) : '';
  const hasVariants = query.variants.length > 1;

  let note: string;
  let NoteIcon = BookOpen;
  let noteClass = 'text-white/35';
  if (query.source === 'guess') {
    note = 'Слова нет в индексе — ударение подобрано по аналогии. Если оно неверное, выберите другой слог.';
    NoteIcon = Info;
    noteClass = 'text-amber-200/65';
  } else if (query.source === 'manual') {
    note = 'Ударение выбрано вручную.';
    NoteIcon = MousePointerClick;
  } else if (hasVariants) {
    note = 'В словаре есть несколько вариантов ударения — выберите нужный.';
    NoteIcon = MousePointerClick;
  } else if (query.source === 'yo') {
    note = 'Ударение падает на букву ё.';
  } else {
    note = 'Ударение взято из словаря.';
  }

  return (
    <section className="glass relative overflow-hidden rounded-3xl p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,184,107,0.2),transparent_65%)] blur-2xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.14),transparent_65%)] blur-2xl" />

      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 text-[11px] uppercase tracking-[0.24em] text-white/35">
            <span>Рифмы к слову</span>
            <span className="h-px w-8 bg-gradient-to-r from-amber-300/50 to-transparent" />
          </div>
          <h1 data-testid="query-word" className="mt-2 break-words font-serif text-[2.5rem] font-semibold leading-[1.04] tracking-[-0.015em] text-cream sm:text-[3.6rem]">
            {query.display}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[13px] text-white/45">
            <span>
              звуковой хвост
              <span className="ml-1.5 font-mono text-[13px] text-amber-100/90">[{query.tailPhonetic}]</span>
            </span>
            <span className="text-white/15">·</span>
            <span>
              {query.syllables} {plural(query.syllables, ['слог', 'слога', 'слогов'])}
            </span>
            {onset && (
              <>
                <span className="text-white/15">·</span>
                <span>
                  опорный звук
                  <span className="ml-1.5 font-mono text-[13px] text-white/75">[{onset}]</span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 lg:max-w-md lg:items-end">
          <div className="text-[11px] uppercase tracking-[0.24em] text-white/35">Ударение</div>
          <div className="flex flex-wrap gap-2 lg:justify-end">
            {query.variants.map((v) => {
              const active = v.ordinal === query.stressOrdinal && v.word === query.word;
              return (
                <button
                  key={`${v.ordinal}|${v.word}`}
                  onClick={() => onVariant(v)}
                  aria-pressed={active}
                  className={`rounded-xl border px-4 py-1.5 font-serif text-lg leading-snug transition-all duration-200 ${
                    active
                      ? 'border-amber-300/50 bg-gradient-to-r from-amber-300/[0.22] to-coral/[0.14] text-amber-50 shadow-[0_8px_28px_-10px_rgba(255,184,107,0.55)]'
                      : 'border-white/[0.08] bg-white/[0.03] text-white/55 hover:border-amber-300/30 hover:bg-amber-300/[0.06] hover:text-amber-100'
                  }`}
                  title={active ? 'Текущее ударение' : 'Переставить ударение'}
                >
                  {v.display}
                </button>
              );
            })}
          </div>
          <p className={`flex max-w-sm items-start gap-1.5 text-xs leading-relaxed lg:justify-end lg:text-right ${noteClass}`}>
            <NoteIcon size={13} className="mt-0.5 shrink-0" />
            <span>{note}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
