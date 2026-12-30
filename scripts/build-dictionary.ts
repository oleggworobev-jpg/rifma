/**
 * Сборка компактного словаря рифм.
 *
 * Источники:
 *  - data/raw/russian_accents_full.json — словоформы с ударением и буквой ё
 *    (Supertonic Dictionaries / RUAccent, MIT; на основе словаря Зализняка);
 *  - data/raw/term2freq.dat — частотный словарь словоформ с частями речи
 *    (NLP_Datasets Козиева, CC0).
 *
 * Результат: public/dict.bin.gz (сжатый формат RIFMA1, см. src/lib/dict-format.ts).
 *
 * Запуск: npx tsx scripts/build-dictionary.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { transcribeWord, vowelOrdinalAt } from '../src/lib/phonetics';
import {
  HEADER_SIZE,
  LETTER_COUNT,
  LOOKUP_SIZE,
  POS_MAP,
  POS_UNKNOWN,
  quantizeFreq,
  writeHeader,
  letterCode,
  type DictHeader,
} from '../src/lib/dict-format';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw');
const OUT_DIR = path.join(ROOT, 'public');

/** Слова, где вариант из списка омографов стоит поставить ударением по умолчанию (порядковый номер гласной). */
const STRESS_OVERRIDES: Record<string, number> = {
  // «уже», «потом», «ворона»: чаще встречается вариант с ударением на последней/второй гласной
  уже: 1, потом: 1, ворона: 1, вороны: 1, вороне: 1, ворону: 1, воронам: 1, воронами: 1, воронах: 1,
  звонит: 1, звонишь: 1, звоним: 1, звоните: 1, звонят: 1, звоню: 1, звонил: 1, звонила: 1, звонили: 1,
  позвонит: 2, позвонишь: 2, позвоним: 2, позвоните: 2, позвонят: 2, позвоню: 2, позвонил: 2, позвонила: 2, позвонили: 2,
  перезвонит: 3, перезвонишь: 3, перезвоним: 3, перезвоните: 3, перезвонят: 3,
  дозвонится: 2, дозвонишься: 2, дозвонятся: 2, созвонимся: 2, созвонитесь: 2, обзвонит: 2, прозвонит: 2, прозвонил: 2,
  договор: 2, договора: 2, договору: 2, договором: 2, договоре: 2, договоры: 2, договоров: 2, договорам: 2, договорами: 2, договорах: 2,
  баловать: 2, балую: 1, балуешь: 1, балует: 1, балуем: 1, балуете: 1, балуют: 1, баловал: 2, баловала: 2, избаловать: 3,
  облегчить: 2, облегчит: 2, облегчим: 2, облегчите: 2, облегчат: 2, углубить: 2, углубит: 2, усугубить: 3, усугубит: 3,
  каталог: 2, каталога: 2, каталогу: 2, каталогом: 2, каталоге: 2, каталоги: 2, каталогов: 2,
  квартал: 1, квартала: 1, кварталу: 1, кварталом: 1, квартале: 1, кварталы: 1, кварталов: 1,
  жалюзи: 2, щавель: 1, щавеля: 1, эксперт: 1, эксперта: 1, эксперты: 1, экспертов: 1,
  партер: 1, документ: 2, документа: 2, документы: 2, документов: 2, инструмент: 2, инструменты: 2,
  магазин: 2, магазина: 2, магазины: 2, портфель: 1, портфеля: 1, процент: 1, процента: 1, проценты: 1,
  арбуз: 1, арбуза: 1, алфавит: 2, апостроф: 2, цемент: 1, километр: 2, сантиметр: 1, дециметр: 1, центнер: 0,
  шасси: 1, средства: 0, средств: 0, торты: 0, тортов: 0, шарфы: 0, банты: 0, краны: 0, лекторы: 0,
  новостей: 2, сироты: 1, похоронах: 3, таможня: 1, одновременно: 2, обеспечение: 2, сосредоточение: 3,
  гражданство: 1, дефис: 1, корысть: 1, созыв: 1, факсимиле: 1, ходатайство: 1,
};

const MAX_WORD_LEN = 24;
const ALWAYS_INCLUDE_LEN = 11;
const MIN_WORD_LEN = 3;

/** Заведомо нелитературные / ошибочные написания, которые попадают в словарь ударений. */
const BLOCKLIST = new Set([
  'любофь', 'любофью', 'любоф', 'любофный', 'любофная', 'любофное',
  'щястье', 'щястья', 'счастьи', 'сщастья', 'сщастье', 'ищо', 'ещо', 'исчо', 'есчо',
]);
const BAD_PATTERNS = ['щя', 'щю', 'жы', 'шы', 'чя', 'чю'];

// ---------------------------------------------------------------------------
// Частоты и части речи
// ---------------------------------------------------------------------------

interface FreqInfo {
  freq: number;
  pos: number;
  posFreq: number;
}

function loadFrequencies(): Map<string, FreqInfo> {
  const map = new Map<string, FreqInfo>();
  const text = fs.readFileSync(path.join(RAW, 'term2freq.dat'), 'utf8');
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end).trim();
    start = end + 1;
    if (!line) continue;
    const p1 = line.indexOf('\t');
    if (p1 < 0) continue;
    const p2 = line.indexOf('\t', p1 + 1);
    if (p2 < 0) continue;
    const word = line.slice(0, p1).toLowerCase().replace(/ё/g, 'е');
    const posName = line.slice(p1 + 1, p2);
    const freq = parseInt(line.slice(p2 + 1), 10) || 0;
    if (freq <= 0 || !/^[а-я]+$/.test(word)) continue;
    const pos = POS_MAP[posName] ?? POS_UNKNOWN;
    const cur = map.get(word);
    if (cur) {
      cur.freq += freq;
      if (pos !== POS_UNKNOWN && (cur.pos === POS_UNKNOWN || freq > cur.posFreq)) {
        cur.pos = pos;
        cur.posFreq = freq;
      }
    } else {
      map.set(word, { freq, pos, posFreq: freq });
    }
  }
  return map;
}

// ---------------------------------------------------------------------------
// Разбор акцентированной словоформы
// ---------------------------------------------------------------------------

const VOWEL_SET = new Set('аеёиоуыэюя');

interface ParsedForm {
  word: string;
  stressIndex: number;
}

function parseAccented(raw: string): ParsedForm | null {
  let word = '';
  let stressIndex = -1;
  for (const ch of raw) {
    if (ch === '\u0301') {
      if (stressIndex < 0) stressIndex = word.length - 1;
    } else if (ch === '\u00ad' || ch === '\u200b') {
      // пропускаем мягкий перенос и zero-width
    } else {
      word += ch;
    }
  }
  word = word.toLowerCase();
  if (!/^[а-яё]+$/.test(word)) return null;
  if (stressIndex < 0) {
    // ударение может быть выражено только буквой ё
    const yo = word.lastIndexOf('ё');
    stressIndex = yo >= 0 ? yo : -1;
  }
  if (stressIndex < 0 || stressIndex >= word.length || !VOWEL_SET.has(word[stressIndex])) {
    const idx = Math.min(Math.max(stressIndex, 0), word.length - 1);
    let found = -1;
    for (let d = 0; d < word.length && found < 0; d++) {
      if (idx - d >= 0 && VOWEL_SET.has(word[idx - d])) found = idx - d;
      else if (idx + d < word.length && VOWEL_SET.has(word[idx + d])) found = idx + d;
    }
    if (found < 0) return null;
    stressIndex = found;
  }
  return { word, stressIndex };
}

/** Числовой ключ для сортировки строк в порядке алфавита словаря (а, б, в, …, е, ё, ж, …). */
function codeSortKey(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = letterCode(s[i]);
    out += String.fromCharCode(c < 0 ? 0xffff : c);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Основная сборка
// ---------------------------------------------------------------------------

function main(): void {
  const tStart = Date.now();
  console.log('Загрузка частотного словаря…');
  const freqs = loadFrequencies();
  console.log(`  слов с частотой: ${freqs.size.toLocaleString('ru-RU')} (${((Date.now() - tStart) / 1000).toFixed(1)} с)`);

  console.log('Загрузка словаря ударений…');
  const rawJson = JSON.parse(
    fs.readFileSync(path.join(RAW, 'russian_accents_full.json'), 'utf8'),
  ) as Record<string, string>;
  console.log(`  записей: ${Object.keys(rawJson).length.toLocaleString('ru-RU')} (${((Date.now() - tStart) / 1000).toFixed(1)} с)`);

  // --- Отбор словоформ ------------------------------------------------------
  const seen = new Map<string, number>();
  const words: string[] = [];
  const stressIdxArr: number[] = [];
  const onsetArr: number[] = [];
  const freqArr: number[] = [];
  const posArr: number[] = [];
  const tailIdMap = new Map<string, number>();
  const tailStrings: string[] = [];
  const tailVowel: number[] = [];
  const tailWords: number[][] = [];

  // пары «ключ → слово» для индекса ударений (только слова с частотой > 0)
  const lookupPairKeys: string[] = [];
  const lookupPairWordIds: number[] = [];
  // написание слова с ё для каждого ключа (для восстановления ё в вариантах ударения)
  const keyToCanon = new Map<string, string>();

  let skippedNonCyr = 0;
  let skippedLong = 0;
  let skippedShort = 0;
  let skippedRareLong = 0;
  let duplicates = 0;
  let stressMismatch = 0;
  let noStress = 0;
  let keyMismatch = 0;
  let skippedBad = 0;

  for (const rawKey in rawJson) {
    const rawValue = rawJson[rawKey];
    const parsed = parseAccented(rawValue);
    if (!parsed) {
      skippedNonCyr++;
      continue;
    }
    const { word, stressIndex } = parsed;
    const len = word.length;
    if (len < MIN_WORD_LEN) {
      skippedShort++;
      continue;
    }
    if (len > MAX_WORD_LEN) {
      skippedLong++;
      continue;
    }
    if (BLOCKLIST.has(word) || BAD_PATTERNS.some((p) => word.includes(p))) {
      skippedBad++;
      continue;
    }
    const f = freqs.get(word.replace(/ё/g, 'е'));
    const freq = f?.freq ?? 0;
    const pos = f?.pos ?? POS_UNKNOWN;
    if (len > ALWAYS_INCLUDE_LEN && freq <= 0) {
      skippedRareLong++;
      continue;
    }

    const canonKey = `${word}|${stressIndex}`;
    let wordId = seen.get(canonKey);
    if (wordId === undefined) {
      const ord = vowelOrdinalAt(word, stressIndex);
      const t = transcribeWord(word, ord);
      if (t.stressCharIndex !== stressIndex) stressMismatch++;
      if (t.tail.length === 0) {
        noStress++;
        continue;
      }
      wordId = words.length;
      seen.set(canonKey, wordId);
      words.push(word);
      stressIdxArr.push(t.stressCharIndex);
      onsetArr.push(t.onset < 0 ? 255 : t.onset);
      freqArr.push(freq);
      posArr.push(pos);

      let tailId = tailIdMap.get(t.tail);
      if (tailId === undefined) {
        tailId = tailStrings.length;
        tailIdMap.set(t.tail, tailId);
        tailStrings.push(t.tail);
        tailVowel.push(t.tailPhonemes[0]);
        tailWords.push([]);
      }
      tailWords[tailId].push(wordId);
    } else {
      duplicates++;
    }

    // ключ для индекса ударений — написание без ударения (с ё или без, как в источнике)
    const key = rawKey.toLowerCase();
    if (/^[а-яё]+$/.test(key) && key.length === word.length) {
      if (!keyToCanon.has(key)) keyToCanon.set(key, word);
      if (freq > 0) {
        lookupPairKeys.push(key);
        lookupPairWordIds.push(wordId);
      }
    } else if (freq > 0 && /^[а-яё]+$/.test(key)) {
      keyMismatch++;
    }
  }

  // --- Варианты ударения для омографов (ruaccent omographs.json) -------------
  const omoRaw = JSON.parse(
    zlib.gunzipSync(fs.readFileSync(path.join(RAW, 'omographs.json.gz'))).toString('utf8'),
  ) as Record<string, string[]>;
  let omoAdded = 0;
  let omoTotal = 0;
  for (const omoKey in omoRaw) {
    const key = omoKey.toLowerCase();
    if (!/^[а-яё]+$/.test(key)) continue;
    const len = key.length;
    if (len < MIN_WORD_LEN || len > MAX_WORD_LEN) continue;
    if (BLOCKLIST.has(key) || BAD_PATTERNS.some((p) => key.includes(p))) continue;
    const base = keyToCanon.get(key) ?? key;
    const canonicalBase = base.length === len ? base : key;
    const f = freqs.get(key.replace(/ё/g, 'е'));
    const freq = f?.freq ?? 0;
    const pos = f?.pos ?? POS_UNKNOWN;
    if (len > ALWAYS_INCLUDE_LEN && freq <= 0) continue;

    for (const variant of omoRaw[omoKey]) {
      const plus = variant.indexOf('+');
      if (plus < 0) continue;
      // после удаления «+» ударная гласная встаёт на его место
      const si = plus;
      if (si < 0 || si >= len) continue;
      omoTotal++;
      const canonKey = `${canonicalBase}|${si}`;
      let wordId = seen.get(canonKey);
      if (wordId === undefined) {
        const ord = vowelOrdinalAt(canonicalBase, si);
        const t = transcribeWord(canonicalBase, ord);
        if (t.stressCharIndex !== si || t.tail.length === 0) continue;
        wordId = words.length;
        seen.set(canonKey, wordId);
        words.push(canonicalBase);
        stressIdxArr.push(t.stressCharIndex);
        onsetArr.push(t.onset < 0 ? 255 : t.onset);
        freqArr.push(freq);
        posArr.push(pos);

        let tailId = tailIdMap.get(t.tail);
        if (tailId === undefined) {
          tailId = tailStrings.length;
          tailIdMap.set(t.tail, tailId);
          tailStrings.push(t.tail);
          tailVowel.push(t.tailPhonemes[0]);
          tailWords.push([]);
        }
        tailWords[tailId].push(wordId);
        omoAdded++;
      }
      if (freq > 0) {
        lookupPairKeys.push(key);
        lookupPairWordIds.push(wordId);
      }
    }
  }

  console.log(
    `  омографов: обработано вариантов ${omoTotal.toLocaleString('ru-RU')}, добавлено новых словоформ ${omoAdded.toLocaleString('ru-RU')}`,
  );
  console.log(
    `  отобрано словоформ: ${words.length.toLocaleString('ru-RU')}; пропущено: не-кириллица ${skippedNonCyr}, короткие ${skippedShort}, длинные ${skippedLong}, редкие длинные ${skippedRareLong}, дубли ${duplicates}, нелитературные ${skippedBad}; расхождений ударения: ${stressMismatch}, без гласной: ${noStress}, ключей с иной длиной: ${keyMismatch}`,
  );
  console.log(`  уникальных хвостов: ${tailStrings.length.toLocaleString('ru-RU')} (${((Date.now() - tStart) / 1000).toFixed(1)} с)`);
  seen.clear();
  freqs.clear();

  // --- Сортировка слов внутри хвостов ---------------------------------------
  for (const ids of tailWords) {
    ids.sort((a, b) => {
      const fa = freqArr[a];
      const fb = freqArr[b];
      if (fa !== fb) return fb - fa;
      const la = words[a].length;
      const lb = words[b].length;
      if (la !== lb) return la - lb;
      return words[a] < words[b] ? -1 : words[a] > words[b] ? 1 : 0;
    });
  }

  // --- Порядок хвостов: по ударной гласной, внутри — по строке хвоста --------
  const tailOrder = tailStrings.map((_, i) => i);
  tailOrder.sort((a, b) => {
    if (tailVowel[a] !== tailVowel[b]) return tailVowel[a] - tailVowel[b];
    return tailStrings[a] < tailStrings[b] ? -1 : tailStrings[a] > tailStrings[b] ? 1 : 0;
  });

  const vowelStart = new Array<number>(7).fill(tailStrings.length);
  {
    let ti = 0;
    for (let v = 0; v < 6; v++) {
      vowelStart[v] = ti;
      while (ti < tailOrder.length && tailVowel[tailOrder[ti]] === v) ti++;
    }
    vowelStart[6] = tailOrder.length;
  }

  // --- Подготовка блоков -----------------------------------------------------
  const tailCount = tailOrder.length;
  let tailChars = '';
  const tailLens = new Uint8Array(tailCount);
  const tailWordCounts = new Uint32Array(tailCount);

  for (let i = 0; i < tailCount; i++) {
    const old = tailOrder[i];
    const tail = tailStrings[old];
    tailChars += tail;
    tailLens[i] = tail.length;
    tailWordCounts[i] = tailWords[old].length;
  }

  const wordCount = words.length;
  let totalWordChars = 0;
  for (const w of words) totalWordChars += w.length;

  const wordMeta = new Uint8Array(wordCount * 5);
  const wordBytes = new Uint8Array(totalWordChars);
  const freqScoreArr = new Uint8Array(wordCount);
  for (let i = 0; i < wordCount; i++) freqScoreArr[i] = quantizeFreq(freqArr[i]);

  let wordCursor = 0;
  let wIndex = 0;
  for (let i = 0; i < tailCount; i++) {
    const old = tailOrder[i];
    for (const wid of tailWords[old]) {
      const w = words[wid];
      const len = w.length;
      for (let c = 0; c < len; c++) {
        const code = letterCode(w[c]);
        if (code < 0 || code >= LETTER_COUNT) throw new Error(`Неподдерживаемая буква в слове: ${w}`);
        wordBytes[wordCursor + c] = code;
      }
      const m = wIndex * 5;
      wordMeta[m] = len;
      wordMeta[m + 1] = stressIdxArr[wid];
      wordMeta[m + 2] = onsetArr[wid];
      wordMeta[m + 3] = posArr[wid];
      wordMeta[m + 4] = freqScoreArr[wid];
      wordCursor += len;
      wIndex++;
    }
  }

  // --- Индекс для поиска ударения (топ частотных слов + варианты омографов) ---
  // 1. Топ-LOOKUP_SIZE слов по частоте среди тех, у кого есть частотный ключ.
  const candidateIds = new Set<number>(lookupPairWordIds);
  const topIds = [...candidateIds]
    .sort((a, b) => {
      if (freqArr[a] !== freqArr[b]) return freqArr[b] - freqArr[a];
      return words[a] < words[b] ? -1 : words[a] > words[b] ? 1 : 0;
    })
    .slice(0, LOOKUP_SIZE);
  const topSet = new Set<number>(topIds);

  // 2. Ключ → список словоформ: первая — основное ударение, следующие — варианты омографов.
  const keyEntries = new Map<string, number[]>();
  const seenKeyWord = new Set<string>();
  const addKeyEntry = (key: string, wid: number): void => {
    if (!topSet.has(wid)) return;
    const k = `${key}|${wid}`;
    if (seenKeyWord.has(k)) return;
    seenKeyWord.add(k);
    const arr = keyEntries.get(key);
    if (arr) arr.push(wid);
    else keyEntries.set(key, [wid]);
  };
  for (let i = 0; i < lookupPairKeys.length; i++) addKeyEntry(lookupPairKeys[i], lookupPairWordIds[i]);

  // 3. Для слов из списка исключений ставим предпочтительный вариант первым.
  for (const [key, arr] of keyEntries) {
    const ov = STRESS_OVERRIDES[key];
    if (ov === undefined) continue;
    const idx = arr.findIndex((wid) => vowelOrdinalAt(words[wid], stressIdxArr[wid]) === ov);
    if (idx > 0) {
      const [chosen] = arr.splice(idx, 1);
      arr.unshift(chosen);
    }
  }

  // 4. Сортируем ключи в порядке алфавита словаря (внутри ключа порядок сохраняется).
  const lookupKeysFinal = [...keyEntries.keys()];
  const sortKeyCache = new Map<string, string>();
  for (const k of lookupKeysFinal) sortKeyCache.set(k, codeSortKey(k));
  lookupKeysFinal.sort((a, b) => {
    const ka = sortKeyCache.get(a)!;
    const kb = sortKeyCache.get(b)!;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  sortKeyCache.clear();

  const lookupKeyList: string[] = [];
  const lookupWordList: number[] = [];
  for (const key of lookupKeysFinal) {
    for (const wid of keyEntries.get(key)!) {
      lookupKeyList.push(key);
      lookupWordList.push(wid);
    }
  }
  keyEntries.clear();

  const lookupCount = lookupKeyList.length;
  const lookupMeta = new Uint8Array(lookupCount * 3);
  let lookupKeyLen = 0;
  let lookupCanonLen = 0;
  for (let i = 0; i < lookupCount; i++) {
    lookupKeyLen += lookupKeyList[i].length;
    lookupCanonLen += words[lookupWordList[i]].length;
  }
  const lookupKeyBytes = new Uint8Array(lookupKeyLen);
  const lookupCanonBytes = new Uint8Array(lookupCanonLen);
  {
    let kc = 0;
    let cc = 0;
    for (let i = 0; i < lookupCount; i++) {
      const key = lookupKeyList[i];
      const wid = lookupWordList[i];
      const w = words[wid];
      for (let c = 0; c < key.length; c++) lookupKeyBytes[kc + c] = letterCode(key[c]);
      for (let c = 0; c < w.length; c++) lookupCanonBytes[cc + c] = letterCode(w[c]);
      lookupMeta[i * 3] = key.length;
      lookupMeta[i * 3 + 1] = w.length;
      lookupMeta[i * 3 + 2] = vowelOrdinalAt(w, stressIdxArr[wid]);
      kc += key.length;
      cc += w.length;
    }
  }

  // --- Запись файла ----------------------------------------------------------
  const header: DictHeader = {
    wordCount,
    tailCount,
    lookupCount,
    tailCharsLen: tailChars.length,
    vowelStart,
  };
  const totalSize =
    HEADER_SIZE +
    tailChars.length +
    tailCount +
    tailCount * 4 +
    wordMeta.length +
    wordBytes.length +
    lookupMeta.length +
    lookupKeyBytes.length +
    lookupCanonBytes.length;

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  writeHeader(view, header);
  let off = HEADER_SIZE;

  for (let i = 0; i < tailChars.length; i++) bytes[off + i] = tailChars.charCodeAt(i);
  off += tailChars.length;

  bytes.set(tailLens, off);
  off += tailCount;

  for (let i = 0; i < tailCount; i++) view.setUint32(off + i * 4, tailWordCounts[i], true);
  off += tailCount * 4;

  bytes.set(wordMeta, off);
  off += wordMeta.length;
  bytes.set(wordBytes, off);
  off += wordBytes.length;
  bytes.set(lookupMeta, off);
  off += lookupMeta.length;
  bytes.set(lookupKeyBytes, off);
  off += lookupKeyBytes.length;
  bytes.set(lookupCanonBytes, off);
  off += lookupCanonBytes.length;
  if (off !== totalSize) throw new Error(`Несовпадение размера: ${off} != ${totalSize}`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tGzip = Date.now();
  const gz = zlib.gzipSync(Buffer.from(buffer), { level: 9 });
  fs.writeFileSync(path.join(OUT_DIR, 'dict.bin.gz'), gz);
  // на всякий случай убираем несжатый файл, если он остался от старой сборки
  fs.rmSync(path.join(OUT_DIR, 'dict.bin'), { force: true });

  const info = {
    builtAt: new Date().toISOString(),
    file: 'dict.bin.gz',
    words: wordCount,
    tails: tailCount,
    lookup: lookupCount,
    rawBytes: totalSize,
    gzipBytes: gz.length,
    sources: [
      'Supertonic Dictionaries / RUAccent (MIT; словарь Зализняка) — ударения и ё',
      'RUAccent omographs.json (MIT) — варианты ударения омографов',
      'NLP_Datasets Н. Козиева (CC0) — частоты и части речи',
    ],
  };
  fs.writeFileSync(path.join(OUT_DIR, 'dict-info.json'), JSON.stringify(info, null, 2));

  console.log('\nГотово:');
  console.log(`  слов: ${wordCount.toLocaleString('ru-RU')}`);
  console.log(`  хвостов: ${tailCount.toLocaleString('ru-RU')}`);
  console.log(`  индекс ударений: ${lookupCount.toLocaleString('ru-RU')}`);
  console.log(`  сырой размер: ${(totalSize / 1024 / 1024).toFixed(2)} МБ`);
  console.log(`  public/dict.bin.gz: ${(gz.length / 1024 / 1024).toFixed(2)} МБ (сжатие ${((Date.now() - tGzip) / 1000).toFixed(1)} с)`);
  console.log(`  всего времени: ${((Date.now() - tStart) / 1000).toFixed(1)} с`);

  // немного статистики по хвостам
  const stats = tailOrder
    .map((old) => ({ tail: tailStrings[old], count: tailWords[old].length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  console.log('\nСамые частые хвосты:');
  for (const s of stats) console.log(`  ${String(s.count).padStart(6)}  ${s.tail}`);
}

main();
