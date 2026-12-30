/**
 * Формат компактного бинарного словаря рифм (RIFMA1).
 * Используется и сборщиком (scripts/build-dictionary.ts), и воркером в браузере.
 */

export const MAGIC = 'RIFMA1';
export const FORMAT_VERSION = 1;
export const HEADER_SIZE = 64;
export const LOOKUP_SIZE = 600_000;

/** Алфавит слов: 33 буквы, по 1 байту на букву. */
export const WORD_ALPHABET = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
export const LETTER_COUNT = WORD_ALPHABET.length; // 33

/** Буква «е» и «ё» при поиске считаются одной (ё нормализуется в е). */
export const LETTER_E = WORD_ALPHABET.indexOf('е');
export const LETTER_YO = WORD_ALPHABET.indexOf('ё');

const LETTER_TO_CODE = new Int16Array(0x500).fill(-1);
for (let i = 0; i < WORD_ALPHABET.length; i++) {
  LETTER_TO_CODE[WORD_ALPHABET.charCodeAt(i)] = i;
}
// заглавные буквы
for (let i = 0; i < WORD_ALPHABET.length; i++) {
  const upper = WORD_ALPHABET[i].toUpperCase().charCodeAt(0);
  if (upper < LETTER_TO_CODE.length) LETTER_TO_CODE[upper] = i;
}

export function letterCode(ch: string): number {
  const c = ch.charCodeAt(0);
  return c < LETTER_TO_CODE.length ? LETTER_TO_CODE[c] : -1;
}

/** Нормализованный код буквы для сравнения: ё → е. */
export function normalizedLetterCode(code: number): number {
  return code === LETTER_YO ? LETTER_E : code;
}

export function isCyrillicWord(word: string): boolean {
  return /^[а-яё]+$/.test(word);
}

// ---------------------------------------------------------------------------
// Заголовок
// ---------------------------------------------------------------------------

export interface DictHeader {
  wordCount: number;
  tailCount: number;
  lookupCount: number;
  tailCharsLen: number;
  /** Границы групп хвостов по ударной гласной: vowelStart[v]..vowelStart[v+1]. */
  vowelStart: number[];
}

export function writeHeader(view: DataView, h: DictHeader): void {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, HEADER_SIZE);
  for (let i = 0; i < MAGIC.length; i++) bytes[i] = MAGIC.charCodeAt(i);
  view.setUint16(6, FORMAT_VERSION, true);
  view.setUint32(8, h.wordCount, true);
  view.setUint32(12, h.tailCount, true);
  view.setUint32(16, h.lookupCount, true);
  view.setUint32(20, h.tailCharsLen, true);
  for (let i = 0; i < 7; i++) view.setUint32(24 + i * 4, h.vowelStart[i] ?? h.tailCount, true);
}

export function readHeader(view: DataView): DictHeader {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, HEADER_SIZE);
  let magic = '';
  for (let i = 0; i < MAGIC.length; i++) magic += String.fromCharCode(bytes[i]);
  if (magic !== MAGIC) throw new Error('Неповреждённый словарь не найден: неверный формат файла');
  const version = view.getUint16(6, true);
  if (version !== FORMAT_VERSION) throw new Error(`Неподдерживаемая версия словаря: ${version}`);
  const vowelStart: number[] = [];
  for (let i = 0; i < 7; i++) vowelStart.push(view.getUint32(24 + i * 4, true));
  return {
    wordCount: view.getUint32(8, true),
    tailCount: view.getUint32(12, true),
    lookupCount: view.getUint32(16, true),
    tailCharsLen: view.getUint32(20, true),
    vowelStart,
  };
}

// ---------------------------------------------------------------------------
// Разбор файла в браузере
// ---------------------------------------------------------------------------

export interface ParsedDictionary {
  header: DictHeader;
  tailChars: string;
  tailLens: Uint8Array;
  tailWordCounts: Uint32Array;
  wordBytes: Uint8Array;
  /** По 5 байт на слово: длина, позиция ударной гласной, опорный согласный (255 — нет), POS, частота. */
  wordMeta: Uint8Array;
  /** Ключи индекса ударений (написание без ударения, с ё или без — как в источнике). */
  lookupKeyBytes: Uint8Array;
  /** Канонические слова индекса ударений (с ё). */
  lookupCanonBytes: Uint8Array;
  /** По 3 байта на слово: длина ключа, длина канонического слова, порядковый номер ударной гласной. */
  lookupMeta: Uint8Array;
  tailCharOffsets: Uint32Array;
  tailWordStarts: Uint32Array;
  wordOffsets: Uint32Array;
  lookupKeyOffsets: Uint32Array;
  lookupCanonOffsets: Uint32Array;
}

export function parseDictionary(buffer: ArrayBuffer): ParsedDictionary {
  const view = new DataView(buffer);
  const header = readHeader(view);
  const { wordCount, tailCount, lookupCount, tailCharsLen } = header;

  let off = HEADER_SIZE;
  const tailChars = new TextDecoder('ascii').decode(new Uint8Array(buffer, off, tailCharsLen));
  off += tailCharsLen;

  const tailLens = new Uint8Array(buffer, off, tailCount);
  off += tailCount;

  // tailWordCounts: копируем в Uint32Array (выравнивание)
  const tailWordCounts = new Uint32Array(tailCount);
  for (let i = 0; i < tailCount; i++) tailWordCounts[i] = view.getUint32(off + i * 4, true);
  off += tailCount * 4;

  const tailCharOffsets = new Uint32Array(tailCount + 1);
  for (let i = 0; i < tailCount; i++) tailCharOffsets[i + 1] = tailCharOffsets[i] + tailLens[i];

  const tailWordStarts = new Uint32Array(tailCount + 1);
  for (let i = 0; i < tailCount; i++) tailWordStarts[i + 1] = tailWordStarts[i] + tailWordCounts[i];

  // Раскладка файла после заголовка:
  //   tailChars, tailLens, tailWordCounts, wordMeta, wordBytes,
  //   lookupMeta, lookupKeyBytes, lookupCanonBytes
  // Размеры блоков букв вычисляются как суммы длин из метаданных.
  const wordMeta = new Uint8Array(buffer, off, wordCount * 5);
  off += wordCount * 5;
  let wordsLen = 0;
  for (let i = 0; i < wordCount; i++) wordsLen += wordMeta[i * 5];
  const wordBytes = new Uint8Array(buffer, off, wordsLen);
  off += wordsLen;

  const lookupMeta = new Uint8Array(buffer, off, lookupCount * 3);
  off += lookupCount * 3;
  let lookupKeyLen = 0;
  let lookupCanonLen = 0;
  for (let i = 0; i < lookupCount; i++) {
    lookupKeyLen += lookupMeta[i * 3];
    lookupCanonLen += lookupMeta[i * 3 + 1];
  }
  const lookupKeyBytes = new Uint8Array(buffer, off, lookupKeyLen);
  off += lookupKeyLen;
  const lookupCanonBytes = new Uint8Array(buffer, off, lookupCanonLen);
  off += lookupCanonLen;

  const wordOffsets = new Uint32Array(wordCount + 1);
  for (let i = 0; i < wordCount; i++) wordOffsets[i + 1] = wordOffsets[i] + wordMeta[i * 5];

  const lookupKeyOffsets = new Uint32Array(lookupCount + 1);
  const lookupCanonOffsets = new Uint32Array(lookupCount + 1);
  for (let i = 0; i < lookupCount; i++) {
    lookupKeyOffsets[i + 1] = lookupKeyOffsets[i] + lookupMeta[i * 3];
    lookupCanonOffsets[i + 1] = lookupCanonOffsets[i] + lookupMeta[i * 3 + 1];
  }

  return {
    header,
    tailChars,
    tailLens,
    tailWordCounts,
    wordBytes,
    wordMeta,
    lookupKeyBytes,
    lookupCanonBytes,
    lookupMeta,
    tailCharOffsets,
    tailWordStarts,
    wordOffsets,
    lookupKeyOffsets,
    lookupCanonOffsets,
  };
}

export function decodeWord(dict: ParsedDictionary, wordId: number): string {
  const start = dict.wordOffsets[wordId];
  const end = dict.wordOffsets[wordId + 1];
  let s = '';
  for (let i = start; i < end; i++) s += WORD_ALPHABET[dict.wordBytes[i]];
  return s;
}

export function decodeLookupCanon(dict: ParsedDictionary, idx: number): string {
  const start = dict.lookupCanonOffsets[idx];
  const end = dict.lookupCanonOffsets[idx + 1];
  let s = '';
  for (let i = start; i < end; i++) s += WORD_ALPHABET[dict.lookupCanonBytes[i]];
  return s;
}

export function decodeLookupKey(dict: ParsedDictionary, idx: number): string {
  const start = dict.lookupKeyOffsets[idx];
  const end = dict.lookupKeyOffsets[idx + 1];
  let s = '';
  for (let i = start; i < end; i++) s += WORD_ALPHABET[dict.lookupKeyBytes[i]];
  return s;
}

// ---------------------------------------------------------------------------
// Части речи
// ---------------------------------------------------------------------------

export const POS_UNKNOWN = 0;
export const POS_LABELS: Record<number, string> = {
  0: '',
  1: 'сущ.',
  2: 'прил.',
  3: 'глаг.',
  4: 'инф.',
  5: 'нареч.',
  6: 'деепр.',
  7: 'числит.',
  8: 'мест.',
};

export const POS_MAP: Record<string, number> = {
  СУЩЕСТВИТЕЛЬНОЕ: 1,
  ПРИЛАГАТЕЛЬНОЕ: 2,
  ГЛАГОЛ: 3,
  ИНФИНИТИВ: 4,
  НАРЕЧИЕ: 5,
  ДЕЕПРИЧАСТИЕ: 6,
  ЧИСЛИТЕЛЬНОЕ: 7,
  NUM_WORD: 7,
  МЕСТОИМЕНИЕ: 8,
  МЕСТОИМ_СУЩ: 8,
};

/** Квантизация частоты в 0..255 (логарифмическая шкала). */
export function quantizeFreq(freq: number): number {
  if (freq <= 0) return 0;
  const max = Math.log10(60_000_000);
  const v = Math.round((Math.log10(freq + 1) / max) * 255);
  return Math.max(0, Math.min(255, v));
}

/** Обратное преобразование частоты из квантизованного значения (приблизительно). */
export function dequantizeFreq(q: number): number {
  if (q <= 0) return 0;
  return Math.pow(10, (q / 255) * Math.log10(60_000_000)) - 1;
}
