import { useEffect, useState } from 'react';
import { Info, RotateCcw, SearchX } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { CATEGORY_ALL, CATEGORY_BIT, type RhymeCandidate } from '../lib/rhyme';
import type { StressVariant } from '../lib/engine';
import { CATEGORY_META, formatNumber } from '../lib/ui';
import { copyText } from '../lib/clipboard';
import { SearchBar } from './SearchBar';
import { Hero, WelcomeBelow } from './Welcome';
import { QueryCard } from './QueryCard';
import { Controls } from './Controls';
import { ResultsSection } from './ResultsSection';

const INITIAL_VISIBLE = { exact: 12, approx: 9, assonance: 12 };

export function SearchView() {
  const query = useAppStore((s) => s.query);
  const setQuery = useAppStore((s) => s.setQuery);
  const setManual = useAppStore((s) => s.setManual);
  const result = useAppStore((s) => s.result);
  const searching = useAppStore((s) => s.searching);
  const searchError = useAppStore((s) => s.searchError);
  const options = useAppStore((s) => s.options);
  const setOptions = useAppStore((s) => s.setOptions);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const showToast = useAppStore((s) => s.showToast);

  const [visible, setVisible] = useState(INITIAL_VISIBLE);
  const resultId = result?.id;
  useEffect(() => {
    setVisible(INITIAL_VISIBLE);
  }, [resultId]);

  const hasQuery = query.trim().length > 0;

  const onVariant = (v: StressVariant) => {
    setManual({ ordinal: v.ordinal, word: v.word });
  };

  const onSelect = (c: RhymeCandidate) => {
    setQuery(c.word);
    setManual({ ordinal: c.stressOrdinal, word: c.word });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onCopy = (c: RhymeCandidate) => {
    void copyText(c.word).then((ok) => showToast(ok ? `«${c.word}» скопировано` : 'Не удалось скопировать'));
  };

  const onFavorite = (c: RhymeCandidate) => {
    toggleFavorite({
      word: c.word,
      display: c.display,
      ordinal: c.stressOrdinal,
      tailPhonetic: c.tailPhonetic,
      category: c.category,
      addedAt: Date.now(),
    });
  };

  const exact = result ? result.results.filter((c) => c.category === 'rich' || c.category === 'exact') : [];
  const approx = result ? result.results.filter((c) => c.category === 'approx') : [];
  const assonance = result ? result.results.filter((c) => c.category === 'assonance') : [];

  const canShowBanal = options.hideBanal;
  const canWiden = options.categories !== CATEGORY_ALL;
  const canLower = options.minScore > 0.35;

  // Группы, которые есть в словаре, но полностью скрыты фильтром «Скрыть банальное»
  const hiddenGroups: { key: string; label: string; count: number }[] = [];
  if (result && options.hideBanal) {
    const m = options.categories;
    if (m & (CATEGORY_BIT.rich | CATEGORY_BIT.exact) && exact.length === 0 && result.counts.rich + result.counts.exact > 0) {
      hiddenGroups.push({ key: 'exact', label: 'Точные и богатые', count: result.counts.rich + result.counts.exact });
    }
    if (m & CATEGORY_BIT.approx && approx.length === 0 && result.counts.approx > 0) {
      hiddenGroups.push({ key: 'approx', label: 'Приблизительные', count: result.counts.approx });
    }
    if (m & CATEGORY_BIT.assonance && assonance.length === 0 && result.counts.assonance > 0) {
      hiddenGroups.push({ key: 'assonance', label: 'Ассонансы', count: result.counts.assonance });
    }
  }

  return (
    <div className="space-y-6">
      {!hasQuery && <Hero />}
      <div className={hasQuery ? 'mx-auto w-full max-w-3xl' : 'mx-auto w-full max-w-3xl'}>
        <SearchBar showExamples />
      </div>

      {!hasQuery && <WelcomeBelow />}

      {hasQuery && (
        <div className={`mx-auto w-full max-w-6xl space-y-5 transition-opacity duration-200 ${searching && result ? 'opacity-60' : ''}`}>
          {searchError && !result && (
            <div className="glass mx-auto flex max-w-2xl items-start gap-3 rounded-3xl p-5 text-sm text-white/60">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-300/10 text-amber-200">
                <Info size={17} />
              </span>
              <div>
                <p className="font-medium text-cream">{searchError}</p>
                <p className="mt-1 text-white/40">Попробуйте одно из слов выше или введите другое слово кириллицей.</p>
              </div>
            </div>
          )}

          {!result && !searchError && <SearchSkeleton />}

          {result && (
            <>
              <QueryCard query={result.query} onVariant={onVariant} />
              <Controls />

              {result.results.length === 0 ? (
                <div className="glass flex flex-col items-center rounded-3xl px-6 py-12 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.03] text-white/35">
                    <SearchX size={24} />
                  </span>
                  <h2 className="mt-5 font-serif text-2xl text-cream">Рифм не нашлось</h2>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-white/45">
                    Слишком строгие фильтры или редкое слово. Попробуйте ослабить условия — или поищите рифмы к другому
                    слову.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {canShowBanal && (
                      <button
                        onClick={() => setOptions({ hideBanal: false })}
                        className="rounded-full border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm text-white/70 transition hover:border-amber-300/30 hover:text-amber-100"
                      >
                        Показать банальные
                      </button>
                    )}
                    {canWiden && (
                      <button
                        onClick={() => setOptions({ categories: CATEGORY_ALL })}
                        className="rounded-full border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm text-white/70 transition hover:border-amber-300/30 hover:text-amber-100"
                      >
                        Все категории
                      </button>
                    )}
                    {canLower && (
                      <button
                        onClick={() => setOptions({ minScore: 0.35 })}
                        className="rounded-full border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm text-white/70 transition hover:border-amber-300/30 hover:text-amber-100"
                      >
                        Снизить строгость
                      </button>
                    )}
                    <button
                      onClick={resetFilters}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm text-white/70 transition hover:border-amber-300/30 hover:text-amber-100"
                    >
                      <RotateCcw size={14} />
                      Сбросить фильтры
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-11">
                  {hiddenGroups.length > 0 && (
                    <div className="space-y-2">
                      {hiddenGroups.map((g) => (
                        <div
                          key={g.key}
                          className="glass-soft flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm text-white/50"
                        >
                          <span>
                            <span className="text-cream/85">{g.label}</span> — {formatNumber(g.count)} совпадений скрыто
                            фильтром «Скрыть банальное».
                          </span>
                          <button
                            onClick={() => setOptions({ hideBanal: false })}
                            className="rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-1.5 text-xs text-white/70 transition hover:border-amber-300/30 hover:text-amber-100"
                          >
                            Показать
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {exact.length > 0 && (
                    <ResultsSection
                      title="Точные и богатые"
                      subtitle="Полное совпадение звуков от ударной гласной до конца слова. Богатые — ещё и с тем же опорным согласным перед ней."
                      dotClass="bg-gradient-to-br from-amber-300 to-violet-300"
                      count={result.counts.rich + result.counts.exact}
                      items={exact}
                      visible={visible.exact}
                      step={12}
                      onShowMore={() => setVisible((v) => ({ ...v, exact: v.exact + 12 }))}
                      favorites={favorites}
                      onSelect={onSelect}
                      onCopy={onCopy}
                      onFavorite={onFavorite}
                    />
                  )}
                  {approx.length > 0 && (
                    <ResultsSection
                      title="Приблизительные"
                      subtitle="Совпадает ударная гласная и большая часть звуков после неё — один-два согласных могут отличаться."
                      dotClass={CATEGORY_META.approx.dot}
                      count={result.counts.approx}
                      items={approx}
                      visible={visible.approx}
                      step={12}
                      onShowMore={() => setVisible((v) => ({ ...v, approx: v.approx + 12 }))}
                      favorites={favorites}
                      onSelect={onSelect}
                      onCopy={onCopy}
                      onFavorite={onFavorite}
                    />
                  )}
                  {assonance.length > 0 && (
                    <ResultsSection
                      title="Ассонансы"
                      subtitle="От близких к самым далёким — вплоть до совпадения одной ударной гласной. Чем ниже процент, тем смелее созвучие."
                      dotClass={CATEGORY_META.assonance.dot}
                      count={result.counts.assonance}
                      items={assonance}
                      visible={visible.assonance}
                      step={24}
                      onShowMore={() => setVisible((v) => ({ ...v, assonance: v.assonance + 24 }))}
                      favorites={favorites}
                      onSelect={onSelect}
                      onCopy={onCopy}
                      onFavorite={onFavorite}
                    />
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-2 text-center text-[11px] text-white/25">
                <span>Поиск занял {result.ms} мс</span>
                <span className="text-white/10">·</span>
                <span>
                  всего совпадений: {formatNumber(result.counts.total)}
                  {options.categories !== CATEGORY_ALL && (
                    <>
                      {' '}
                      · фильтр: {options.categories === CATEGORY_BIT.approx ? 'приблизительные' : options.categories === CATEGORY_BIT.assonance ? 'ассонансы' : 'выбранные категории'}
                    </>
                  )}
                </span>
                <span className="text-white/10">·</span>
                <span>всё считается локально в вашем браузере</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SearchSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5" aria-hidden>
      <div className="skeleton h-44 rounded-3xl sm:h-40" />
      <div className="skeleton h-28 rounded-3xl" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton h-40 rounded-2xl" />
        ))}
      </div>
      <p className="text-center text-xs text-white/30">Подбираем рифмы…</p>
    </div>
  );
}
