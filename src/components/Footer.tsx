import { useAppStore } from '../store/useAppStore';
import { formatNumber, plural } from '../lib/ui';

export function Footer() {
  const stats = useAppStore((s) => s.engine.stats);
  return (
    <footer className="relative z-10 mt-8 border-t border-white/[0.06] bg-ink-950/40">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 text-xs leading-relaxed text-white/35 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="max-w-2xl">
          <p>
            <span className="font-display text-[11px] font-semibold tracking-[0.25em] text-white/55">РИФМА</span>
            <span className="mx-2 text-white/20">·</span>
            фонетический поиск рифм и мастерская стиха. Всё считается в браузере: словарь загружается один раз и остаётся
            в кэше.
          </p>
          <p className="mt-1.5 text-white/25">
            Данные: Supertonic Dictionaries / RUAccent (MIT, на основе словаря Зализняка), список омографов RUAccent,
            частотный словарь Н. Козиева (CC0). Фонетика и оценка близости — собственная реализация.
          </p>
        </div>
        {stats && (
          <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 text-white/40">
            <span>
              <span className="font-semibold text-white/70">{formatNumber(stats.words)}</span>{' '}
              {plural(stats.words, ['словоформа', 'словоформы', 'словоформ'])}
            </span>
            <span>
              <span className="font-semibold text-white/70">{formatNumber(stats.tails)}</span>{' '}
              {plural(stats.tails, ['звуковой хвост', 'звуковых хвоста', 'звуковых хвостов'])}
            </span>
            <span>
              <span className="font-semibold text-white/70">{formatNumber(stats.lookup)}</span>{' '}
              {plural(stats.lookup, ['слово', 'слова', 'слов'])} в индексе ударений
            </span>
          </div>
        )}
      </div>
    </footer>
  );
}
