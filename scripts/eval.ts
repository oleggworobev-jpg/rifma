import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseDictionary } from '../src/lib/dict-format';
import { createStressEngine, transcribeQuery, transcribeFromInfo } from '../src/lib/engine';
import { searchRhymes, type SearchOptions } from '../src/lib/rhyme';

const gz = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'public', 'dict.bin.gz'));
const buf = zlib.gunzipSync(gz);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
const t0 = Date.now();
const dict = parseDictionary(ab);
const engine = createStressEngine(dict);
console.log(`Загрузка и разбор: ${Date.now() - t0} мс; слов ${dict.header.wordCount}, хвостов ${dict.header.tailCount}, индекс ${dict.header.lookupCount}`);

const baseOpts: SearchOptions = { minScore: 0.35, categories: 15, hideBanal: false, sort: 'sound', limit: 500 };

function run(input: string, manual: number | null, opts: Partial<SearchOptions>, show = 12, title = '') {
  const q = transcribeQuery(engine, input, manual);
  if (!q) { console.log(`\n### ${input}: не удалось разобрать`); return; }
  const t1 = performance.now();
  const res = searchRhymes(dict, transcribeFromInfo(engine, q), { ...baseOpts, ...opts });
  const ms = performance.now() - t1;
  console.log(`\n### ${title || input}${manual !== null ? ` [ударение ${manual}]` : ''} → ${q.display} [${q.tailPhonetic}] (${q.source}${q.inDictionary ? ', в словаре' : ', нет в индексе'}) — ${ms.toFixed(1)} мс`);
  console.log(`    счётчики: богатые ${res.counts.rich}, точные ${res.counts.exact}, приблиз. ${res.counts.approx}, ассонансы ${res.counts.assonance}; всего ${res.counts.total}; показано ${res.results.length}`);
  for (const r of res.results.slice(0, show)) {
    console.log(
      `    ${r.display.padEnd(22)} ${(r.score * 100).toFixed(0).padStart(3)}%  ${r.category.padEnd(9)} ${r.sameTail ? '=' : '~'} [${r.tailPhonetic}]  fresh=${r.freshness.toFixed(2)} ${r.banal ? 'BAN' : '   '} f=${r.freqScore} ${r.posLabel}${r.tailCount ? `  (хвост×${r.tailCount})` : ''}`,
    );
  }
}

const words = process.argv.slice(2);
const list = words.length ? words : ['любовь', 'осень', 'дорога', 'вдохновение', 'тишина', 'звёзды', 'солнце', 'сердце', 'друг', 'ночь', 'огонь', 'корона', 'поле', 'читать', 'учиться', 'ветер', 'память', 'пламя', 'берёза', 'счастье', 'одиночество', 'гуглить', 'елка', 'все', 'всё', 'счёт', 'ещё'];
for (const w of list) run(w, null, {}, 10);
run('замок', 0, {}, 8, 'за́мок');
run('замок', 1, {}, 8, 'замо́к');
run('любовь', null, { hideBanal: true }, 10, 'любовь без банального');
run('любовь', null, { sort: 'fresh' }, 15, 'любовь: свежие сначала');
run('осень', null, { categories: 8 }, 12, 'осень: только ассонансы');
run('осень', null, { categories: 4 }, 12, 'осень: только приблизительные');
run('вода', null, { categories: 4, sort: 'fresh' }, 12, 'вода: приблизительные, свежие');
run('дорога', null, { hideBanal: true, sort: 'fresh' }, 15, 'дорога: без банального, свежие');
