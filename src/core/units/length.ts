/**
 * Imperial construction measurement library.
 *
 * Model unit: the INCH, stored as float64. Every dyadic fraction of an inch (n/2, n/4 … n/64 and finer)
 * is exactly representable in float64, so sums of tape-measure fractions accumulate with zero error.
 * Entered values are parsed through an exact rational so that nothing is rounded on the way in.
 * Display precision only affects formatting — never the stored value.
 */
export interface Rational { n: number; d: number }

const gcd = (a: number, b: number): number => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a || 1; };
export function rat(n: number, d = 1): Rational {
  if (d === 0) throw new Error('Zero denominator');
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
export const ratAdd = (a: Rational, b: Rational): Rational => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const ratMul = (a: Rational, b: Rational): Rational => rat(a.n * b.n, a.d * b.d);
export const ratToNumber = (a: Rational): number => a.n / a.d;

function decimalToRat(s: string): Rational {
  const [w, f = ''] = s.split('.');
  const d = 10 ** f.length;
  return rat(Number(w || '0') * d + Number(f || '0'), d);
}

export type ParseResult = { ok: true; inches: number; exact: Rational } | { ok: false; error: string };
export const MM_PER_INCH = 25.4;

const NUM = String.raw`\d+(?:\.\d+)?|\.\d+`;
const RE_METRIC = new RegExp(String.raw`^(${NUM})\s*(mm|cm|m)$`);
const RE_FEET = new RegExp(String.raw`^(${NUM})\s*'\s*-?\s*`);
const RE_INCHES = new RegExp(String.raw`^(?:(${NUM})(?:\s*[- ]\s*(\d+)\s*/\s*(\d+))?|(\d+)\s*/\s*(\d+))\s*"?$`);

/**
 * Parse a carpenter's dimension. Accepts: 12'  12' 6"  12' 6-3/8"  12'-6 3/8"  150 3/8"  150.375"  1/2"  3/16"
 * 0.125"  -2 1/4"  10ft 2in  305mm  2.5m.  A bare number is inches (or feet if `bareUnit` = 'ft').
 */
export function parseLength(input: string, bareUnit: 'in' | 'ft' | 'mm' = 'in'): ParseResult {
  let s = input.trim().toLowerCase()
    .replace(/[\u2032\u2019\u2018]/g, "'").replace(/[\u2033\u201d\u201c]|''/g, '"')
    .replace(/(feet|foot|ft\.?)(?![a-z])/g, "'").replace(/(inches|inch|in\.?)(?![a-z])/g, '"')
    .replace(/\s+/g, ' ').trim();
  if (!s) return { ok: false, error: 'Enter a measurement, for example 12\' 6-3/8"' };
  let sign = 1;
  if (s[0] === '-' || s[0] === '+') { if (s[0] === '-') sign = -1; s = s.slice(1).trim(); }
  if (!s) return { ok: false, error: 'Enter a number after the sign, for example -6 1/2' };

  const metric = RE_METRIC.exec(s);
  if (metric) {
    const scale = metric[2] === 'mm' ? rat(10, 254) : metric[2] === 'cm' ? rat(100, 254) : rat(10000, 254);
    const exact = ratMul(ratMul(decimalToRat(metric[1]!), scale), rat(sign));
    return { ok: true, inches: ratToNumber(exact), exact };
  }

  let total = rat(0);
  let sawFeet = false;
  const feet = RE_FEET.exec(s);
  if (feet) {
    total = ratMul(decimalToRat(feet[1]!), rat(12));
    s = s.slice(feet[0].length).trim();
    sawFeet = true;
  }
  if (s) {
    const m = RE_INCHES.exec(s);
    if (!m) return { ok: false, error: `Could not read "${input.trim()}". Try 12' 6-3/8" or 150.375"` };
    let inches: Rational;
    if (m[4] !== undefined) {
      if (Number(m[5]) === 0) return { ok: false, error: 'A fraction cannot be divided by zero' };
      inches = rat(Number(m[4]), Number(m[5]));
    } else {
      inches = decimalToRat(m[1]!);
      if (m[2] !== undefined) {
        if (Number(m[3]) === 0) return { ok: false, error: 'A fraction cannot be divided by zero' };
        if (m[1]!.includes('.')) return { ok: false, error: 'Use either a decimal or a fraction, not both' };
        inches = ratAdd(inches, rat(Number(m[2]), Number(m[3])));
      }
    }
    const hasInchMark = /"$/.test(s);
    if (!sawFeet && !hasInchMark && bareUnit !== 'in') {
      inches = bareUnit === 'ft' ? ratMul(inches, rat(12)) : ratMul(inches, rat(10, 254));
    }
    total = ratAdd(total, inches);
  }
  const exact = ratMul(total, rat(sign));
  return { ok: true, inches: ratToNumber(exact), exact };
}

export type Precision = 2 | 4 | 8 | 16 | 32 | 64 | 'decimal';
export interface FormatOptions {
  precision?: Precision;
  /** 'ft-in' → 12' 6-3/8"   'in' → 150-3/8"   'mm' → 3820 mm */
  style?: 'ft-in' | 'in' | 'mm';
  decimals?: number;
}

/** Format inches for display. Rounds ONLY the displayed text to the chosen precision. */
export function formatLength(inches: number, opts: FormatOptions = {}): string {
  const precision = opts.precision ?? 16;
  const style = opts.style ?? 'ft-in';
  if (!Number.isFinite(inches)) return '—';
  if (style === 'mm') return `${(inches * MM_PER_INCH).toFixed(opts.decimals ?? 1)} mm`;
  const neg = inches < 0;
  const a = Math.abs(inches);
  if (precision === 'decimal') {
    const dec = opts.decimals ?? 3;
    if (style === 'in') return `${neg && a.toFixed(dec) !== (0).toFixed(dec) ? '-' : ''}${a.toFixed(dec)}"`;
    let ft = Math.floor(a / 12);
    let inch = Number((a - ft * 12).toFixed(dec));
    if (inch >= 12) { ft += 1; inch = 0; }
    const body = ft > 0 ? `${ft}' ${inch.toFixed(dec)}"` : `${inch.toFixed(dec)}"`;
    return (neg && (ft > 0 || inch > 0) ? '-' : '') + body;
  }
  const units = Math.round(a * precision); // total count of 1/precision inch
  if (units === 0) return '0"';
  const perFoot = 12 * precision;
  const ft = style === 'ft-in' ? Math.floor(units / perFoot) : 0;
  const rem = units - ft * perFoot;
  const whole = Math.floor(rem / precision);
  let num = rem - whole * precision;
  let den: number = precision;
  if (num > 0) { const g = gcd(num, den); num /= g; den /= g; }
  const inchText = num === 0 ? `${whole}"` : whole === 0 && ft === 0 ? `${num}/${den}"` : `${whole}-${num}/${den}"`;
  const body = ft > 0 ? `${ft}' ${inchText}` : inchText;
  return (neg ? '-' : '') + body;
}

/** Text that round-trips exactly through parseLength (used in input boxes so editing never silently rounds). */
export function formatLengthExact(inches: number): string {
  for (const p of [16, 64, 1024] as const) {
    if (Math.abs(inches * p - Math.round(inches * p)) < 1e-9) return formatLength(inches, { precision: p as Precision, style: 'ft-in' });
  }
  return `${Number(inches.toFixed(6))}"`;
}

export function parseAngle(input: string): { ok: true; degrees: number } | { ok: false; error: string } {
  const s = input.trim().replace(/°|deg(rees)?/gi, '').trim();
  const m = /^([+-])?\s*(?:(\d+(?:\.\d+)?|\.\d+)(?:\s+(\d+)\s*\/\s*(\d+))?|(\d+)\s*\/\s*(\d+))$/.exec(s);
  if (!m) return { ok: false, error: 'Enter an angle in degrees, for example 22.5' };
  let val = m[5] !== undefined ? Number(m[5]) / Number(m[6]) : Number(m[2]) + (m[3] !== undefined ? Number(m[3]) / Number(m[4]) : 0);
  if (!Number.isFinite(val)) return { ok: false, error: 'Invalid angle' };
  if (m[1] === '-') val = -val;
  return { ok: true, degrees: val };
}
export function formatAngle(deg: number, decimals = 2): string {
  const r = Number(deg.toFixed(decimals));
  return `${Object.is(r, -0) ? 0 : r}°`;
}
export const inchesToMm = (i: number) => i * MM_PER_INCH;
export const mmToInches = (mm: number) => mm / MM_PER_INCH;
