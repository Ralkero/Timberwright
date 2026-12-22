import { useEffect, useState, type ReactNode } from 'react';
import { formatLength, formatLengthExact, parseAngle, parseLength } from '../core/units/length';
import type { Vec3 } from '../core/math';
import { useApp } from '../state/store';

/** Format a length with the project's display precision. */
export function useFmt(): (inches: number) => string {
  const st = useApp((s) => s.project.settings);
  return (x) => formatLength(x, { precision: st.displayPrecision, style: st.lengthStyle });
}

export function Field({ label, children, wide }: { label?: string; children: ReactNode; wide?: boolean }) {
  return <div className={`field${wide || !label ? ' wide' : ''}`}>{label && <label>{label}</label>}{children}</div>;
}

interface BoxProps<T> { value: T; onCommit: (v: T) => void; id?: string; disabled?: boolean; placeholder?: string; title?: string }

function ParsedInput<T>({ value, onCommit, id, disabled, placeholder, title, show, parse }: BoxProps<T> & { show: (v: T) => string; parse: (s: string) => { ok: true; value: T } | { ok: false; error: string } }) {
  const [text, setText] = useState(show(value));
  const [err, setErr] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setText(show(value)); setErr(''); }, [value]);
  const commit = () => {
    const r = parse(text);
    if (!r.ok) { setErr(r.error); return; }
    setErr('');
    if (r.value !== value) onCommit(r.value); else setText(show(value));
  };
  return (
    <>
      <input type="text" id={id} data-testid={id} className={err ? 'bad' : ''} value={text} disabled={disabled} placeholder={placeholder} title={title ?? err}
        onChange={(e) => setText(e.target.value)} onBlur={commit} spellCheck={false} autoComplete="off"
        onKeyDown={(e) => { if (e.key === 'Enter') { commit(); (e.target as HTMLInputElement).select(); } if (e.key === 'Escape') { setText(show(value)); setErr(''); } e.stopPropagation(); }} />
      {err && <span className="err" role="alert">{err}</span>}
    </>
  );
}

/** Accepts carpenter's entries such as 12' 6-3/8", 150 3/8, 1/2", 305mm. Shows the exact stored value. */
export function LengthInput(p: BoxProps<number> & { min?: number }) {
  return <ParsedInput {...p} show={(x) => formatLengthExact(x)} parse={(s) => {
    const r = parseLength(s);
    if (!r.ok) return r;
    if (p.min !== undefined && r.inches < p.min) return { ok: false, error: p.min > 0 ? 'Must be greater than zero' : `Must be at least ${p.min}"` };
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
    if (p.limit !== undefined && Math.abs(r.degrees) >= p.limit) return { ok: false, error: `Must be between -${p.limit}° and ${p.limit}°` };
    return { ok: true, value: r.degrees };
  }} />;
}
export function CountInput(p: BoxProps<number> & { min?: number; max?: number }) {
  return <ParsedInput {...p} show={(x) => String(x)} parse={(s) => {
    const n = Number(s.trim());
    if (!Number.isInteger(n)) return { ok: false, error: 'Enter a whole number' };
    if (n < (p.min ?? 1) || n > (p.max ?? 2000)) return { ok: false, error: `Must be between ${p.min ?? 1} and ${p.max ?? 2000}` };
    return { ok: true, value: n };
  }} />;
}
export function TextInput({ value, onCommit, id, placeholder }: BoxProps<string>) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <input type="text" id={id} data-testid={id} value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onCommit(text)}
    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); e.stopPropagation(); }} />;
}
export function Select<T extends string>({ value, onChange, options, id, disabled }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; id?: string; disabled?: boolean }) {
  return <select id={id} data-testid={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
}
/** Three length boxes: left-right, front-back, height. */
export function VecInput({ value, onCommit, idPrefix }: { value: Vec3; onCommit: (v: Vec3) => void; idPrefix?: string }) {
  const set = (i: number, x: number) => { const n: Vec3 = [...value]; n[i] = x; onCommit(n); };
  return <div className="vec">{[0, 1, 2].map((i) => <LengthInput key={i} id={idPrefix ? `${idPrefix}-${'xyz'[i]}` : undefined} value={value[i]!} onCommit={(x) => set(i, x)} title={['Left ↔ right (X)', 'Front ↔ back (Y)', 'Height (Z)'][i]} />)}</div>;
}
export function Toggle({ on, onChange, children, id, title }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; id?: string; title?: string }) {
  return <button type="button" className="btn small" data-testid={id} aria-pressed={on} title={title} onClick={() => onChange(!on)}>{children}</button>;
}
