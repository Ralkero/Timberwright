import { describe, expect, test } from 'vitest';
import { formatAngle, formatLength, formatLengthExact, parseAngle, parseLength, rat, ratAdd, ratToNumber } from '../src/core/units/length';
import { LUMBER_SIZES, lookupLumber, stockLengthFor } from '../src/core/lumber/library';

const inches = (s: string) => { const r = parseLength(s); if (!r.ok) throw new Error(`${s}: ${r.error}`); return r.inches; };

describe('parsing imperial dimensions', () => {
  // expected values worked by hand: feet × 12 + inches + numerator / denominator
  test.each([
    ["12'", 144], ["12' 6\"", 150], ["12' 6-3/8\"", 150.375], ["12' 6 3/8\"", 150.375], ['150 3/8"', 150.375],
    ['150.375"', 150.375], ['1/2"', 0.5], ['3/16"', 0.1875], ['0.125"', 0.125], ['-2 1/4"', -2.25],
    ["12'-6 3/8\"", 150.375], ['12ft 6in', 150], ['10 ft', 120], ['7', 7], ['7.25', 7.25], ['  3 / 4 ', 0.75],
    ["0' 0\"", 0], ["-1' 6\"", -18], ['.5', 0.5], ["8' 3-5/8", 99.625], ['2 1/64"', 2.015625], ['11 15/16', 11.9375],
  ])('%s → %s in', (text, expected) => { expect(inches(text)).toBe(expected); });

  test('metric entries convert exactly at 25.4 mm per inch', () => {
    expect(inches('25.4mm')).toBe(1);
    expect(inches('2.54 cm')).toBe(1);
    expect(inches('1m')).toBeCloseTo(39.37007874015748, 12);
  });
  test('bare numbers can default to feet', () => {
    const r = parseLength('12', 'ft'); expect(r.ok && r.inches).toBe(144);
    const q = parseLength('6"', 'ft'); expect(q.ok && q.inches).toBe(6);
  });
  test.each(['', 'abc', "12' x", '1/0"', '3.5 1/2', '--4', "5' 6' 7"])('rejects "%s"', (text) => { expect(parseLength(text).ok).toBe(false); });
  test('entered fractions are held exactly as rationals', () => {
    const r = parseLength('1/3"'); if (!r.ok) throw new Error();
    expect(r.exact).toEqual({ n: 1, d: 3 });
    expect(ratToNumber(ratAdd(ratAdd(r.exact, r.exact), r.exact))).toBe(1);
    expect(rat(6, -8)).toEqual({ n: -3, d: 4 });
  });
});

describe('formatting', () => {
  test.each([
    [150.375, 16, "12' 6-3/8\""], [144, 16, "12' 0\""], [0.5, 16, '1/2"'], [0.1875, 16, '3/16"'], [-2.25, 16, '-2-1/4"'],
    [11.99, 16, "1' 0\""], [0, 16, '0"'], [0.01, 16, '0"'], [99.625, 16, "8' 3-5/8\""], [7.03125, 32, '7-1/32"'], [7.03125, 16, '7-1/16"'],
    [7.03125, 8, '7"'], [5.3, 2, '5-1/2"'], [5.3, 4, '5-1/4"'], [2.015625, 64, '2-1/64"'], [-18, 16, "-1' 6\""],
  ])('%s at 1/%s → %s', (value, precision, expected) => { expect(formatLength(value, { precision: precision as 16 })).toBe(expected); });
  test('inch-only, decimal and metric styles', () => {
    expect(formatLength(150.375, { style: 'in' })).toBe('150-3/8"');
    expect(formatLength(150.375, { precision: 'decimal' })).toBe("12' 6.375\"");
    expect(formatLength(150.375, { precision: 'decimal', style: 'in' })).toBe('150.375"');
    expect(formatLength(10, { style: 'mm' })).toBe('254.0 mm');
  });
  test('display precision never changes the stored value', () => {
    const value = inches('7 1/32"');
    for (const p of [2, 4, 8, 16, 32, 64] as const) formatLength(value, { precision: p });
    expect(value).toBe(7.03125);
  });
  test('formatted text parses back to the same value at every tape fraction', () => {
    for (let i = -400; i <= 4000; i += 7) { const x = i / 64; expect(inches(formatLength(x, { precision: 64 }))).toBe(x); expect(inches(formatLengthExact(x))).toBe(x); }
  });
  test('adding 1/16" ten thousand times accumulates no error', () => {
    let total = 0; for (let i = 0; i < 10000; i++) total += inches('1/16"');
    expect(total).toBe(625);
    let run = 0; for (let i = 0; i < 1000; i++) run += inches('16 3/32"'); // layout stepping
    expect(run).toBe(16093.75);
  });
  test('angles', () => {
    expect(parseAngle('22.5')).toEqual({ ok: true, degrees: 22.5 });
    expect(parseAngle('22 1/2°')).toEqual({ ok: true, degrees: 22.5 });
    expect(parseAngle('-45 deg')).toEqual({ ok: true, degrees: -45 });
    expect(parseAngle('x').ok).toBe(false);
    expect(formatAngle(22.5)).toBe('22.5°');
  });
});

describe('lumber library', () => {
  // dressed sizes from the American Softwood Lumber Standard (PS 20) tables
  test.each([['2x4', 1.5, 3.5], ['2x6', 1.5, 5.5], ['2x8', 1.5, 7.25], ['2x10', 1.5, 9.25], ['2x12', 1.5, 11.25], ['4x4', 3.5, 3.5], ['6x6', 5.5, 5.5], ['5/4x6', 1, 5.5], ['1x6', 0.75, 5.5]])(
    '%s is actually %s × %s', (nominal, t, w) => { const s = lookupLumber(nominal)!; expect([s.thickness, s.width]).toEqual([t, w]); });
  test('nominal is never the actual size', () => { for (const s of LUMBER_SIZES) { const [a, b] = s.nominal.split('x').map((x) => (x === '5/4' ? 1.25 : Number(x))); expect(s.thickness).toBeLessThan(a!); expect(s.width).toBeLessThan(b!); } });
  test('accepts × and spacing, and project overrides for measured stock', () => {
    expect(lookupLumber('2 × 10')!.width).toBe(9.25);
    expect(lookupLumber('2x10', { '2x10': { thickness: 1.5625, width: 9.375 } })!.width).toBe(9.375);
    expect(lookupLumber('3x17')).toBeUndefined();
  });
  test('suggested retail length', () => { expect(stockLengthFor(99.625)).toBe(120); expect(stockLengthFor(96)).toBe(96); expect(stockLengthFor(300)).toBeUndefined(); });
});
