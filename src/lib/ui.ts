import type { Category } from './rhyme';

export interface CategoryMeta {
  label: string;
  short: string;
  badge: string;
  dot: string;
  text: string;
  ring: string;
  soft: string;
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  rich: {
    label: 'Богатая рифма',
    short: 'Богатая',
    badge: 'border-amber-300/30 bg-amber-300/[0.09] text-amber-200',
    dot: 'bg-amber-300',
    text: 'text-amber-200',
    ring: '#fcd34d',
    soft: 'from-amber-300/[0.10]',
  },
  exact: {
    label: 'Точная рифма',
    short: 'Точная',
    badge: 'border-violet-300/30 bg-violet-300/[0.09] text-violet-200',
    dot: 'bg-violet-300',
    text: 'text-violet-200',
    ring: '#b79cff',
    soft: 'from-violet-300/[0.08]',
  },
  approx: {
    label: 'Приблизительная рифма',
    short: 'Приблизительная',
    badge: 'border-rose-300/30 bg-rose-300/[0.09] text-rose-200',
    dot: 'bg-rose-300',
    text: 'text-rose-200',
    ring: '#fb8fa5',
    soft: 'from-rose-300/[0.08]',
  },
  assonance: {
    label: 'Ассонанс',
    short: 'Ассонанс',
    badge: 'border-teal-300/30 bg-teal-300/[0.09] text-teal-200',
    dot: 'bg-teal-300',
    text: 'text-teal-200',
    ring: '#5eead4',
    soft: 'from-teal-300/[0.08]',
  },
};

export function formatNumber(n: number): string {
  return n.toLocaleString('ru-RU');
}

/** Компактная запись больших чисел: 79 839 → «80 тыс.» */
export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} млн`;
  if (n >= 100_000) return `${Math.round(n / 1000)} тыс.`;
  if (n >= 10_000) return `${Math.round(n / 1000)} тыс.`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace('.', ',')} тыс.`;
  return String(n);
}

export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export interface FreshnessInfo {
  label: string;
  className: string;
}

export function freshnessInfo(freshness: number, banal: boolean): FreshnessInfo {
  if (banal) return { label: 'банальная', className: 'text-white/30' };
  if (freshness >= 0.78) return { label: 'свежая', className: 'text-emerald-300/90' };
  if (freshness >= 0.58) return { label: 'редкая', className: 'text-teal-300/80' };
  return { label: 'обычная', className: 'text-white/35' };
}

/** Подпись к ползунку строгости. */
export function strictnessLabel(minScore: number): string {
  if (minScore <= 0.36) return 'все ассонансы';
  if (minScore < 0.5) return 'без дальних ассонансов';
  if (minScore < 0.75) return 'приблизительные и выше';
  if (minScore < 0.99) return 'только близкие';
  return 'только точные';
}

export const EXAMPLES = ['любовь', 'осень', 'дорога', 'звёзды', 'вдохновение', 'одиночество'];

export const CATEGORY_ORDER: Category[] = ['rich', 'exact', 'approx', 'assonance'];
