import { History, Layers, Leaf, Sparkles, Waves, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatNumber, plural } from '../lib/ui';

export function Hero() {
  const stats = useAppStore((s) => s.engine.stats);
  return (
    <div className="mx-auto max-w-3xl pt-4 text-center sm:pt-8">
      <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/20 bg-amber-300/[0.06] px-3.5 py-1.5 text-[11px] uppercase tracking-[0.22em] text-amber-100/80">
        <Sparkles size={12} />
        фонетический поиск рифм
      </div>
      <h1 className="mt-5 font-display text-[1.85rem] font-bold leading-[1.16] tracking-[-0.02em] text-cream sm:text-[2.7rem] lg:text-[3.15rem]">
        Рифма, которая{' '}
        <span className="inline-block font-serif text-[1.16em] font-semibold italic leading-[0.95] text-gradient">
          звучит неожиданно
        </span>
      </h1>
      <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-white/50 sm:text-base">
        Разберём слово на звуки и найдём рифмы — от богатых и точных до далёких ассонансов, вплоть до одной ударной
        гласной.{' '}
        {stats && (
          <span className="text-white/35">
            {formatNumber(stats.words)} {plural(stats.words, ['словоформа', 'словоформы', 'словоформ'])} и {formatNumber(stats.tails)}{' '}
            {plural(stats.tails, ['звуковой хвост', 'звуковых хвоста', 'звуковых хвостов'])} в словаре.
          </span>
        )}
      </p>
    </div>
  );
}

const FEATURES = [
  {
    icon: Waves,
    title: 'Фонетика, а не суффиксы',
    text: 'Редукция гласных, оглушение, мягкость согласных и опорный звук. «Любовь» рифмуется с «кровью», а «счастье» — с «ненастьем».',
    accent: 'from-amber-300/15 text-amber-200',
  },
  {
    icon: Layers,
    title: 'От точных до ассонансов',
    text: 'Единая шкала близости: богатые, точные, приблизительные рифмы и ассонансы — от максимума совпадения до одной ударной гласной.',
    accent: 'from-violet-300/15 text-violet-200',
  },
  {
    icon: Leaf,
    title: 'Небанальность',
    text: 'Фильтр продуктивных окончаний и частотный анализ помогают находить свежие рифмы, а не только «читать — мечтать».',
    accent: 'from-teal-300/15 text-teal-200',
  },
];

const PAIRS = [
  {
    word: 'вдохновение',
    rhymes: ['мгновение', 'откровение', 'дуновение'],
    note: 'богатая, точные',
    dot: 'bg-amber-300',
  },
  {
    word: 'осень',
    rhymes: ['просинь', 'впросинь', 'спросим'],
    note: 'точные, приблизительная',
    dot: 'bg-violet-300',
  },
  {
    word: 'звёзды',
    rhymes: ['кинозвёзды', 'грозды', 'гнёзда'],
    note: 'богатая, точная, приблизительная',
    dot: 'bg-teal-300',
  },
];

export function WelcomeBelow() {
  const history = useAppStore((s) => s.history);
  const setQuery = useAppStore((s) => s.setQuery);
  const setManual = useAppStore((s) => s.setManual);
  const clearHistory = useAppStore((s) => s.clearHistory);

  return (
    <div className="animate-fade-up">
      {history.length > 0 && (
        <div className="mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-white/30">
            <History size={13} />
            Вы искали
          </span>
          {history.slice(0, 6).map((h) => (
            <button
              key={`${h.word}|${h.ordinal}`}
              onClick={() => {
                setQuery(h.word);
                setManual({ ordinal: h.ordinal, word: h.word });
              }}
              className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 font-serif text-sm text-white/60 transition hover:border-amber-300/25 hover:text-amber-100"
            >
              {h.display}
            </button>
          ))}
          <button
            onClick={clearHistory}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-white/25 transition hover:bg-white/[0.05] hover:text-white/60"
            title="Очистить историю"
            aria-label="Очистить историю поиска"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div className="mx-auto mt-12 grid max-w-5xl gap-3 sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text, accent }) => (
          <div key={title} className="glass rounded-2xl p-5 transition-colors duration-300 hover:border-white/[0.13]">
            <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br to-transparent ${accent}`}>
              <Icon size={19} />
            </span>
            <h3 className="mt-4 font-display text-[13px] font-semibold leading-snug tracking-wide text-cream">{title}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-white/45">{text}</p>
          </div>
        ))}
      </div>

      <div className="mx-auto mt-12 max-w-5xl">
        <h2 className="text-center text-[11px] uppercase tracking-[0.26em] text-white/30">Красивые пары из словаря</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {PAIRS.map((pair) => (
            <button
              key={pair.word}
              onClick={() => setQuery(pair.word)}
              className="glass group rounded-2xl p-4 text-left transition duration-300 hover:-translate-y-0.5 hover:border-amber-300/25 hover:bg-white/[0.05]"
            >
              <div className="font-serif text-[1.7rem] font-semibold leading-tight text-cream transition group-hover:text-amber-50">
                {pair.word}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-serif text-[15px] text-white/55">
                {pair.rhymes.map((r, i) => (
                  <span key={r} className="inline-flex items-center gap-2">
                    {i > 0 && <span className="text-white/15">·</span>}
                    {r}
                  </span>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2 text-[11px] text-white/35">
                <span className={`h-1.5 w-1.5 rounded-full ${pair.dot}`} />
                {pair.note}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
