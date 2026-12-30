import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CATEGORY_ALL, type Category, type SearchOptions } from '../lib/rhyme';
import type { ManualStress, SearchOkMessage } from '../lib/protocol';

export type Tab = 'search' | 'workshop';

export interface Favorite {
  word: string;
  display: string;
  ordinal: number;
  tailPhonetic: string;
  category?: Category;
  addedAt: number;
}

export interface HistoryItem {
  word: string;
  display: string;
  ordinal: number;
  tailPhonetic: string;
  source?: string;
}

export interface EngineState {
  ready: boolean;
  stage: 'idle' | 'download' | 'parse' | 'ready' | 'error';
  loaded: number;
  total: number;
  error: string | null;
  stats: { words: number; tails: number; lookup: number; loadMs: number } | null;
}

export const DEFAULT_OPTIONS: SearchOptions = {
  minScore: 0.35,
  categories: CATEGORY_ALL,
  hideBanal: false,
  sort: 'sound',
  limit: 600,
};

interface AppState {
  tab: Tab;
  setTab: (tab: Tab) => void;

  // --- поиск ---
  query: string;
  setQuery: (query: string) => void;
  manual: ManualStress | null;
  setManual: (manual: ManualStress | null) => void;
  options: SearchOptions;
  setOptions: (patch: Partial<SearchOptions>) => void;
  resetFilters: () => void;
  result: SearchOkMessage | null;
  setResult: (result: SearchOkMessage | null) => void;
  searching: boolean;
  setSearching: (v: boolean) => void;
  searchError: string | null;
  setSearchError: (e: string | null) => void;

  // --- движок ---
  engine: EngineState;
  setEngine: (patch: Partial<EngineState>) => void;

  // --- избранное, история, тосты ---
  favorites: Favorite[];
  toggleFavorite: (fav: Favorite) => void;
  removeFavorite: (word: string, ordinal: number) => void;
  favoritesOpen: boolean;
  setFavoritesOpen: (v: boolean) => void;
  history: HistoryItem[];
  pushHistory: (item: HistoryItem) => void;
  clearHistory: () => void;
  toast: string | null;
  showToast: (msg: string) => void;

  // --- мастерская ---
  workshopText: string;
  setWorkshopText: (text: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      tab: 'search',
      setTab: (tab) => set({ tab }),

      query: '',
      setQuery: (query) => set({ query, manual: null }),
      manual: null,
      setManual: (manual) => set({ manual }),
      options: DEFAULT_OPTIONS,
      setOptions: (patch) => set({ options: { ...get().options, ...patch } }),
      resetFilters: () => set({ options: { ...DEFAULT_OPTIONS } }),
      result: null,
      setResult: (result) => set({ result }),
      searching: false,
      setSearching: (v) => set({ searching: v }),
      searchError: null,
      setSearchError: (e) => set({ searchError: e }),

      engine: { ready: false, stage: 'idle', loaded: 0, total: 0, error: null, stats: null },
      setEngine: (patch) => set({ engine: { ...get().engine, ...patch } }),

      favorites: [],
      toggleFavorite: (fav) => {
        const { favorites } = get();
        const exists = favorites.some((f) => f.word === fav.word && f.ordinal === fav.ordinal);
        if (exists) {
          set({ favorites: favorites.filter((f) => !(f.word === fav.word && f.ordinal === fav.ordinal)) });
          get().showToast('Убрано из избранного');
        } else {
          set({ favorites: [fav, ...favorites].slice(0, 200) });
          get().showToast('Добавлено в избранное');
        }
      },
      removeFavorite: (word, ordinal) => {
        set({ favorites: get().favorites.filter((f) => !(f.word === word && f.ordinal === ordinal)) });
      },
      favoritesOpen: false,
      setFavoritesOpen: (v) => set({ favoritesOpen: v }),

      history: [],
      pushHistory: (item) => {
        const { history } = get();
        if (history.length > 0 && history[0].word === item.word && history[0].ordinal === item.ordinal) return;
        const next = [item, ...history.filter((h) => !(h.word === item.word && h.ordinal === item.ordinal))].slice(0, 10);
        set({ history: next });
      },
      clearHistory: () => set({ history: [] }),

      toast: null,
      showToast: (msg) => {
        set({ toast: msg });
        window.setTimeout(() => {
          if (get().toast === msg) set({ toast: null });
        }, 2200);
      },

      workshopText: '',
      setWorkshopText: (text) => set({ workshopText: text }),
    }),
    {
      name: 'rifma-v1',
      partialize: (s) => ({ favorites: s.favorites, history: s.history, workshopText: s.workshopText }),
    },
  ),
);
