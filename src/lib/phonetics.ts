/**
 * Фонетическая транскрипция русского слова.
 *
 * Орфография → фонемы с учётом:
 *  - редукции безударных гласных (после твёрдых и мягких согласных),
 *  - палатализации (мягкости) согласных,
 *  - оглушения на конце слова и ассимиляции по звонкости/глухости,
 *  - йотации (е, ё, ю, я в начале слова / после гласной / после ь, ъ),
 *  - орфоэпических исключений (что, конечно, -ого, -тся, непроизносимые согласные и т.п.).
 *
 * Фонемы — числовые ID (0..45), хвост рифмы сериализуется в компактную строку.
 */

export const PH = {
  // ударные гласные
  A: 0, O: 1, E: 2, I: 3, U: 4, Y: 5,
  // безударные гласные: a — редуцированная после твёрдых, i — после мягких, u — [у], y — [ы]
  a: 6, i: 7, u: 8, y: 9,
  // твёрдые согласные
  b: 10, p: 11, v: 12, f: 13, g: 14, k: 15, d: 16, t: 17, z: 18, s: 19,
  m: 20, n: 21, l: 22, r: 23, x: 24,
  // мягкие согласные
  bj: 25, pj: 26, vj: 27, fj: 28, gj: 29, kj: 30, dj: 31, tj: 32, zj: 33, sj: 34,
  mj: 35, nj: 36, lj: 37, rj: 38, xj: 39,
  // непарные
  c: 40, ch: 41, sh: 42, zh: 43, sch: 44, j: 45,
} as const;

export const PHONEME_COUNT = 46;

/** Алфавит для сериализации фонем в строку (base64url-подобный). */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const CHAR_TO_ID = new Int8Array(128).fill(-1);
for (let i = 0; i < ALPHABET.length; i++) CHAR_TO_ID[ALPHABET.charCodeAt(i)] = i;

export function encodePhonemes(ph: ArrayLike<number>, from = 0, to = ph.length): string {
  let out = '';
  for (let i = from; i < to; i++) out += ALPHABET[ph[i]];
  return out;
}

export function decodeTail(tail: string): number[] {
  const out: number[] = new Array(tail.length);
  for (let i = 0; i < tail.length; i++) out[i] = CHAR_TO_ID[tail.charCodeAt(i)];
  return out;
}

// ---------------------------------------------------------------------------
// Классификация фонем
// ---------------------------------------------------------------------------

export const STRESSED_VOWELS = [PH.A, PH.O, PH.E, PH.I, PH.U, PH.Y] as const;
export const UNSTRESSED_VOWELS = [PH.a, PH.i, PH.u, PH.y] as const;

export function isStressedVowel(p: number): boolean {
  return p <= PH.Y;
}
export function isUnstressedVowel(p: number): boolean {
  return p >= PH.a && p <= PH.y;
}
export function isVowel(p: number): boolean {
  return p <= PH.y;
}
export function isConsonant(p: number): boolean {
  return p >= PH.b;
}
export function isSoft(p: number): boolean {
  return (p >= PH.bj && p <= PH.xj) || p === PH.ch || p === PH.sch || p === PH.j;
}
export function isObstruent(p: number): boolean {
  if (p >= PH.b && p <= PH.x) return true; // твёрдые шумные
  if (p >= PH.bj && p <= PH.xj) return true; // мягкие шумные
  return p === PH.c || p === PH.ch || p === PH.sh || p === PH.zh || p === PH.sch;
}

const VOICED_TO_VOICELESS: Record<number, number> = {
  [PH.b]: PH.p, [PH.bj]: PH.pj,
  [PH.v]: PH.f, [PH.vj]: PH.fj,
  [PH.g]: PH.k, [PH.gj]: PH.kj,
  [PH.d]: PH.t, [PH.dj]: PH.tj,
  [PH.z]: PH.s, [PH.zj]: PH.sj,
  [PH.zh]: PH.sh,
};
const VOICELESS_TO_VOICED: Record<number, number> = {
  [PH.p]: PH.b, [PH.pj]: PH.bj,
  [PH.f]: PH.v, [PH.fj]: PH.vj,
  [PH.k]: PH.g, [PH.kj]: PH.gj,
  [PH.t]: PH.d, [PH.tj]: PH.dj,
  [PH.s]: PH.z, [PH.sj]: PH.zj,
  [PH.sh]: PH.zh,
};

function isVoicedObstruent(p: number): boolean {
  return p in VOICED_TO_VOICELESS;
}
function isVoicelessObstruent(p: number): boolean {
  return p in VOICELESS_TO_VOICED;
}

// ---------------------------------------------------------------------------
// Транскрипция
// ---------------------------------------------------------------------------

const VOWEL_LETTERS = 'аеёиоуыэюя';
const IOTATED = 'еёюя';
const SOFTENING = 'еёиюя';
const ALWAYS_HARD = 'жшц';
const ALWAYS_SOFT = 'чщй';

const HARD_CONS: Record<string, number> = {
  б: PH.b, п: PH.p, в: PH.v, ф: PH.f, г: PH.g, к: PH.k, д: PH.d, т: PH.t,
  з: PH.z, с: PH.s, м: PH.m, н: PH.n, л: PH.l, р: PH.r, х: PH.x,
  ц: PH.c, ш: PH.sh, ж: PH.zh, ч: PH.ch, щ: PH.sch, й: PH.j,
};
const SOFT_CONS: Record<string, number> = {
  б: PH.bj, п: PH.pj, в: PH.vj, ф: PH.fj, г: PH.gj, к: PH.kj, д: PH.dj, т: PH.tj,
  з: PH.zj, с: PH.sj, м: PH.mj, н: PH.nj, л: PH.lj, р: PH.rj, х: PH.xj,
  ч: PH.ch, щ: PH.sch, й: PH.j,
};

/** Целые слова с нестандартным произношением (запись сохраняет число и порядок гласных). */
const WORD_EXCEPTIONS: Record<string, string> = {
  что: 'што', чтобы: 'штобы', ничто: 'ништо', 'что-то': 'што-то',
  конечно: 'конешно', скучно: 'скушно', нарочно: 'нарошно', яичница: 'яишница',
  скворечник: 'скворешник', прачечная: 'прашечная', пустячный: 'пустяшный',
  горчичник: 'горчишник', двоечник: 'двоешник', троечник: 'троешник',
  сегодня: 'севодня', бог: 'бох', итого: 'итово',
};

/** Слова на -ого/-его, где г произносится как [г], а не [в]. */
const OGO_EXCEPTIONS = new Set([
  'много', 'немного', 'намного', 'премного', 'строго', 'нестрого', 'дорого',
  'недорого', 'убого', 'полого', 'отлого', 'подмного', 'неподмного',
]);

function applyOrthography(word: string): string {
  let w = word;

  const exc = WORD_EXCEPTIONS[w];
  if (exc) return exc;

  // -ться / -тся → -ца
  w = w.replace(/ться$/, 'ца').replace(/тся$/, 'ца');

  // -ого / -его → -ово / -ево (кроме наречий)
  if (/(ого|его)$/.test(w) && !OGO_EXCEPTIONS.has(w) && w.length > 3) {
    w = w.slice(0, -3) + 'ово';
  }

  // г перед к/ч → х: лёгкий, мягкий, легче, мягче
  w = w.replace(/гк/g, 'хк').replace(/гч/g, 'хч');

  // непроизносимые согласные и стяжения
  w = w
    .replace(/стн/g, 'сн')
    .replace(/здн/g, 'зн')
    .replace(/рдц/g, 'рц')
    .replace(/лнц/g, 'нц')
    .replace(/вств/g, 'ств')
    .replace(/стл/g, 'сл')
    .replace(/ндск/g, 'нск')
    .replace(/нтск/g, 'нск')
    .replace(/стск/g, 'сск');

  // аффрикаты и ассимиляции
  w = w
    .replace(/сч/g, 'щ')
    .replace(/зч/g, 'щ')
    .replace(/жч/g, 'щ')
    .replace(/сш/g, 'ш')
    .replace(/зш/g, 'ш')
    .replace(/сж/g, 'ж')
    .replace(/зж/g, 'ж')
    .replace(/жж/g, 'ж')
    .replace(/тч/g, 'ч')
    .replace(/дч/g, 'ч')
    .replace(/тц/g, 'ц')
    .replace(/дц/g, 'ц')
    .replace(/тск/g, 'цк')
    .replace(/дск/g, 'цк')
    .replace(/тств/g, 'цтв')
    .replace(/дств/g, 'цтв');

  return w;
}

export interface Transcription {
  /** Очищенное слово (нижний регистр, ё сохранена). */
  word: string;
  /** Фонемы всего слова. */
  phonemes: number[];
  /** Индекс ударной гласной в phonemes. */
  stressIndex: number;
  /** Порядковый номер ударной гласной (0-based). */
  stressOrdinal: number;
  /** Символьная позиция ударной гласной в word. */
  stressCharIndex: number;
  /** Закодированный хвост рифмы (от ударной гласной до конца). */
  tail: string;
  /** Фонемы хвоста. */
  tailPhonemes: number[];
  /** Опорный согласный перед ударной гласной или -1. */
  onset: number;
  /** Количество слогов. */
  syllables: number;
}

/** Индекс ударной гласной (порядковый номер среди гласных) по символьной позиции. */
export function vowelOrdinalAt(word: string, charIndex: number): number {
  let ord = 0;
  for (let i = 0; i < charIndex && i < word.length; i++) {
    if (VOWEL_LETTERS.includes(word[i].toLowerCase())) ord++;
  }
  return ord;
}

/** Символьная позиция гласной с данным порядковым номером. */
export function vowelCharIndex(word: string, ordinal: number): number {
  let ord = 0;
  for (let i = 0; i < word.length; i++) {
    if (VOWEL_LETTERS.includes(word[i].toLowerCase())) {
      if (ord === ordinal) return i;
      ord++;
    }
  }
  return -1;
}

/**
 * Транскрибировать слово.
 * @param rawWord слово в нижнем регистре (может содержать ё)
 * @param stressOrdinal порядковый номер ударной гласной (0-based); если не задан — последняя гласная
 */
export function transcribeWord(rawWord: string, stressOrdinal?: number): Transcription {
  const word = rawWord.toLowerCase();
  const vowelCount = countVowels(word);
  let stressOrd = stressOrdinal ?? Math.max(0, vowelCount - 1);
  if (stressOrd < 0 || stressOrd >= vowelCount) stressOrd = Math.max(0, vowelCount - 1);

  // ординалы гласных, которые были буквой ё
  const yoOrdinals = new Set<number>();
  {
    let ord = 0;
    for (const ch of word) {
      if (VOWEL_LETTERS.includes(ch)) {
        if (ch === 'ё') yoOrdinals.add(ord);
        ord++;
      }
    }
  }

  const w = applyOrthography(word.replace(/ё/g, 'е'));
  const ph: number[] = [];
  let ord = 0;
  let stressIndex = -1;

  for (let i = 0; i < w.length; i++) {
    const ch = w[i];

    if (VOWEL_LETTERS.includes(ch)) {
      const prevCh = i > 0 ? w[i - 1] : '';
      const isIotated = IOTATED.includes(ch) || (ch === 'и' && (prevCh === 'ь' || prevCh === 'ъ'));
      if (isIotated && (i === 0 || VOWEL_LETTERS.includes(prevCh) || prevCh === 'ь' || prevCh === 'ъ')) {
        ph.push(PH.j);
      }
      const last = ph.length ? ph[ph.length - 1] : -1;
      const softPrev = last >= 0 && isConsonant(last) && isSoft(last);
      const stressed = ord === stressOrd;

      let vowel: number;
      if (stressed) {
        switch (ch) {
          case 'а': case 'я': vowel = PH.A; break;
          case 'о': vowel = PH.O; break;
          case 'е': vowel = yoOrdinals.has(ord) ? PH.O : PH.E; break;
          case 'у': case 'ю': vowel = PH.U; break;
          case 'ы': vowel = PH.Y; break;
          case 'э': vowel = PH.E; break;
          case 'и': vowel = softPrev ? PH.I : PH.Y; break;
          default: vowel = PH.A;
        }
        stressIndex = ph.length;
      } else {
        if (ch === 'у' || ch === 'ю') vowel = PH.u;
        else if (ch === 'ы') vowel = PH.y;
        else if (ch === 'и') vowel = softPrev ? PH.i : PH.y;
        else vowel = softPrev ? PH.i : PH.a;
      }
      ph.push(vowel);
      ord++;
      continue;
    }

    const hard = HARD_CONS[ch];
    if (hard !== undefined) {
      let soft = false;
      if (ALWAYS_SOFT.includes(ch)) soft = true;
      else if (ALWAYS_HARD.includes(ch)) soft = false;
      else {
        const next = w[i + 1] ?? '';
        soft = next === 'ь' || (next !== '' && SOFTENING.includes(next));
      }
      ph.push(soft ? SOFT_CONS[ch] : hard);
    }
    // ь, ъ и прочие символы пропускаем
  }

  if (stressIndex < 0) {
    // на всякий случай: первая гласная
    stressIndex = ph.findIndex(isStressedVowel);
    if (stressIndex < 0) stressIndex = 0;
  }

  const processed = postProcess(ph);
  // индекс ударной гласной не меняется: фонетические процессы затрагивают только согласные
  const onset = stressIndex > 0 && isConsonant(processed[stressIndex - 1]) ? processed[stressIndex - 1] : -1;
  const tailPhonemes = processed.slice(stressIndex);

  return {
    word,
    phonemes: processed,
    stressIndex,
    stressOrdinal: stressOrd,
    stressCharIndex: vowelCharIndex(word, stressOrd),
    tail: encodePhonemes(tailPhonemes),
    tailPhonemes,
    onset,
    syllables: vowelCount,
  };
}

function countVowels(word: string): number {
  let n = 0;
  for (const ch of word) if (VOWEL_LETTERS.includes(ch)) n++;
  return n;
}

/** Оглушение, ассимиляция по звонкости и стяжение долгих согласных. */
function postProcess(ph: number[]): number[] {
  const out = ph.slice();
  for (let i = out.length - 1; i >= 0; i--) {
    const p = out[i];
    if (!isObstruent(p)) continue;
    const next = i + 1 < out.length ? out[i + 1] : -1;
    if (next === -1) {
      if (isVoicedObstruent(p)) out[i] = VOICED_TO_VOICELESS[p];
      continue;
    }
    if (!isObstruent(next)) continue;
    if (isVoicelessObstruent(next)) {
      if (isVoicedObstruent(p)) out[i] = VOICED_TO_VOICELESS[p];
    } else if (isVoicedObstruent(next) && next !== PH.v && next !== PH.vj) {
      if (isVoicelessObstruent(p)) out[i] = VOICELESS_TO_VOICED[p];
    }
  }
  // стяжение одинаковых соседних согласных
  const collapsed: number[] = [];
  for (const p of out) {
    if (collapsed.length && collapsed[collapsed.length - 1] === p && isConsonant(p)) continue;
    collapsed.push(p);
  }
  return collapsed;
}

// ---------------------------------------------------------------------------
// Отображение (IPA-подобная запись)
// ---------------------------------------------------------------------------

const IPA: Record<number, string> = {
  [PH.A]: 'ˈa', [PH.O]: 'ˈo', [PH.E]: 'ˈe', [PH.I]: 'ˈi', [PH.U]: 'ˈu', [PH.Y]: 'ˈɨ',
  [PH.a]: 'ə', [PH.i]: 'ɪ', [PH.u]: 'u', [PH.y]: 'ɨ',
  [PH.b]: 'b', [PH.p]: 'p', [PH.v]: 'v', [PH.f]: 'f', [PH.g]: 'g', [PH.k]: 'k', [PH.d]: 'd',
  [PH.t]: 't', [PH.z]: 'z', [PH.s]: 's', [PH.m]: 'm', [PH.n]: 'n', [PH.l]: 'l', [PH.r]: 'r', [PH.x]: 'x',
  [PH.bj]: 'bʲ', [PH.pj]: 'pʲ', [PH.vj]: 'vʲ', [PH.fj]: 'fʲ', [PH.gj]: 'gʲ', [PH.kj]: 'kʲ', [PH.dj]: 'dʲ',
  [PH.tj]: 'tʲ', [PH.zj]: 'zʲ', [PH.sj]: 'sʲ', [PH.mj]: 'mʲ', [PH.nj]: 'nʲ', [PH.lj]: 'lʲ', [PH.rj]: 'rʲ', [PH.xj]: 'xʲ',
  [PH.c]: 't͡s', [PH.ch]: 't͡ɕ', [PH.sh]: 'ʂ', [PH.zh]: 'ʐ', [PH.sch]: 'ɕː', [PH.j]: 'j',
};

/** Читаемая фонетическая запись хвоста (или последовательности фонем). */
export function renderPhonemes(ph: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < ph.length; i++) s += IPA[ph[i]] ?? '?';
  return s;
}

/** Читаемая запись хвоста рифмы: [ˈofʲ] */
export function renderTail(tail: string): string {
  return renderPhonemes(decodeTail(tail));
}

/** Поставить знак ударения в слове (комбинируемый акут после ударной гласной). */
export function withStress(word: string, stressCharIndex: number): string {
  if (stressCharIndex < 0 || stressCharIndex >= word.length) return word;
  const ch = word[stressCharIndex];
  if (ch === 'ё' || ch === 'Ё') return word;
  return word.slice(0, stressCharIndex + 1) + '\u0301' + word.slice(stressCharIndex + 1);
}

/** Убрать все знаки ударения из слова. */
export function stripStress(word: string): string {
  return word.replace(/[\u0301\u00ad+]/g, '');
}
