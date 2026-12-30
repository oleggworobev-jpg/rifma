/**
 * Прикладной слой над словарём: разбор запроса, поиск ударения,
 * подбор ударения по аналогии для слов вне индекса, транскрипция запроса.
 */

import {
  transcribeWord,
  withStress,
  vowelCharIndex,
  vowelOrdinalAt,
  stripStress,
  renderTail,
  type Transcription,
} from './phonetics';
import {
  WORD_ALPHABET,
  letterCode,
  normalizedLetterCode,
  type ParsedDictionary,
} from './dict-format';

const VOWEL_CODES = new Set('аеёиоуыэюя'.split('').map((ch) => letterCode(ch)));

// ---------------------------------------------------------------------------
// Разбор пользовательского ввода
// ---------------------------------------------------------------------------

export interface ParsedInput {
  /** Слово без знаков ударения и «+». */
  word: string;
  /** Явно указанное ударение (порядковый номер гласной) или null. */
  explicitOrdinal: number | null;
}

/**
 * Разобрать ввод: «замок», «замо́к», «зам+ок», «люблю тебя» (берётся последнее слово).
 */
export function parseInput(input: string): ParsedInput {
  const raw = input.toLowerCase().trim();
  if (!raw) return { word: '', explicitOrdinal: null };

  // Ищем последний фрагмент из букв, акутов и плюсов
  const fragments = raw.match(/[а-яё\u0301+]+/g);
  const frag = fragments && fragments.length ? fragments[fragments.length - 1] : '';
  let word = '';
  let stressedAt = -1;
  let plusPending = false;
  for (const ch of frag) {
    if (ch === '+') {
      plusPending = true;
      continue;
    }
    if (ch === '\u0301') {
      if (stressedAt < 0 && word.length > 0) stressedAt = word.length - 1;
      continue;
    }
    if (plusPending) {
      stressedAt = word.length;
      plusPending = false;
    }
    word += ch;
  }
  let explicitOrdinal: number | null = null;
  if (stressedAt >= 0 && stressedAt < word.length) {
    explicitOrdinal = vowelOrdinalAt(word, stressedAt);
  }
  return { word, explicitOrdinal };
}

// ---------------------------------------------------------------------------
// Индекс ударений (двоичный поиск по отсортированному списку)
// ---------------------------------------------------------------------------

export interface LookupResult {
  word: string;
  stressOrdinal: number;
}

export interface LookupMatches {
  primary: LookupResult;
  /** Все варианты ударения для этого написания (основной — первым). */
  variants: LookupResult[];
}

function encodeNormalized(word: string): number[] {
  const out: number[] = [];
  for (const ch of word) {
    const c = letterCode(ch);
    if (c < 0) continue;
    out.push(normalizedLetterCode(c));
  }
  return out;
}

function encodeExact(word: string): number[] {
  const out: number[] = [];
  for (const ch of word) {
    const c = letterCode(ch);
    if (c < 0) return [];
    out.push(c);
  }
  return out;
}

function readLookupEntry(dict: ParsedDictionary, idx: number): LookupResult {
  let w = '';
  const cs = dict.lookupCanonOffsets[idx];
  const ce = dict.lookupCanonOffsets[idx + 1];
  for (let i = cs; i < ce; i++) w += WORD_ALPHABET[dict.lookupCanonBytes[i]];
  return { word: w, stressOrdinal: dict.lookupMeta[idx * 3 + 2] };
}

function compareLookupKey(dict: ParsedDictionary, idx: number, q: number[]): number {
  const s = dict.lookupKeyOffsets[idx];
  const e = dict.lookupKeyOffsets[idx + 1];
  const len = e - s;
  const minLen = Math.min(len, q.length);
  for (let i = 0; i < minLen; i++) {
    const b = dict.lookupKeyBytes[s + i];
    if (q[i] !== b) return q[i] < b ? -1 : 1;
  }
  if (q.length !== len) return q.length < len ? -1 : 1;
  return 0;
}

/**
 * Найти слово в индексе ударений по точному ключу (с ё или без — как написал пользователь).
 * Ключи в индексе — это написания без ударения из словаря: «все» → все́, «всё» → всё́,
 * «елка» → ёлка, «еще» → ещё. Для омографов возвращаются все варианты ударения.
 */
export function lookupWordVariants(dict: ParsedDictionary, word: string): LookupMatches | null {
  const q = encodeExact(word);
  if (q.length === 0) return null;
  let lo = 0;
  let hi = dict.header.lookupCount - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cmp = compareLookupKey(dict, mid, q);
    if (cmp === 0) {
      found = mid;
      break;
    }
    if (cmp < 0) hi = mid - 1;
    else lo = mid + 1;
  }
  if (found < 0) return null;

  let left = found;
  while (left > 0 && compareLookupKey(dict, left - 1, q) === 0) left--;
  let right = found;
  while (right + 1 < dict.header.lookupCount && compareLookupKey(dict, right + 1, q) === 0) right++;

  const variants: LookupResult[] = [];
  const seen = new Set<string>();
  for (let i = left; i <= right; i++) {
    const r = readLookupEntry(dict, i);
    const k = `${r.word}|${r.stressOrdinal}`;
    if (seen.has(k)) continue;
    seen.add(k);
    variants.push(r);
  }
  if (variants.length === 0) return null;
  return { primary: variants[0], variants };
}

export function lookupWord(dict: ParsedDictionary, word: string): LookupResult | null {
  return lookupWordVariants(dict, word)?.primary ?? null;
}

// ---------------------------------------------------------------------------
// Подбор ударения по аналогии (для слов вне индекса)
// ---------------------------------------------------------------------------

export interface StressEngine {
  dict: ParsedDictionary;
  lookupVowelCounts: Uint8Array;
  /** Для каждого слова индекса: сколько гласных после ударной. */
  lookupFromEnd: Uint8Array;
  guessCache: Map<string, number>;
}

export function createStressEngine(dict: ParsedDictionary): StressEngine {
  const n = dict.header.lookupCount;
  const vowelCounts = new Uint8Array(n);
  const fromEnd = new Uint8Array(n);
  const bytes = dict.lookupCanonBytes;
  const offsets = dict.lookupCanonOffsets;
  for (let i = 0; i < n; i++) {
    const s = offsets[i];
    const e = offsets[i + 1];
    let vc = 0;
    for (let k = s; k < e; k++) {
      if (VOWEL_CODES.has(bytes[k])) vc++;
    }
    vowelCounts[i] = vc;
    const stress = dict.lookupMeta[i * 3 + 2];
    fromEnd[i] = Math.max(0, vc - 1 - stress);
  }
  return { dict, lookupVowelCounts: vowelCounts, lookupFromEnd: fromEnd, guessCache: new Map() };
}

function countVowelsInCodes(codes: number[]): number {
  let n = 0;
  for (const c of codes) if (VOWEL_CODES.has(c)) n++;
  return n;
}

/**
 * Подобрать ударение для слова вне индекса по суффиксам:
 * ищем слова индекса с тем же окончанием и голосуем, на каком слоге от конца стоит ударение.
 */
export function guessStress(engine: StressEngine, word: string): number {
  const cached = engine.guessCache.get(word);
  if (cached !== undefined) return cached;

  const codes = encodeNormalized(word);
  const vc = countVowelsInCodes(codes);
  if (vc <= 1) {
    engine.guessCache.set(word, 0);
    return 0;
  }

  // Если в слове есть ё — ударение обычно на последней ё
  const yoOrdinal = (() => {
    let ord = 0;
    let found = -1;
    for (const ch of word) {
      if ('аеёиоуыэюя'.includes(ch)) {
        if (ch === 'ё') found = ord;
        ord++;
      }
    }
    return found;
  })();
  if (yoOrdinal >= 0) {
    engine.guessCache.set(word, yoOrdinal);
    return yoOrdinal;
  }

  const dict = engine.dict;
  const bytes = dict.lookupCanonBytes;
  const offsets = dict.lookupCanonOffsets;
  const n = dict.header.lookupCount;
  const maxSuffix = Math.min(6, codes.length - 1);
  const len = codes.length;

  for (let suffixLen = maxSuffix; suffixLen >= 2; suffixLen--) {
    const need = suffixLen >= 4 ? 6 : suffixLen === 3 ? 14 : 36;
    const votes = new Uint16Array(8);
    let total = 0;
    // суффикс запроса
    for (let i = 0; i < n; i++) {
      const s = offsets[i];
      const e = offsets[i + 1];
      const wl = e - s;
      if (wl < len || wl > len + 3) continue; // допускаем близкую длину (словоформы)
      let ok = true;
      for (let k = 0; k < suffixLen; k++) {
        const b = normalizedLetterCode(bytes[e - suffixLen + k]);
        if (b !== codes[len - suffixLen + k]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const k = engine.lookupFromEnd[i];
      if (k < 8) {
        votes[k]++;
        total++;
        if (total >= 400) break;
      }
    }
    if (total >= need) {
      let best = 0;
      for (let k = 1; k < 8; k++) if (votes[k] > votes[best]) best = k;
      // если голоса распределены почти поровну — продолжаем искать более длинный суффикс уже не можем,
      // берём лидера
      const ordinal = Math.max(0, Math.min(vc - 1, vc - 1 - best));
      engine.guessCache.set(word, ordinal);
      return ordinal;
    }
  }

  // Запасной вариант: если слово заканчивается на гласную — предпоследняя гласная, иначе последняя
  const lastChar = word[word.length - 1] ?? '';
  const fallback = 'аяоеиыуюэ'.includes(lastChar) ? Math.max(0, vc - 2) : vc - 1;
  engine.guessCache.set(word, fallback);
  return fallback;
}

// ---------------------------------------------------------------------------
// Транскрипция запроса
// ---------------------------------------------------------------------------

export type StressSource = 'dictionary' | 'guess' | 'manual' | 'yo';

export interface StressVariant {
  /** Слово со знаком ударения. */
  display: string;
  /** Каноническое написание (с ё). */
  word: string;
  ordinal: number;
}

export interface QueryInfo {
  /** Каноническое слово (с ё, если она есть в словаре). */
  word: string;
  /** Слово со знаком ударения. */
  display: string;
  stressCharIndex: number;
  stressOrdinal: number;
  syllables: number;
  tail: string;
  tailPhonetic: string;
  onset: number;
  source: StressSource;
  /** Слово найдено в индексе ударений. */
  inDictionary: boolean;
  /** Варианты ударения (включая омографы вроде за́мок/замо́к и все́/всё). */
  variants: StressVariant[];
}

export function transcribeQuery(
  engine: StressEngine,
  input: string,
  manualOrdinal: number | null = null,
  manualWord: string | null = null,
): QueryInfo | null {
  const parsed = parseInput(input);
  if (!parsed.word) return null;
  const dict = engine.dict;
  const token = parsed.word;
  const hasYo = token.includes('ё');
  const matches = lookupWordVariants(dict, token);
  const look = matches?.primary ?? null;

  let canonical = token;
  let ordinal: number;
  let source: StressSource;

  const explicit = manualOrdinal ?? parsed.explicitOrdinal;
  if (explicit !== null) {
    ordinal = explicit;
    source = 'manual';
    if (manualWord && /^[а-яё]+$/.test(manualWord)) canonical = manualWord;
    else if (look) canonical = look.word;
  } else if (look) {
    canonical = look.word;
    ordinal = look.stressOrdinal;
    source = 'dictionary';
  } else if (hasYo) {
    // слово вне индекса, но с ё: ударение на последней ё
    let ord = 0;
    let found = 0;
    for (const ch of token) {
      if ('аеёиоуыэюя'.includes(ch)) {
        if (ch === 'ё') found = ord;
        ord++;
      }
    }
    ordinal = found;
    source = 'yo';
  } else {
    ordinal = guessStress(engine, token);
    source = 'guess';
  }

  const syllables = (canonical.match(/[аеёиоуыэюя]/g) ?? []).length;
  if (syllables === 0) return null;
  ordinal = Math.max(0, Math.min(syllables - 1, ordinal));

  const t: Transcription = transcribeWord(canonical, ordinal);

  // Варианты ударения: для слов из словаря — только словарные варианты (омографы),
  // для слов вне словаря — любая гласная.
  const variantMap = new Map<number, StressVariant>();
  if (matches) {
    for (const v of matches.variants) {
      if (variantMap.has(v.stressOrdinal)) continue;
      const idx = vowelCharIndex(v.word, v.stressOrdinal);
      if (idx < 0) continue;
      variantMap.set(v.stressOrdinal, { display: withStress(v.word, idx), word: v.word, ordinal: v.stressOrdinal });
    }
  } else {
    for (let i = 0; i < syllables; i++) {
      const idx = vowelCharIndex(canonical, i);
      if (idx >= 0) variantMap.set(i, { display: withStress(canonical, idx), word: canonical, ordinal: i });
    }
  }
  // текущее написание и ударение всегда присутствуют и выделены
  variantMap.set(ordinal, { display: withStress(t.word, t.stressCharIndex), word: t.word, ordinal });
  const variants = [...variantMap.values()].sort((a, b) => a.ordinal - b.ordinal);

  return {
    word: t.word,
    display: withStress(t.word, t.stressCharIndex),
    stressCharIndex: t.stressCharIndex,
    stressOrdinal: ordinal,
    syllables,
    tail: t.tail,
    tailPhonetic: renderTail(t.tail),
    onset: t.onset,
    source,
    inDictionary: !!look && source !== 'guess',
    variants,
  };
}

export function transcribeFromInfo(engine: StressEngine, info: QueryInfo): Transcription {
  return transcribeWord(info.word, info.stressOrdinal);
}

// ---------------------------------------------------------------------------
// Вспомогательное
// ---------------------------------------------------------------------------

/** Убрать ударение и нормализовать ввод (для отображения в поле поиска). */
export function cleanQuery(input: string): string {
  return stripStress(input).trim();
}
