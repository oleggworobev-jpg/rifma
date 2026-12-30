import { useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { rhymeClient } from './lib/workerClient';
import { useRhymeSearch } from './hooks/useRhymeSearch';
import { BackgroundDecor } from './components/BackgroundDecor';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { SearchView } from './components/SearchView';
import { WorkshopView } from './components/WorkshopView';
import { FavoritesDrawer } from './components/FavoritesDrawer';
import { Toast } from './components/Toast';
import { LoadingScreen } from './components/LoadingScreen';
import { LogoMark } from './components/Logo';

export default function App() {
  const engine = useAppStore((s) => s.engine);
  const setEngine = useAppStore((s) => s.setEngine);
  const tab = useAppStore((s) => s.tab);

  useEffect(() => {
    rhymeClient.onProgress = (p) => setEngine({ stage: p.stage, loaded: p.loaded, total: p.total });
    rhymeClient.onReady = (m) => setEngine({ ready: true, stage: 'ready', loaded: 1, total: 1, stats: m.stats, error: null });
    rhymeClient.onError = (message) => setEngine({ stage: 'error', error: message });
    const dictUrl = new URL('dict.bin', document.baseURI).href;
    rhymeClient.init(dictUrl);
  }, [setEngine]);

  useRhymeSearch();

  if (engine.stage === 'error' && !engine.ready) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6">
        <BackgroundDecor />
        <div className="glass relative z-10 w-full max-w-md rounded-3xl p-8 text-center">
          <LogoMark className="mx-auto h-14 w-14 rounded-2xl" />
          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-rose-300/25 bg-rose-300/[0.08] px-3 py-1.5 text-xs text-rose-200">
            <TriangleAlert size={14} />
            Словарь не загрузился
          </div>
          <h1 className="mt-4 font-serif text-3xl text-cream">Не получилось загрузить словарь</h1>
          <p className="mt-3 text-sm leading-relaxed text-white/45">
            {engine.error ?? 'Проверьте соединение и попробуйте ещё раз.'}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sun to-coral px-5 py-2.5 text-sm font-semibold text-ink-950 transition hover:brightness-110"
          >
            <RotateCcw size={15} />
            Попробовать снова
          </button>
          <p className="mt-4 text-[11px] leading-relaxed text-white/25">
            Файл словаря лежит рядом с приложением: <span className="font-mono">dict.bin</span> (~36 МБ, 11 МБ в gzip).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <BackgroundDecor />
      <Header />
      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        {tab === 'search' ? <SearchView /> : <WorkshopView />}
      </main>
      <Footer />
      <FavoritesDrawer />
      <Toast />
      <AnimatePresence>{!engine.ready && <LoadingScreen key="loading" />}</AnimatePresence>
    </div>
  );
}
