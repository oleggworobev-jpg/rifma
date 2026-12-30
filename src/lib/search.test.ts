import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseDictionary, type ParsedDictionary } from './dict-format';
import { createStressEngine, lookupWord, lookupWordVariants, transcribeFromInfo, transcribeQuery, type StressEngine } from './engine';
import { CATEGORY_BIT, CATEGORY_ALL, scoreTails, searchRhymes, type SearchOptions } from './rhyme';

let dict: ParsedDictionary;
let engine: StressEngine;

const baseOptions: SearchOptions = {
  minScore: 0.35,
  categories: CATEGORY_ALL,
  hideBanal: false,
  sort: 'sound',
  limit: 500,
};

beforeAll(() => {
  const gz = fs.readFileSync(path.resolve(process.cwd(), 'public', 'dict.bin.gz'));
  const raw = zlib.gunzipSync(gz);
  const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  dict = parseDictionary(ab);
  engine = createStressEngine(dict);
});

function search(input: string, opts: Partial<SearchOptions> = {}, manual: number | null = null) {
  const q = transcribeQuery(engine, input, manual);
  if (!q) throw new Error(`Не удалось разобрать «${input}»`);
  const t = transcribeFromInfo(engine, q);
  return { q, ...searchRhymes(dict, t, { ...baseOptions, ...opts }) };
}

describe('словарь', () => {
  it('загружается и содержит большой объём слов', () => {
    expect(dict.header.wordCount).toBeGreaterThan(1_500_000);
    expect(dict.header.tailCount).toBeGreaterThan(100_000);
    expect(dict.header.lookupCount).toBeGreaterThan(100_000);
  });

  it('индекс ударений различает «все» и «всё», «звёзды» и «звезды»', () => {
    expect(lookupWord(dict, 'все')).toEqual({ word: 'все', stressOrdinal: 0 });
    expect(lookupWord(dict, 'всё')).toEqual({ word: 'всё', stressOrdinal: 0 });
    expect(lookupWord(dict, 'елка')?.word).toBe('ёлка');
    expect(lookupWord(dict, 'звёзды')?.word).toBe('звёзды');
    expect(lookupWord(dict, 'еще')?.word).toBe('ещё');

    const vse = transcribeQuery(engine, 'все')!;
    const vsyo = transcribeQuery(engine, 'всё')!;
    expect(vse.display).toBe('все́');
    expect(vsyo.display).toBe('всё');
    expect(vse.tailPhonetic).toBe('ˈe');
    expect(vsyo.tailPhonetic).toBe('ˈo');

    const zvyozdy = transcribeQuery(engine, 'звёзды')!;
    expect(zvyozdy.display).toBe('звёзды');
    expect(zvyozdy.tailPhonetic).toBe('ˈozdɨ');
  });

  it('ручное ударение в омографах', () => {
    const zamok = transcribeQuery(engine, 'замок')!;
    expect(zamok.display).toBe('за́мок');
    expect(zamok.tailPhonetic).toBe('ˈamək');
    const zamok2 = transcribeQuery(engine, 'замок', 1)!;
    expect(zamok2.display).toBe('замо́к');
    expect(zamok2.tailPhonetic).toBe('ˈok');
    const explicit = transcribeQuery(engine, 'зам+ок')!;
    expect(explicit.display).toBe('замо́к');
    expect(explicit.source).toBe('manual');
  });

  it('омографы: варианты ударения и правильные значения по умолчанию', () => {
    const zamok = lookupWordVariants(dict, 'замок')!;
    expect(zamok.variants.map((v) => v.stressOrdinal)).toEqual([0, 1]);
    const vq = transcribeQuery(engine, 'замок')!;
    expect(vq.variants.map((v) => v.display)).toEqual(['за́мок', 'замо́к']);

    const zvonit = transcribeQuery(engine, 'звонит')!;
    expect(zvonit.display).toBe('звони́т');
    expect(zvonit.variants.map((v) => v.display)).toEqual(['зво́нит', 'звони́т']);
    expect(transcribeQuery(engine, 'договор')!.display).toBe('догово́р');
    expect(transcribeQuery(engine, 'уже')!.display).toBe('уже́');

    const vorona = transcribeQuery(engine, 'ворона')!;
    expect(vorona.variants.map((v) => v.display)).toEqual(['во́рона', 'воро́на']);
    // «воро́на» (птица) рифмуется с «коро́на»
    const crow = transcribeQuery(engine, 'ворона', 1)!;
    expect(crow.display).toBe('воро́на');
    const { results } = search('ворона', {}, 1);
    const korona = results.find((r) => r.word === 'корона')!;
    expect(korona.category).toBe('rich');
  });

  it('редкие слова из индекса и омограф «вина»', () => {
    const q = transcribeQuery(engine, 'просинь')!;
    expect(q.display).toBe('про́синь');
    expect(q.source).toBe('dictionary');
    expect(q.tailPhonetic).toBe('ˈosʲɪnʲ');
    const vina = transcribeQuery(engine, 'вина')!;
    expect(vina.variants.map((v) => v.display)).toEqual(['ви́на', 'вина́']);
    // «вина́» рифмуется с «луна́»
    const lunar = transcribeQuery(engine, 'луна')!;
    const wine = transcribeQuery(engine, 'вина', 1, 'вина')!;
    expect(wine.display).toBe('вина́');
    expect(scoreTails(lunar.tail, wine.tail)).toBeCloseTo(1, 5);
  });

  it('слово вне индекса получает ударение по аналогии', () => {
    const q = transcribeQuery(engine, 'гуглить')!;
    expect(q.source).toBe('guess');
    expect(q.word).toBe('гуглить');
    expect(q.syllables).toBe(2);
    // для слова вне словаря можно перебрать любую гласную
    expect(q.variants.length).toBe(2);
  });
});

describe('поиск рифм', () => {
  it('любовь: точные рифмы, богатые идут первыми, само слово исключено', () => {
    const { results } = search('любовь');
    const words = results.map((r) => r.word);
    expect(words).not.toContain('любовь');
    expect(words).toContain('кровь');
    expect(words).toContain('вновь');
    expect(words).toContain('морковь');
    expect(results[0].category).toBe('rich');
    expect(results[0].word).toBe('нелюбовь');
    const krov = results.find((r) => r.word === 'кровь')!;
    expect(krov.score).toBeCloseTo(1, 5);
    expect(krov.category).toBe('exact');
  });

  it('звёзды: ё сохраняется, богатые рифмы и приблизительные гнёзда', () => {
    const { results } = search('звёзды');
    const words = results.map((r) => r.word);
    expect(words).not.toContain('звёзды');
    expect(words).not.toContain('зве́зды');
    const kino = results.find((r) => r.word === 'кинозвёзды')!;
    expect(kino.category).toBe('rich');
    const gnezda = results.find((r) => r.word === 'гнёзда')!;
    expect(gnezda.category).toBe('approx');
    expect(gnezda.score).toBeGreaterThan(0.94);
    expect(gnezda.score).toBeLessThan(0.99);
  });

  it('корона: ворона (воро́на) — богатая, законы — приблизительная', () => {
    const { results } = search('корона');
    const vorona = results.find((r) => r.word === 'ворона')!;
    expect(vorona.category).toBe('rich');
    expect(vorona.display).toBe('воро́на');
    const zakony = results.find((r) => r.word === 'законы')!;
    expect(zakony.category).toBe('approx');
    expect(zakony.score).toBeGreaterThan(0.85);
  });

  it('фильтр по категориям', () => {
    const approx = search('корона', { categories: CATEGORY_BIT.approx });
    expect(approx.results.length).toBeGreaterThan(10);
    expect(approx.results.every((r) => r.category === 'approx')).toBe(true);
    expect(approx.results.some((r) => r.word === 'законы')).toBe(true);

    const rich = search('корона', { categories: CATEGORY_BIT.rich });
    expect(rich.results.every((r) => r.category === 'rich')).toBe(true);
    expect(rich.results.some((r) => r.word === 'ворона')).toBe(true);
  });

  it('ассонансы: весь диапазон от близких до одной ударной гласной', () => {
    const { results } = search('осень', { categories: CATEGORY_BIT.assonance });
    expect(results.length).toBeGreaterThan(100);
    expect(results.every((r) => r.category === 'assonance')).toBe(true);
    const scores = results.map((r) => r.score);
    expect(Math.max(...scores)).toBeLessThan(0.5);
    expect(Math.min(...scores)).toBeLessThan(0.38);
    expect(Math.max(...scores)).toBeGreaterThan(0.45);
  });

  it('«скрыть банальное» убирает суффиксные рифмы', () => {
    const all = search('читать');
    const fresh = search('читать', { hideBanal: true });
    expect(all.results.some((r) => r.word === 'мечтать')).toBe(true);
    expect(fresh.results.some((r) => r.word === 'мечтать')).toBe(false);
    expect(fresh.results.every((r) => !r.banal)).toBe(true);
    expect(fresh.results.length).toBeGreaterThan(20);
  });

  it('сортировка «свежие сначала» отличается от «по звучанию»', () => {
    const sound = search('дорога');
    const fresh = search('дорога', { sort: 'fresh' });
    expect(sound.results[0].word).not.toBe(fresh.results[0].word);
    const topFresh = fresh.results.slice(0, 20).reduce((s, r) => s + r.freshness, 0) / 20;
    const topSound = sound.results.slice(0, 20).reduce((s, r) => s + r.freshness, 0) / 20;
    expect(topFresh).toBeGreaterThan(topSound);
  });

  it('счётчики категорий согласованы', () => {
    const { counts } = search('любовь');
    expect(counts.total).toBe(counts.rich + counts.exact + counts.approx + counts.assonance);
    expect(counts.rich).toBeGreaterThan(0);
    expect(counts.exact).toBeGreaterThan(10);
    expect(counts.assonance).toBeGreaterThan(1000);
  });
});
