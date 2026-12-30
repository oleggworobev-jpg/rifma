import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Bookmark, Trash2, X } from 'lucide-react';
import { useAppStore, type Favorite } from '../store/useAppStore';
import { CATEGORY_META, plural } from '../lib/ui';

export function FavoritesDrawer() {
  const open = useAppStore((s) => s.favoritesOpen);
  const setOpen = useAppStore((s) => s.setFavoritesOpen);
  const favorites = useAppStore((s) => s.favorites);
  const removeFavorite = useAppStore((s) => s.removeFavorite);
  const setTab = useAppStore((s) => s.setTab);
  const setQuery = useAppStore((s) => s.setQuery);
  const setManual = useAppStore((s) => s.setManual);

  const openFavorite = (fav: Favorite) => {
    setOpen(false);
    setTab('search');
    setQuery(fav.word);
    setManual({ ordinal: fav.ordinal, word: fav.word });
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="overlay"
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.aside
            key="panel"
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-ink-900/95 shadow-[-30px_0_80px_rgba(0,0,0,0.5)] backdrop-blur-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            aria-label="Избранное"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-5">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sun/20 to-coral/20 text-amber-200">
                  <Bookmark size={17} />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold tracking-wide text-cream">Избранное</h2>
                  <p className="mt-0.5 text-xs text-white/35">
                    {favorites.length > 0
                      ? `${favorites.length} ${plural(favorites.length, ['сохранённая рифма', 'сохранённые рифмы', 'сохранённых рифм'])}`
                      : 'здесь появятся ваши находки'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] text-white/55 transition hover:border-white/20 hover:text-cream"
                aria-label="Закрыть избранное"
              >
                <X size={17} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              {favorites.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-white/[0.07] bg-white/[0.03] text-white/30">
                    <Bookmark size={26} />
                  </div>
                  <p className="mt-5 font-serif text-xl text-white/70">Пока пусто</p>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/40">
                    Нажимайте на закладку у понравившейся рифмы — она сохранится здесь и будет под рукой, даже если вы
                    закроете вкладку.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {favorites.map((fav) => {
                    const meta = fav.category ? CATEGORY_META[fav.category] : null;
                    return (
                      <li
                        key={`${fav.word}|${fav.ordinal}`}
                        className="group flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3 transition hover:border-amber-300/20 hover:bg-white/[0.055]"
                      >
                        <button onClick={() => openFavorite(fav)} className="min-w-0 flex-1 text-left">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-serif text-2xl font-semibold leading-tight text-cream">
                              {fav.display}
                            </span>
                            {meta && <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} title={meta.label} />}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-white/35">
                            <span className="font-mono">[{fav.tailPhonetic}]</span>
                            {meta && <span>{meta.short.toLowerCase()}</span>}
                          </div>
                        </button>
                        <button
                          onClick={() => openFavorite(fav)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] text-white/45 transition hover:border-amber-300/30 hover:text-amber-200"
                          title="Подобрать рифмы к этому слову"
                        >
                          <ArrowUpRight size={15} />
                        </button>
                        <button
                          onClick={() => removeFavorite(fav.word, fav.ordinal)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-transparent text-white/30 transition hover:border-rose-300/25 hover:bg-rose-300/[0.08] hover:text-rose-200"
                          title="Убрать из избранного"
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="border-t border-white/[0.07] px-6 py-4 text-[11px] text-white/30">
              Избранное хранится только в вашем браузере.
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
