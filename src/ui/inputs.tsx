import { useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { FieldLabel, useEntryReport, whyProps } from '../assist/ui';
import { formatLength, formatLengthExact, parseAngle, parseLength } from '../core/units/length';
import type { Vec3 } from '../core/math';
import { useApp } from '../state/store';

/** Format a length with the project's display precision. */
export function useFmt(): (inches: number) => string {
  const st = useApp((s) => s.project.settings);
  return (x) => formatLength(x, { precision: st.displayPrecision, style: st.lengthStyle });
}

export function Field({ label, children, wide }: { label?: string; children: ReactNode; wide?: boolean }) {
  return <FieldLabel.Provider value={label ?? ''}><div className={`field${wide || !label ? ' wide' : ''}`}>{label && <label>{label}</label>}{children}</div></FieldLabel.Provider>;
}

interface BoxProps<T> {
  value: T; onCommit: (v: T) => void; id?: string; placeholder?: string; title?: string;
  /** Why this box cannot be changed just now. It stays readable and reachable, and gives this reason. */
  why?: string | null;
  /** Name used in messages when it is not the field's own caption. */
  name?: string;
}

function ParsedInput<T>({ value, onCommit, id, why, placeholder, title, name, show, parse }: BoxProps<T> & { show: (v: T) => string; parse: (s: string) => { ok: true; value: T } | { ok: false; error: string } }) {
  const [text, setText] = useState(show(value));
  const [err, setErr] = useState('');
  const auto = useId(), dom = id ?? auto;
  const caption = useContext(FieldLabel);
  useEntryReport(dom, name ?? (caption || 'highlighted'), why ? '' : err);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setText(show(value)); setErr(''); }, [value]);
  const commit = () => {
    if (why) return;
    const r = parse(text);
    if (!r.ok) { setErr(r.error); return; }
    setErr('');
    if (r.value !== value) onCommit(r.value); else setText(show(value));
  };
  // typed but not yet taken: a small mark in the box says the Enter key (or leaving the box) will do it
  const dirty = !why && !err && text !== show(value);
  return (
    <>
      <input type="text" id={dom} data-testid={id} className={err ? 'bad' : dirty ? 'dirty' : ''} value={text} readOnly={!!why} {...whyProps(why)} aria-invalid={!!err || undefined} aria-errormessage={err ? `${dom}-err` : undefined} placeholder={placeholder} title={title ?? err}
        onChange={(e) => { setText(e.target.value); if (err && parse(e.target.value).ok) setErr(''); /* put right: stop objecting at once */ }} onBlur={commit} spellCheck={false} autoComplete="off"
        onKeyDown={(e) => { if (e.key === 'Enter') { commit(); (e.target as HTMLInputElement).select(); } if (e.key === 'Escape') { setText(show(value)); setErr(''); } e.stopPropagation(); }} />
      {err && <span className="err" role="alert" id={`${dom}-err`}>{err}</span>}
    </>
  );
}

/** Accepts carpenter's entries such as 12' 6-3/8", 150 3/8, 1/2", 305mm. Shows the exact stored value. */
export function LengthInput(p: BoxProps<number> & { min?: number }) {
  return <ParsedInput {...p} show={(x) => formatLengthExact(x)} parse={(s) => {
    const r = parseLength(s);
    if (!r.ok) return r;
    if (p.min !== undefined && r.inches < p.min) return { ok: false, error: p.min > 0 ? 'Enter a length greater than zero.' : `Enter a length of ${p.min}" or more.` };
    return { ok: true, value: r.inches };
  }} />;
}
/** Optional length: empty text means "not set". */
export function OptLengthInput(p: BoxProps<number | null>) {
  return <ParsedInput {...p} show={(x) => (x === null ? '' : formatLengthExact(x))} parse={(s) => {
    if (!s.trim()) return { ok: true, value: null };
    const r = parseLength(s); return r.ok ? { ok: true, value: r.inches } : r;
  }} />;
}
export function AngleInput(p: BoxProps<number> & { limit?: number }) {
  return <ParsedInput {...p} show={(x) => `${Number(x.toFixed(4))}°`} parse={(s) => {
    const r = parseAngle(s);
    if (!r.ok) return r;
    if (p.limit !== undefined && Math.abs(r.degrees) >= p.limit) return { ok: false, error: `Enter an angle between -${p.limit}° and ${p.limit}°.${p.limit > 89 ? ' 0° is a square cut; 45° is a standard miter.' : ''}` };
    return { ok: true, value: r.degrees };
  }} />;
}
export function CountInput(p: BoxProps<number> & { min?: number; max?: number }) {
  return <ParsedInput {...p} show={(x) => String(x)} parse={(s) => {
    const lo = p.min ?? 1, hi = p.max ?? 2000, t = s.trim().replace(/,/g, '');
    if (!t) return { ok: false, error: `Enter a whole number, for example ${Math.min(hi, Math.max(lo, 8))}.` };
    const n = Number(t);
    if (!Number.isFinite(n)) return { ok: false, error: `“${s.trim()}” is not a number. Enter a whole number, for example ${Math.min(hi, Math.max(lo, 8))}.` };
    if (!Number.isInteger(n)) return { ok: false, error: `This box needs a whole number. Enter ${Math.min(hi, Math.max(lo, Math.floor(n)))} instead of ${t}.` };
    if (n < lo || n > hi) return { ok: false, error: hi - lo > 1900 ? (n < lo ? `Enter ${lo} or more.` : `Enter ${hi.toLocaleString('en-US')} or less.`) : `Enter a number from ${lo} to ${hi}.` };
    return { ok: true, value: n };
  }} />;
}
export function TextInput({ value, onCommit, id, placeholder, why }: BoxProps<string>) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <input type="text" id={id} data-testid={id} value={text} readOnly={!!why} {...whyProps(why)} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={() => !why && text !== value && onCommit(text)}
    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); e.stopPropagation(); }} />;
}
export function Select<T extends string>({ value, onChange, options, id, why }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; id?: string; why?: string | null }) {
  // a list that cannot be changed stays reachable by keyboard, so its reason can be read; it just does not open
  const hold = why ? { onMouseDown: (e: { preventDefault: () => void; currentTarget: HTMLElement }) => { e.preventDefault(); e.currentTarget.focus(); }, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key !== 'Tab') e.preventDefault(); } } : {};
  return <select id={id} data-testid={id} value={value} {...whyProps(why)} {...hold} onChange={(e) => { if (!why) onChange(e.target.value as T); }}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
}
/** Three length boxes: left-right, front-back, height. */
export function VecInput({ value, onCommit, idPrefix, why }: { value: Vec3; onCommit: (v: Vec3) => void; idPrefix?: string; why?: string | null }) {
  const set = (i: number, x: number) => { const n: Vec3 = [...value]; n[i] = x; onCommit(n); };
  return <div className="vec">{[0, 1, 2].map((i) => <LengthInput key={i} id={idPrefix ? `${idPrefix}-${'xyz'[i]}` : undefined} value={value[i]!} why={why} name={['left / right', 'front / back', 'height'][i]!} onCommit={(x) => set(i, x)} title={['Left ↔ right (X)', 'Front ↔ back (Y)', 'Height (Z)'][i]} />)}</div>;
}
export function Toggle({ on, onChange, children, id, title, why }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; id?: string; title?: string; why?: string | null }) {
  return <button type="button" className="btn small" data-testid={id} aria-pressed={on} title={title} {...whyProps(why)} onClick={() => { if (!why) onChange(!on); }}>{children}</button>;
}
