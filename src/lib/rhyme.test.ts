import { describe, expect, it } from 'vitest';
import { transcribeWord, vowelOrdinalAt } from './phonetics';
import { phoneticScore, categoryOf, computeFreshness, SCORE, scoreTails } from './rhyme';

function tr(accented: string) {
  const caret = accented.indexOf('^');
  const word = accented.replace('^', '');
  const ord = vowelOrdinalAt(word, caret);
  return transcribeWord(word, ord);
}

function score(a: string, b: string): number {
  return phoneticScore(tr(a).tailPhonemes, tr(b).tailPhonemes);
}

describe('фонетическая оценка рифм', () => {
  it('точные и богатые рифмы', () => {
    expect(score('люб^овь', 'кр^овь')).toBeCloseTo(1, 5);
    expect(score('кор^она', 'вор^она')).toBeCloseTo(1, 5);
    expect(score('др^уг', 'вдр^уг')).toBeCloseTo(1, 5);
    expect(score('зв^ёзды', 'кинозв^ёзды')).toBeCloseTo(1, 5);
    expect(score('п^оле', 'в^оля')).toBeCloseTo(1, 5);
    expect(score('^осень', 'пр^осинь')).toBeCloseTo(1, 5);
  });

  it('категории: богатая, точная, приблизительная, ассонанс', () => {
    const l = tr('люб^овь');
    const k = tr('кр^овь');
    const b = tr('бр^овь');
    const nl = tr('нелюб^овь');
    expect(categoryOf(score('люб^овь', 'кр^овь'), l.onset, k.onset)).toBe('exact');
    expect(categoryOf(score('люб^овь', 'нелюб^овь'), l.onset, nl.onset)).toBe('rich');
    expect(categoryOf(score('люб^овь', 'бр^овь'), l.onset, b.onset)).toBe('exact');
    expect(categoryOf(score('^осень', 'спр^осим'), tr('^осень').onset, tr('спр^осим').onset)).toBe('approx');
    expect(categoryOf(score('кор^она', 'кор^ова'), tr('кор^она').onset, tr('кор^ова').onset)).toBe('approx');
    expect(categoryOf(score('вод^а', 'п^алка'), tr('вод^а').onset, tr('п^алка').onset)).toBe('assonance');
  });

  it('приблизительные рифмы имеют промежуточную оценку', () => {
    const ветерВечер = score('в^етер', 'в^ечер');
    expect(ветерВечер).toBeGreaterThan(0.7);
    expect(ветерВечер).toBeLessThan(0.9);
    const осеньСпросим = score('^осень', 'спр^осим');
    expect(осеньСпросим).toBeGreaterThan(0.8);
    expect(осеньСпросим).toBeLessThan(SCORE.exact);
    const звёздыГнёзда = score('зв^ёзды', 'гн^ёзда');
    expect(звёздыГнёзда).toBeGreaterThan(0.9);
    expect(звёздыГнёзда).toBeLessThan(SCORE.exact);
    const берёзаМорозы = score('бер^ёза', 'мор^озы');
    expect(берёзаМорозы).toBeGreaterThan(0.85);
    expect(берёзаМорозы).toBeLessThan(SCORE.exact);
    const коронаКорова = score('кор^она', 'кор^ова');
    expect(коронаКорова).toBeGreaterThan(SCORE.approx);
    expect(коронаКорова).toBeLessThan(0.7);
  });

  it('ассонанс — только ударная гласная', () => {
    expect(score('вод^а', 'п^алка')).toBeCloseTo(SCORE.base, 5);
    expect(score('кор^она', 'окн^о')).toBeCloseTo(SCORE.base, 5);
    expect(score('люб^овь', '^озеро')).toBeCloseTo(SCORE.base, 5);
    // разные ударные гласные не рифмуются вовсе
    expect(score('люб^овь', 'в^етер')).toBe(0);
    expect(score('^осень', 'в^етер')).toBe(0);
  });

  it('ассонансы упорядочены по близости', () => {
    const к = tr('кор^она').tailPhonemes;
    const близкий = phoneticScore(к, tr('кор^ова').tailPhonemes);
    const средний = phoneticScore(к, tr('к^омната').tailPhonemes);
    const далёкий = phoneticScore(к, tr('^озеро').tailPhonemes);
    const только = phoneticScore(к, tr('окн^о').tailPhonemes);
    expect(близкий).toBeGreaterThan(средний);
    expect(средний).toBeGreaterThan(далёкий);
    expect(далёкий).toBeGreaterThan(только);
    expect(только).toBeCloseTo(SCORE.base, 5);
  });

  it('свежесть и банальность', () => {
    const banal = computeFreshness(1, 6000, 1, false, 160);
    expect(banal.banal).toBe(true);
    expect(banal.freshness).toBeLessThan(0.3);

    const fresh = computeFreshness(1, 5, 4, true, 40);
    expect(fresh.banal).toBe(false);
    expect(fresh.freshness).toBeGreaterThan(0.8);

    const open = computeFreshness(1, 13000, 0, false, 100);
    expect(open.banal).toBe(false);
  });

  it('scoreTails работает по закодированным хвостам', () => {
    const a = tr('кор^она').tail;
    const b = tr('вор^она').tail;
    expect(scoreTails(a, b)).toBeCloseTo(1, 5);
  });
});
