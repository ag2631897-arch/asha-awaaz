import { describe, expect, it } from 'vitest';
import { tokenize } from '../src/core/parser/normalise';
import { collapseNumbers, toEnglishWords, toHindiWords } from '../src/core/parser/numbers';
import { findDate, nextDayOfMonth } from '../src/core/parser/dates';

const nums = (s: string) => collapseNumbers(tokenize(s)).map((t) => t.num ?? t.ord ?? t.t);

describe('Hindi & Hinglish number parsing (FR-12, TC-02)', () => {
  it('parses Devanagari and Roman 0-99 words and compounds', () => {
    expect(nums('pandrah')).toEqual([15]);
    expect(nums('पचानवे')).toEqual([95]);
    expect(nums('ek sau pachas')).toEqual([150]);
    expect(nums('एक सौ चालीस')).toEqual([140]);
    expect(nums('do hazaar paanch sau')).toEqual([2500]);
  });

  it('parses Hindi fractions dedh/dhai/sava/paune', () => {
    expect(nums('dedh sau')).toEqual([150]);
    expect(nums('डेढ़ सौ')).toEqual([150]);
    expect(nums('dhai sau')).toEqual([250]);
    expect(nums('ढाई सौ')).toEqual([250]);
    expect(nums('sava sau')).toEqual([125]);
    expect(nums('paune do sau')).toEqual([175]);
  });

  it('parses ordinals, spoken decimals and Indian-English spoken numbers', () => {
    expect(collapseNumbers(tokenize('saatvaan mahina'))[0].ord).toBe(7);
    expect(collapseNumbers(tokenize('सातवाँ महीना'))[0].ord).toBe(7);
    expect(collapseNumbers(tokenize('7वां महीना'))[0].ord).toBe(7);
    expect(nums('one forty')).toEqual([140]);
    expect(nums('BP 150/95')).toEqual(['bp', 150, 'by', 95]);
    expect(nums('तीन पॉइंट एक')).toEqual([3.1]);
    expect(nums('अड़तीस दशमलव पांच')).toEqual([38.5]);
    expect(nums('BP 150 भाई 95')).toEqual(['bp', 150, 'by', 95]);
  });

  it('converts digits back to whole spoken words (never digit-by-digit)', () => {
    expect(toHindiWords(150)).toBe('एक सौ पचास');
    expect(toHindiWords(95)).toBe('पचानवे');
    expect(toHindiWords(15)).toBe('पंद्रह');
    expect(toEnglishWords(150)).toBe('one hundred fifty');
    expect(toEnglishWords(95)).toBe('ninety five');
  });

  it('recognises Whisper Hindi & Roman phonetic variants of ordinals (chautha/चोथा/cahutha) without misclassifying chhota', () => {
    for (const phrase of ['chautha mahina', 'cahutha mahina', 'chotha mahina', 'चौथा महीना', 'चोथा महीना', 'चौता महीना', 'चौथे महीने']) {
      const toks = collapseNumbers(tokenize(phrase));
      expect(toks[0]?.ord).toBe(4);
    }
    // "छोटा" (young child) must NEVER be confused with "छठा" (6th)
    expect(collapseNumbers(tokenize('छोटा बच्चा'))[0]?.ord).toBeUndefined();
    expect(collapseNumbers(tokenize('chhota bachcha'))[0]?.ord).toBeUndefined();
  });
});

describe('Date resolution (FR-13)', () => {
  const TODAY = '2026-11-27';

  it('resolves N tarikh to next upcoming occurrence', () => {
    expect(nextDayOfMonth(TODAY, 29)).toBe('2026-11-29');
    expect(nextDayOfMonth(TODAY, 15)).toBe('2026-12-15');
    expect(nextDayOfMonth('2026-11-15', 15)).toBe('2026-11-15');
  });

  it('resolves kal, parso, N din baad, agle hafte and month names', () => {
    expect(findDate(collapseNumbers(tokenize('15 tarikh')), TODAY, 0, 2, true)?.date).toBe('2026-12-15');
    expect(findDate(collapseNumbers(tokenize('kal')), TODAY, 0, 1, true)?.date).toBe('2026-11-28');
    expect(findDate(collapseNumbers(tokenize('parso')), TODAY, 0, 1, true)?.date).toBe('2026-11-29');
    expect(findDate(collapseNumbers(tokenize('7 din baad')), TODAY, 0, 3, false)?.date).toBe('2026-12-04');
    expect(findDate(collapseNumbers(tokenize('agle hafte')), TODAY, 0, 2, false)?.date).toBe('2026-12-04');
    expect(findDate(collapseNumbers(tokenize('10 december')), TODAY, 0, 2, false)?.date).toBe('2026-12-10');
  });
});
