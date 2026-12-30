import { describe, expect, it } from 'vitest';
import {
  PH,
  transcribeWord,
  renderTail,
  withStress,
  vowelOrdinalAt,
  vowelCharIndex,
} from './phonetics';
import { parseInput } from './engine';

/** Транскрипция по записи со знаком ^ перед ударной гласной. */
function tr(accented: string) {
  const caret = accented.indexOf('^');
  const word = accented.replace('^', '');
  const ord = vowelOrdinalAt(word, caret);
  return transcribeWord(word, ord);
}

function tail(accented: string): string {
  return renderTail(tr(accented).tail);
}

describe('фонетическая транскрипция', () => {
  it('простые хвосты рифм', () => {
    expect(tail('люб^овь')).toBe('ˈofʲ');
    expect(tail('кр^овь')).toBe('ˈofʲ');
    expect(tail('морк^овь')).toBe('ˈofʲ');
    expect(tail('бр^овь')).toBe('ˈofʲ');
    expect(tail('кор^она')).toBe('ˈonə');
    expect(tail('вор^она')).toBe('ˈonə');
    expect(tail('чит^ать')).toBe('ˈatʲ');
    expect(tail('мечт^ать')).toBe('ˈatʲ');
  });

  it('опорный согласный', () => {
    expect(tr('люб^овь').onset).toBe(PH.b);
    expect(tr('кр^овь').onset).toBe(PH.r);
    expect(tr('др^уг').onset).toBe(PH.r);
    expect(tr('вдр^уг').onset).toBe(PH.r);
    expect(tr('^осень').onset).toBe(-1);
  });

  it('непроизносимые согласные', () => {
    expect(tail('с^олнце')).toBe('ˈont͡sə');
    expect(tail('с^ердце')).toBe('ˈert͡sə');
    expect(tail('п^ерце')).toBe('ˈert͡sə');
    expect(tail('пр^аздник')).toBe('ˈaznʲɪk');
    expect(tail('п^оздно')).toBe('ˈoznə');
    expect(tail('ч^увство')).toBe('ˈustvə');
    expect(tail('л^естница')).toBe('ˈesnʲɪt͡sə');
  });

  it('-тся/-ться, -ого/-его, что/чтобы, -чн-', () => {
    expect(tail('уч^иться')).toBe('ˈit͡sə');
    expect(tail('нр^авится')).toBe('ˈavʲɪt͡sə');
    expect(tail('пт^ица')).toBe('ˈit͡sə');
    expect(tail('ег^о')).toBe('ˈo');
    expect(tail('ничег^о')).toBe('ˈo');
    expect(tail('всег^о')).toBe('ˈo');
    expect(tail('мн^ого')).toBe('ˈogə');
    expect(tail('стр^ого')).toBe('ˈogə');
    expect(tail('чт^о')).toBe('ˈo');
    expect(tail('чт^обы')).toBe('ˈobɨ');
    expect(tail('кон^ечно')).toBe('ˈeʂnə');
    expect(tail('ск^учно')).toBe('ˈuʂnə');
    expect(tail('сег^одня')).toBe('ˈodnʲɪ');
  });

  it('ё, редукция и оглушение', () => {
    expect(tail('зв^ёзды')).toBe('ˈozdɨ');
    expect(tail('гн^ёзда')).toBe('ˈozdə');
    expect(tail('бер^ёза')).toBe('ˈozə');
    expect(tail('мор^озы')).toBe('ˈozɨ');
    expect(tail('п^оле')).toBe('ˈolʲɪ');
    expect(tail('в^оля')).toBe('ˈolʲɪ');
    expect(tail('др^уг')).toBe('ˈuk');
    expect(tail('д^ождь')).toBe('ˈoʂtʲ');
    expect(tail('в^ождь')).toBe('ˈoʂtʲ');
    expect(tail('л^ёгкий')).toBe('ˈoxkʲɪj');
    expect(tail('м^ягкий')).toBe('ˈaxkʲɪj');
    expect(tail('б^ог')).toBe('ˈox');
    expect(tail('сн^ег')).toBe('ˈek');
  });

  it('стяжения и аффрикаты', () => {
    expect(tail('сч^астье')).toBe('ˈastʲjɪ');
    expect(tail('нен^астье')).toBe('ˈastʲjɪ');
    expect(tail('д^етский')).toBe('ˈet͡skʲɪj');
    expect(tail('л^ётчик')).toBe('ˈot͡ɕɪk');
    expect(tail('дв^адцать')).toBe('ˈat͡sətʲ');
    expect(tail('мужч^ина')).toBe('ˈinə');
    expect(tail('изв^озчик')).toBe('ˈoɕːɪk');
  });

  it('ударение и знаки', () => {
    const t = tr('зам^ок');
    expect(withStress(t.word, t.stressCharIndex)).toBe('замо́к');
    expect(vowelCharIndex('замок', 1)).toBe(3);
    expect(withStress('ёлка', 0)).toBe('ёлка');
  });

  it('разбор пользовательского ввода', () => {
    expect(parseInput('замок')).toEqual({ word: 'замок', explicitOrdinal: null });
    expect(parseInput('зам+ок')).toEqual({ word: 'замок', explicitOrdinal: 1 });
    expect(parseInput('замо́к')).toEqual({ word: 'замок', explicitOrdinal: 1 });
    expect(parseInput('люблю тебя')).toEqual({ word: 'тебя', explicitOrdinal: null });
    expect(parseInput('   ')).toEqual({ word: '', explicitOrdinal: null });
  });
});
