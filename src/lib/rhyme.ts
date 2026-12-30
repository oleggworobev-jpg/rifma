/**
 * Фонетическое сравнение рифм, категории, «свежесть» и поиск по словарю.
 */

import {
  PH,
  PHONEME_COUNT,
  isVowel,
  isSoft,
  decodeTail,
  renderTail,
  withStress,
  vowelOrdinalAt,
  type Transcription,
} from './phonetics';
import { decodeWord, POS_LABELS, type ParsedDictionary } from './dict-format';

// ---------------------------------------------------------------------------
// Матрица сходства фонем
// ---------------------------------------------------------------------------

const SIM = new Float32Array(PHONEME_COUNT * PHONEME_COUNT);

function setSim(a: number, b: number, v: number): void {
  SIM[a * PHONEME_COUNT + b] = v;
  SIM[b * PHONEME_COUNT + a] = v;
}

const BASE_NAME: Record<number, string> = {
  [PH.b]: 'b', [PH.p]: 'p', [PH.v]: 'v', [PH.f]: 'f', [PH.g]: 'g', [PH.k]: 'k', [PH.d]: 'd', [PH.t]: 't',
  [PH.z]: 'z', [PH.s]: 's', [PH.m]: 'm', [PH.n]: 'n', [PH.l]: 'l', [PH.r]: 'r', [PH.x]: 'x',
  [PH.c]: 'c', [PH.ch]: 'ch', [PH.sh]: 'sh', [PH.zh]: 'zh', [PH.sch]: 'sch', [PH.j]: 'j',
  [PH.bj]: 'b', [PH.pj]: 'p', [PH.vj]: 'v', [PH.fj]: 'f', [PH.gj]: 'g', [PH.kj]: 'k', [PH.dj]: 'd', [PH.tj]: 't',
  [PH.zj]: 'z', [PH.sj]: 's', [PH.mj]: 'm', [PH.nj]: 'n', [PH.lj]: 'l', [PH.rj]: 'r', [PH.xj]: 'x',
};

const CONSONANTS: number[] = [];
for (let p = PH.b; p <= PH.j; p++) CONSONANTS.push(p);

for (let p = 0; p < PHONEME_COUNT; p++) SIM[p * PHONEME_COUNT + p] = 1;

function soften(p: number): number {
  const name = BASE_NAME[p];
  for (const q of CONSONANTS) if (BASE_NAME[q] === name && isSoft(q)) return q;
  return -1;
}
function harden(p: number): number {
  const name = BASE_NAME[p];
  for (const q of CONSONANTS) if (BASE_NAME[q] === name && !isSoft(q)) return q;
  return -1;
}

// пары «звонкий ↔ глухой»
const VOICE_PAIRS: [number, number][] = [
  [PH.b, PH.p], [PH.bj, PH.pj], [PH.v, PH.f], [PH.vj, PH.fj], [PH.g, PH.k], [PH.gj, PH.kj],
  [PH.d, PH.t], [PH.dj, PH.tj], [PH.z, PH.s], [PH.zj, PH.sj], [PH.zh, PH.sh],
];
for (const [a, b] of VOICE_PAIRS) setSim(a, b, 0.55);
for (const [a, b] of VOICE_PAIRS) {
  const aAlt = isSoft(a) ? a : soften(a);
  const bAlt = isSoft(b) ? b : soften(b);
  const aOther = isSoft(a) ? harden(a) : a;
  const bOther = isSoft(b) ? harden(b) : b;
  if (aAlt >= 0 && bOther >= 0) setSim(aAlt, bOther, 0.3);
  if (bAlt >= 0 && aOther >= 0) setSim(bAlt, aOther, 0.3);
}

// пары «твёрдый ↔ мягкий» для парных согласных
for (const p of CONSONANTS) {
  const name = BASE_NAME[p];
  if (!name) continue;
  for (const q of CONSONANTS) {
    if (p < q && BASE_NAME[q] === name && isSoft(p) !== isSoft(q)) setSim(p, q, 0.6);
  }
}

// близкие по месту/способу образования согласные (для твёрдых базовых)
const RELATED: [number, number, number][] = [
  [PH.t, PH.c, 0.5], [PH.t, PH.ch, 0.45], [PH.c, PH.ch, 0.35], [PH.d, PH.c, 0.3], [PH.d, PH.ch, 0.3],
  [PH.s, PH.sh, 0.5], [PH.z, PH.zh, 0.5], [PH.s, PH.sch, 0.5], [PH.sh, PH.sch, 0.55], [PH.ch, PH.sch, 0.5],
  [PH.z, PH.sch, 0.35], [PH.sh, PH.ch, 0.45], [PH.s, PH.c, 0.4], [PH.z, PH.c, 0.3],
  [PH.m, PH.n, 0.25], [PH.l, PH.r, 0.2], [PH.n, PH.l, 0.1], [PH.n, PH.r, 0.1], [PH.m, PH.l, 0.1], [PH.m, PH.r, 0.1],
  [PH.k, PH.x, 0.35], [PH.g, PH.x, 0.3], [PH.x, PH.sh, 0.25], [PH.x, PH.sch, 0.25], [PH.x, PH.s, 0.15], [PH.x, PH.f, 0.15],
  [PH.b, PH.m, 0.2], [PH.p, PH.m, 0.2], [PH.b, PH.v, 0.2], [PH.p, PH.f, 0.2], [PH.f, PH.x, 0.2],
];
for (const [a, b, v] of RELATED) setSim(a, b, v);
for (const [a, b, v] of RELATED) {
  const sa = soften(a);
  const sb = soften(b);
  if (sa >= 0 && sb >= 0) setSim(sa, sb, v * 0.92);
  if (sa >= 0) setSim(sa, b, v * 0.8);
  if (sb >= 0) setSim(a, sb, v * 0.8);
}

// безударные гласные
const UNSTRESSED_SIM: [number, number, number][] = [
  [PH.a, PH.y, 0.35], [PH.a, PH.i, 0.3], [PH.i, PH.y, 0.2],
  [PH.u, PH.a, 0.15], [PH.u, PH.i, 0.15], [PH.u, PH.y, 0.15],
];
for (const [a, b, v] of UNSTRESSED_SIM) setSim(a, b, v);
for (let s = PH.A; s <= PH.Y; s++) {
  for (let u = PH.a; u <= PH.y; u++) setSim(s, u, 0);
}

export function phonemeSimilarity(a: number, b: number): number {
  return SIM[a * PHONEME_COUNT + b];
}

// ---------------------------------------------------------------------------
// Оценка фонетического совпадения
// ---------------------------------------------------------------------------

export const SCORE = {
  /** Оценка, когда совпала только ударная гласная. */
  base: 0.35,
  /** Доля посттоника в оценке. */
  span: 0.65,
  /** Затухание веса с удалением от ударной гласной. */
  decay: 0.6,
  /** Вес безударной гласной относительно согласного. */
  vowelWeight: 0.55,
  /** Порог точной рифмы (фактически — полное совпадение хвоста). */
  exact: 0.99,
  /** Порог приблизительной рифмы. */
  approx: 0.5,
} as const;

/** Веса позиций: w[j] = decay^(j-1), j — позиция от ударной гласной (0). */
const POS_WEIGHT = new Float32Array(64);
{
  let w = 1;
  for (let j = 1; j < POS_WEIGHT.length; j++) {
    POS_WEIGHT[j] = w;
    w *= SCORE.decay;
  }
}

const TAIL_CHAR_TO_PH = new Int8Array(128).fill(-1);
{
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  for (let i = 0; i < alphabet.length; i++) TAIL_CHAR_TO_PH[alphabet.charCodeAt(i)] = i;
}

/** Сходство посттонических частей (без ударной гласной), 0..1. */
export function tailSimilarity(q: ArrayLike<number>, c: ArrayLike<number>): number {
  const n = Math.max(q.length, c.length);
  if (n <= 1) return 1;
  let num = 0;
  let den = 0;
  for (let j = 1; j < n; j++) {
    const a = j < q.length ? q[j] : -1;
    const b = j < c.length ? c[j] : -1;
    const isV = (a >= 0 && isVowel(a)) || (b >= 0 && isVowel(b));
    const wj = POS_WEIGHT[j] * (isV ? SCORE.vowelWeight : 1);
    den += wj;
    if (a >= 0 && b >= 0) num += wj * SIM[a * PHONEME_COUNT + b];
  }
  return den > 0 ? num / den : 0;
}

/** Итоговая фонетическая оценка рифмы 0..1 (ударные гласные должны совпадать). */
export function phoneticScore(q: ArrayLike<number>, c: ArrayLike<number>): number {
  if (q.length === 0 || c.length === 0) return 0;
  if (q[0] !== c[0]) return 0;
  return SCORE.base + SCORE.span * tailSimilarity(q, c);
}

/** Быстрая оценка хвоста-кандидата, лежащего в строке tailChars. */
export function scoreTailAt(q: ArrayLike<number>, tailChars: string, start: number, len: number): number {
  if (len === 0 || q.length === 0) return 0;
  if (TAIL_CHAR_TO_PH[tailChars.charCodeAt(start)] !== q[0]) return 0;
  const n = Math.max(q.length, len);
  if (n <= 1) return 1;
  let num = 0;
  let den = 0;
  for (let j = 1; j < n; j++) {
    const a = j < q.length ? q[j] : -1;
    const b = j < len ? TAIL_CHAR_TO_PH[tailChars.charCodeAt(start + j)] : -1;
    const isV = (a >= 0 && isVowel(a)) || (b >= 0 && isVowel(b));
    const wj = POS_WEIGHT[j] * (isV ? SCORE.vowelWeight : 1);
    den += wj;
    if (a >= 0 && b >= 0) num += wj * SIM[a * PHONEME_COUNT + b];
  }
  return den > 0 ? SCORE.base + SCORE.span * (num / den) : 1;
}

// ---------------------------------------------------------------------------
// Категории
// ---------------------------------------------------------------------------

export type Category = 'rich' | 'exact' | 'approx' | 'assonance';

export const CATEGORY_BIT: Record<Category, number> = {
  rich: 1,
  exact: 2,
  approx: 4,
  assonance: 8,
};
export const CATEGORY_ALL = 15;

export const CATEGORY_LABEL: Record<Category, string> = {
  rich: 'Богатая',
  exact: 'Точная',
  approx: 'Приблизительная',
  assonance: 'Ассонанс',
};

export function categoryOf(score: number, qOnset: number, cOnset: number): Category {
  if (score >= SCORE.exact) {
    return qOnset >= 0 && qOnset === cOnset ? 'rich' : 'exact';
  }
  if (score >= SCORE.approx) return 'approx';
  return 'assonance';
}

/** Небольшая надбавка к рангу за совпадение опорного согласного. */
export function onsetBonus(qOnset: number, cOnset: number): number {
  if (qOnset < 0 || cOnset < 0) return 0;
  if (qOnset === cOnset) return 0.03;
  const sim = SIM[qOnset * PHONEME_COUNT + cOnset];
  return sim >= 0.5 ? 0.012 : 0;
}

// ---------------------------------------------------------------------------
// Свежесть и банальность
// ---------------------------------------------------------------------------

function smoothstep(x: number, edge0: number, edge1: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface Freshness {
  freshness: number;
  banal: boolean;
}

/**
 * «Свежесть» рифмы: редкость окончания, нечастое слово, богатство рифмы.
 * Банальными считаются продуктивные суффиксные окончания и заезженные пары.
 */
export function computeFreshness(score: number, tailCount: number, postLen: number, rich: boolean, freqScore: number): Freshness {
  const wordRarity = freqScore <= 0 ? 0.5 : 1 - smoothstep(freqScore, 45, 175);
  let suffixRarity: number;
  if (postLen <= 0) {
    suffixRarity = 0.8;
  } else {
    suffixRarity = 1 - smoothstep(Math.log10(Math.max(1, tailCount)), Math.log10(25), Math.log10(1800));
  }
  const freshness = Math.max(0, Math.min(1, 0.55 * suffixRarity + 0.3 * wordRarity + 0.15 * (rich ? 1 : 0)));
  const banal = postLen > 0 && (tailCount >= 150 || (tailCount >= 25 && freqScore >= 135));
  return { freshness, banal };
}

// ---------------------------------------------------------------------------
// Поиск
// ---------------------------------------------------------------------------

export interface SearchOptions {
  minScore: number;
  categories: number;
  hideBanal: boolean;
  sort: 'sound' | 'fresh';
  limit: number;
}

export interface RhymeCandidate {
  word: string;
  display: string;
  stressCharIndex: number;
  /** Порядковый номер ударной гласной (для повторного поиска с тем же ударением). */
  stressOrdinal: number;
  pos: number;
  posLabel: string;
  freqScore: number;
  onset: number;
  score: number;
  rankScore: number;
  category: Category;
  freshness: number;
  banal: boolean;
  tail: string;
  tailPhonetic: string;
  tailCount: number;
  sameTail: boolean;
}

export interface CategoryCounts {
  rich: number;
  exact: number;
  approx: number;
  assonance: number;
  total: number;
}

export interface SearchOutcome {
  results: RhymeCandidate[];
  counts: CategoryCounts;
}

/** Минимальная двоичная куча по score; хранит T лучших индексов. */
function selectTop(candIdx: number[], candScore: number[], T: number): number[] {
  const hIdx: number[] = [];
  const hScore: number[] = [];
  let heapSize = 0;

  const siftDown = (i: number) => {
    while (true) {
      const l = 2 * i + 1;
      const r = l + 1;
      let smallest = i;
      if (l < heapSize && hScore[l] < hScore[smallest]) smallest = l;
      if (r < heapSize && hScore[r] < hScore[smallest]) smallest = r;
      if (smallest === i) break;
      const ti = hIdx[i]; hIdx[i] = hIdx[smallest]; hIdx[smallest] = ti;
      const ts = hScore[i]; hScore[i] = hScore[smallest]; hScore[smallest] = ts;
      i = smallest;
    }
  };

  let filled = false;
  for (let k = 0; k < candIdx.length; k++) {
    const s = candScore[k];
    if (heapSize < T) {
      hIdx.push(candIdx[k]);
      hScore.push(s);
      heapSize++;
      if (heapSize === T) {
        for (let i = (heapSize >> 1) - 1; i >= 0; i--) siftDown(i);
        filled = true;
      }
    } else if (filled && s > hScore[0]) {
      hIdx[0] = candIdx[k];
      hScore[0] = s;
      siftDown(0);
    }
  }
  return hIdx;
}

/**
 * Выборка ассонансных хвостов по полосам оценок: топ + равномерные выборки
 * из диапазонов от почти приблизительных до «только ударная гласная».
 */
function selectAssonanceHeads(candIdx: number[], candScore: number[], topCount: number, perBand: number[]): number[] {
  const top = selectTop(candIdx, candScore, topCount);
  const topSet = new Set(top);
  const bands: [number, number][] = [
    [0.47, 0.5],
    [0.44, 0.47],
    [0.41, 0.44],
    [0.38, 0.41],
    [0.35, 0.38],
  ];
  const sampled: number[] = [];
  for (let bi = 0; bi < bands.length; bi++) {
    const [lo, hi] = bands[bi];
    const want = perBand[bi] ?? 0;
    if (want <= 0) continue;
    const inBand: number[] = [];
    for (let k = 0; k < candIdx.length; k++) {
      const s = candScore[k];
      if (s >= lo && s < hi && s < SCORE.approx && !topSet.has(candIdx[k])) inBand.push(candIdx[k]);
    }
    if (inBand.length <= want) {
      sampled.push(...inBand);
    } else {
      const step = inBand.length / want;
      for (let k = 0; k < want; k++) sampled.push(inBand[Math.floor(k * step)]);
    }
  }
  return top.concat(sampled);
}

interface ExpandOptions {
  /** Сколько слов брать из каждого хвоста (Infinity — все). */
  maxWords: number;
  /** Разбавлять ли частые слова редкими из того же хвоста. */
  spread: boolean;
  /** Считать ли богатые/точные для счётчиков (только для точного хвоста). */
  countExact: boolean;
  /** Исключить слово-запрос (точное совпадение по написанию и ударению). */
  queryWord: string;
  queryStress: number;
}

/**
 * Найти рифмы к слову.
 * @param dict разобранный словарь
 * @param query транскрипция слова-запроса
 */
export function searchRhymes(dict: ParsedDictionary, query: Transcription, options: SearchOptions): SearchOutcome {
  const q = query.tailPhonemes;
  const group = q[0];
  const start = dict.header.vowelStart[group] ?? 0;
  const end = dict.header.vowelStart[group + 1] ?? 0;
  const minScore = Math.max(SCORE.base, Math.min(SCORE.exact, options.minScore));
  const mask = (options.categories & CATEGORY_ALL) || CATEGORY_ALL;
  const qOnset = query.onset;

  // 1. Оценка всех хвостов с той же ударной гласной
  const approxIdx: number[] = [];
  const approxScore: number[] = [];
  const assonIdx: number[] = [];
  const assonScore: number[] = [];
  let exactTail = -1;
  const counts: CategoryCounts = { rich: 0, exact: 0, approx: 0, assonance: 0, total: 0 };

  for (let i = start; i < end; i++) {
    const len = dict.tailLens[i];
    const score = scoreTailAt(q, dict.tailChars, dict.tailCharOffsets[i], len);
    if (score + 1e-9 < minScore) continue;
    if (score >= SCORE.exact) {
      exactTail = i;
    } else if (score >= SCORE.approx) {
      approxIdx.push(i);
      approxScore.push(score);
      counts.approx += dict.tailWordCounts[i];
    } else {
      assonIdx.push(i);
      assonScore.push(score);
      counts.assonance += dict.tailWordCounts[i];
    }
  }

  const expandTail = (tailId: number, opts: ExpandOptions): RhymeCandidate[] => {
    const out: RhymeCandidate[] = [];
    const tailStart = dict.tailCharOffsets[tailId];
    const tailLen = dict.tailLens[tailId];
    const tailStr = dict.tailChars.slice(tailStart, tailStart + tailLen);
    const baseScore = scoreTailAt(q, dict.tailChars, tailStart, tailLen);
    const isExactTail = baseScore >= SCORE.exact;
    const tailCount = dict.tailWordCounts[tailId];
    const tailPhonetic = renderTail(tailStr);
    const postLen = tailLen - 1;
    const wordStart = dict.tailWordStarts[tailId];
    const wordCount = tailCount;

    const picks: number[] = [];
    if (!isFinite(opts.maxWords) || opts.maxWords >= wordCount) {
      for (let k = 0; k < wordCount; k++) picks.push(k);
    } else if (opts.spread && wordCount > opts.maxWords) {
      const common = Math.ceil(opts.maxWords / 2);
      for (let k = 0; k < common; k++) picks.push(k);
      const rest = opts.maxWords - common;
      for (let e = 1; e <= rest; e++) {
        const idx = Math.min(wordCount - 1, Math.round((wordCount - 1) * (e / (rest + 0.2))));
        if (!picks.includes(idx)) picks.push(idx);
      }
    } else {
      for (let k = 0; k < opts.maxWords; k++) picks.push(k);
    }

    for (const k of picks) {
      const wid = wordStart + k;
      const m = wid * 5;
      if (dict.wordMeta[m] === 0) continue;
      const stressIdx = dict.wordMeta[m + 1];
      const onsetRaw = dict.wordMeta[m + 2];
      const onset = onsetRaw === 255 ? -1 : onsetRaw;
      const pos = dict.wordMeta[m + 3];
      const freqScore = dict.wordMeta[m + 4];

      const rich = isExactTail && qOnset >= 0 && onset === qOnset;
      const category: Category = isExactTail ? (rich ? 'rich' : 'exact') : baseScore >= SCORE.approx ? 'approx' : 'assonance';
      const { freshness, banal } = computeFreshness(baseScore, tailCount, postLen, rich, freqScore);

      const word = decodeWord(dict, wid);
      const isQueryWord = word === opts.queryWord && stressIdx === opts.queryStress;

      if (opts.countExact && isExactTail && !isQueryWord) {
        if (category === 'rich') counts.rich++;
        else counts.exact++;
      }
      if (isQueryWord) continue;

      out.push({
        word,
        display: withStress(word, stressIdx),
        stressCharIndex: stressIdx,
        stressOrdinal: vowelOrdinalAt(word, stressIdx),
        pos,
        posLabel: POS_LABELS[pos] ?? '',
        freqScore,
        onset,
        score: baseScore,
        rankScore: baseScore + onsetBonus(qOnset, onset),
        category,
        freshness,
        banal,
        tail: tailStr,
        tailPhonetic,
        tailCount,
        sameTail: isExactTail,
      });
    }
    return out;
  };

  const sortCandidates = (list: RhymeCandidate[], sort: 'sound' | 'fresh'): void => {
    if (sort === 'fresh') {
      list.sort((a, b) => {
        const ra = 0.78 * a.rankScore + 0.22 * a.freshness;
        const rb = 0.78 * b.rankScore + 0.22 * b.freshness;
        if (Math.abs(rb - ra) > 1e-9) return rb - ra;
        if (a.freqScore !== b.freqScore) return b.freqScore - a.freqScore;
        return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
      });
    } else {
      list.sort((a, b) => {
        if (Math.abs(b.rankScore - a.rankScore) > 1e-9) return b.rankScore - a.rankScore;
        if (a.freqScore !== b.freqScore) return b.freqScore - a.freqScore;
        if (a.word.length !== b.word.length) return a.word.length - b.word.length;
        return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
      });
    }
  };

  const baseExpand: Omit<ExpandOptions, 'maxWords' | 'spread' | 'countExact'> = {
    queryWord: query.word,
    queryStress: query.stressCharIndex,
  };
  const finish = (list: RhymeCandidate[]): RhymeCandidate[] => (options.hideBanal ? list.filter((c) => !c.banal) : list);

  // 2. Точный хвост: всегда разворачиваем целиком — он даёт счётчики богатых/точных.
  const exactCands = exactTail >= 0 ? expandTail(exactTail, { ...baseExpand, maxWords: Infinity, spread: false, countExact: true }) : [];
  counts.total = counts.rich + counts.exact + counts.approx + counts.assonance;

  // 3. Группы результатов
  const groups: { list: RhymeCandidate[]; limit: number }[] = [];

  if (mask === CATEGORY_ALL) {
    // Сбалансированная выдача: точные/богатые, приблизительные и ассонансы отдельными группами.
    groups.push({ list: finish(exactCands), limit: 160 });

    if (approxIdx.length > 0) {
      const heads = selectTop(approxIdx, approxScore, 220);
      const list = finish(heads.flatMap((id) => expandTail(id, { ...baseExpand, maxWords: 6, spread: true, countExact: false })));
      groups.push({ list, limit: 160 });
    }
    if (assonIdx.length > 0) {
      const heads = selectAssonanceHeads(assonIdx, assonScore, 8, [4, 4, 6, 8, 16]);
      const list = finish(heads.flatMap((id) => expandTail(id, { ...baseExpand, maxWords: 2, spread: false, countExact: false })));
      groups.push({ list, limit: 80 });
    }
  } else {
    if (mask & (CATEGORY_BIT.rich | CATEGORY_BIT.exact)) {
      const filtered = exactCands.filter((c) => (mask & CATEGORY_BIT[c.category]) !== 0);
      groups.push({ list: finish(filtered), limit: 600 });
    }
    if (mask & CATEGORY_BIT.approx) {
      const heads = selectTop(approxIdx, approxScore, 700);
      const list = finish(heads.flatMap((id) => expandTail(id, { ...baseExpand, maxWords: 8, spread: true, countExact: false })));
      groups.push({ list, limit: 700 });
    }
    if (mask & CATEGORY_BIT.assonance) {
      const heads = selectAssonanceHeads(assonIdx, assonScore, 10, [6, 6, 8, 10, 30]);
      const list = finish(heads.flatMap((id) => expandTail(id, { ...baseExpand, maxWords: 2, spread: false, countExact: false })));
      groups.push({ list, limit: 700 });
    }
  }

  // 4. Сортировка внутри каждой группы и сборка
  const results: RhymeCandidate[] = [];
  for (const g of groups) {
    sortCandidates(g.list, options.sort);
    for (let i = 0; i < g.list.length && i < g.limit; i++) results.push(g.list[i]);
  }

  const limit = Math.max(1, Math.min(2000, options.limit || 500));
  return { results: results.slice(0, limit), counts };
}

/** Сгруппировать хвосты по ударной гласной (для отладки/статистики). */
export function tailVowel(tail: string): number {
  return TAIL_CHAR_TO_PH[tail.charCodeAt(0)];
}

/** Удобно для тестов: фонетическая оценка двух слов по их хвостам. */
export function scoreTails(qTail: string, cTail: string): number {
  return phoneticScore(decodeTail(qTail), decodeTail(cTail));
}
