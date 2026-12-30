import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import { LogoMark } from './Logo';

const QUOTES = [
  'Слово — это эхо смысла, рифма — его второе дыхание.',
  'Поэт — это тот, кто слышит, как слова перекликаются.',
  'Звук важнее буквы: иногда одна ударная гласная уже рифма.',
  'Рифма — не украшение, а способ услышать мысль.',
];

export function LoadingScreen() {
  const engine = useAppStore((s) => s.engine);
  const [quote, setQuote] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setQuote((q) => (q + 1) % QUOTES.length), 3600);
    return () => window.clearInterval(timer);
  }, []);

  const downloading = engine.stage === 'download' && engine.total > 0;
  const percent = engine.stage === 'parse' || engine.stage === 'ready' ? 100 : downloading ? Math.min(100, Math.round((engine.loaded / engine.total) * 100)) : 0;

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-ink-950 px-6"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5, ease: 'easeInOut' } }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-1/2 h-[46rem] w-[46rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,184,107,0.16),transparent_62%)] blur-2xl" />
        <div className="absolute left-[22%] top-[28%] h-[22rem] w-[22rem] rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.18),transparent_65%)] blur-2xl animate-float-slow" />
        <div className="absolute right-[18%] bottom-[20%] h-[24rem] w-[24rem] rounded-full bg-[radial-gradient(circle,rgba(251,113,133,0.14),transparent_65%)] blur-2xl animate-float-slower" />
        <div className="absolute inset-0 bg-noise opacity-[0.05]" />
      </div>

      <div className="relative flex w-full max-w-lg flex-col items-center text-center">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <LogoMark className="h-16 w-16 rounded-3xl" />
        </motion.div>
        <h1 className="mt-6 font-display text-2xl font-bold tracking-[0.4em] text-cream">РИФМА</h1>
        <p className="mt-2 text-xs uppercase tracking-[0.3em] text-white/35">фонетический поиск рифм</p>

        <div className="mt-10 w-full max-w-sm">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-sun via-coral to-lilac"
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, percent)}%` }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-white/45">
            <span>
              {engine.stage === 'parse' || engine.stage === 'ready'
                ? 'Собираем звуки и хвосты рифм…'
                : 'Загружаем словарь ударений…'}
            </span>
            <span className="font-mono text-white/60">{percent}%</span>
          </div>
        </div>

        <div className="mt-10 h-12">
          <motion.p
            key={quote}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="font-serif text-base italic leading-relaxed text-white/50 sm:text-lg"
          >
            «{QUOTES[quote]}»
          </motion.p>
        </div>

        <p className="mt-6 text-[11px] leading-relaxed text-white/25">
          2,1 млн словоформ · 207 тысяч звуковых хвостов · всё считается прямо в вашем браузере
        </p>
      </div>
    </motion.div>
  );
}
