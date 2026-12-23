/**
 * How assistance looks. Four strengths, the quietest that will do:
 *  1. a small tip on hover or keyboard focus of a control that cannot be used (`Why`);
 *  2. a note inside the tool panel saying what the tool needs (`Notice`);
 *  3. a note beside the drawing after something blocked was pressed (`AssistBar`);
 *  4. in a lesson, the same note on the lesson card (src/tutorial).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { viewportRef } from '../render/viewport';
import { useApp } from '../state/store';
import { runFix } from './actions';
import type { OpId } from './ops';
import { badEntry, blocker, cautions } from './rules';
import { attempt, dismiss, setGuideSink, useAssist, watchAssist } from './store';
import { changesProject, type Fix, type Guidance, type World } from './types';

/** The parts of the state the rules look at, and nothing else: camera moves and hovering never re-run a rule. */
export function useWorld(): World {
  const project = useApp((s) => s.project), selection = useApp((s) => s.selection), isolate = useApp((s) => s.isolate), displayMode = useApp((s) => s.displayMode);
  const last = useAssist((a) => a.last);
  return useMemo(() => ({ ...useApp.getState(), project, selection, isolate, displayMode, last }), [project, selection, isolate, displayMode, last]);
}
export function useBlocker(op: OpId | null): Guidance | null { const w = useWorld(); return useMemo(() => (op ? blocker(op, w) : null), [op, w]); }
export function useCautions(op: OpId | null): Guidance[] { const w = useWorld(); return useMemo(() => (op ? cautions(op, w) : []), [op, w]); }

// ───────────────────────── a note ─────────────────────────
export function Notice({ g, id = 'assist', compact, stuck, tries = 0, onFix = runFix, onClose }: { g: Guidance; id?: string; compact?: boolean; stuck?: boolean; tries?: number; onFix?: (f: Fix) => void; onClose?: () => void }) {
  const level = useAssist((a) => a.level);
  const tut = id === 'tut-assist';
  if (g.severity === 'info' && level !== 'guided') return null;
  const fixes = level === 'minimal' && !tut ? [] : g.fixes.slice(0, 3);
  return (
    <div className={`assist ${g.severity}${compact ? ' compact' : ''}${tries ? ' asked' : ''}`} role="status" data-testid={id} data-assist={g.id} data-stuck={stuck || undefined} key={tries}>
      <p>{stuck && <span className="as-hand">Need a hand? </span>}<b>{g.title}</b> {g.text}</p>
      {(fixes.length > 0 || onClose) && <div className="as-fixes">
        {fixes.map((f, i) => <button key={f.label} type="button" className={`btn small${i === 0 && !changesProject(f) ? ' primary' : ''}`} data-testid={`${id}-${f.do}`} data-changes={changesProject(f) || undefined} title={changesProject(f) ? 'Changes the project. Undo takes it back.' : undefined} onClick={() => onFix(f)}>{f.label}</button>)}
        {onClose && <button type="button" className="btn small as-close" data-testid={`${id}-close`} onClick={onClose}>Close</button>}
      </div>}
    </div>
  );
}

// ───────────────────────── forms ─────────────────────────
interface FormCtx { errors: Map<string, { label: string; error: string }>; report: (id: string, label: string, error: string) => void; shown: string | null }
const Form = createContext<FormCtx | null>(null);
/** The caption of the field an input sits in, so a message can name the box. */
export const FieldLabel = createContext<string>('');
/** Input boxes tell the form about an entry that could not be read, so its buttons do not quietly use an older value. */
export function useEntryReport(id: string, label: string, error: string) {
  const report = useContext(Form)?.report;
  useEffect(() => { report?.(id, label, error); return () => report?.(id, label, ''); }, [report, id, label, error]);
}
/**
 * Wraps a tool's form: says at the top what the tool still needs, and keeps the form (and everything typed into it)
 * in place meanwhile.
 */
export function FormGuide({ op, children }: { op: OpId | null; children: ReactNode }) {
  const g = useBlocker(op), warn = useCautions(g ? null : op);
  const active = useAssist((a) => a.active);
  const [errors, setErrors] = useState<FormCtx['errors']>(() => new Map());
  const report = useCallback((id: string, label: string, error: string) => setErrors((m) => {
    const had = m.get(id); if ((had?.error ?? '') === error) return m;
    const n = new Map(m); if (error) n.set(id, { label, error }); else n.delete(id); return n;
  }), []);
  const box = useRef<HTMLDivElement>(null);
  const mine = active && g && active.at === 'panel' && active.g.id === g.id ? active : null;
  useEffect(() => { if (mine) box.current?.scrollIntoView({ block: 'nearest' }); }, [mine]);
  const ctx = useMemo(() => ({ errors, report, shown: g?.id ?? null }), [errors, report, g]);
  return (
    <Form.Provider value={ctx}>
      <div ref={box}>{g ? <Notice g={g} stuck={!!mine?.stuck} tries={mine?.n ?? 0} /> : warn.map((x) => <Notice key={x.id} g={x} id="assist-note" compact />)}</div>
      <div className={g ? 'tc-waiting' : undefined}>{children}</div>
    </Form.Provider>
  );
}
/**
 * A button that carries out an operation. When it cannot, it stays reachable by mouse, touchpad and keyboard, says
 * why, and — pressed anyway — explains instead of doing nothing.
 */
export function Go({ op, also, id, primary, title, onClick, children }: { op?: OpId; also?: Guidance | null; id?: string; primary?: boolean; title?: string; onClick: () => void; children: ReactNode }) {
  const form = useContext(Form);
  const need = useBlocker(op ?? null);
  const err = form && form.errors.size ? [...form.errors][0]! : null;
  const g = need ?? (err ? badEntry(err[1].label, err[1].error, err[0]) : also?.severity === 'block' ? also : null);
  const active = useAssist((a) => a.active);
  const mine = active && g && active.g.id === g.id ? active : null;
  const inline = g && form?.shown !== g.id && !g.id.startsWith('entry:');
  const pressed = g && g.id.startsWith('entry:') && mine; // the box itself already says what is wrong; the note follows a press
  return (
    <>
      <button type="button" className={`btn${primary ? ' primary' : ''}`} data-testid={id} title={g ? undefined : title} {...whyProps(g)} onClick={() => { if (g) attempt(g, 'panel', need ? op : undefined); else onClick(); }}>{children}</button>
      {(inline || pressed) && <Notice g={g} id={`${id ?? 'go'}-why`} compact stuck={!!mine?.stuck} tries={mine?.n ?? 0} />}
      {!g && also?.severity === 'warn' && <Notice g={also} id={`${id ?? 'go'}-why`} compact />}
    </>
  );
}
/** Attributes for a control that cannot be used just now: still focusable, announced as unavailable, with its reason. */
export const whyProps = (g: Guidance | string | null | undefined) => {
  if (!g) return {};
  const t = typeof g === 'string' ? g : `${g.title} ${g.text}`;
  return { 'aria-disabled': true as const, 'data-why': t, 'aria-description': t };
};

// ───────────────────────── tips on controls that cannot be used ─────────────────────────
/** One tip for the whole application: shows the reason of whatever unavailable control is hovered or has the focus. */
export function WhyTip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; up: boolean } | null>(null);
  useEffect(() => {
    let timer = 0, cur: Element | null = null;
    const hide = () => { clearTimeout(timer); cur = null; setTip(null); };
    const show = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('[data-why]') ?? null;
      if (el === cur || (e.type === 'focusin' && el?.tagName === 'BUTTON' && !el.matches(':focus-visible'))) return;
      hide(); if (!el) return; cur = el;
      timer = window.setTimeout(() => {
        const r = el.getBoundingClientRect(), text = el.getAttribute('data-why'); if (!text || !r.width) return;
        const up = r.bottom + 96 > window.innerHeight;
        setTip({ text, x: Math.max(8, Math.min(window.innerWidth - 288, r.left)), y: up ? r.top - 6 : r.bottom + 6, up });
      }, e.type === 'focusin' ? 60 : 320);
    };
    // a pressed button gives its reason in a note of its own: do not say it twice
    const down = (e: Event) => { hide(); const b = (e.target as Element | null)?.closest?.('button[data-why]'); if (b) cur = b; };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    document.addEventListener('pointerover', show); document.addEventListener('focusin', show); document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', down, true); document.addEventListener('scroll', hide, true); document.addEventListener('keydown', key, true);
    return () => { hide(); document.removeEventListener('pointerover', show); document.removeEventListener('focusin', show); document.removeEventListener('focusout', hide); document.removeEventListener('pointerdown', down, true); document.removeEventListener('scroll', hide, true); document.removeEventListener('keydown', key, true); };
  }, []);
  return tip ? <div className="why-tip" role="tooltip" data-testid="why-tip" style={{ left: tip.x, top: tip.y, transform: tip.up ? 'translateY(-100%)' : undefined }}>{tip.text}</div> : null;
}

// ───────────────────────── beside the drawing ─────────────────────────
/** What just could not be done from the ribbon or the keyboard, or a panel that is closed while its tool is open. */
export function AssistBar({ inLesson, toolName }: { inLesson: boolean; toolName: string | null }) {
  const active = useAssist((a) => a.active), level = useAssist((a) => a.level);
  const closed = useApp((s) => !s.rightOpen), returnTo = useAssist((a) => a.returnTo);
  const refs = useApp((s) => s.project.references), start = useRef(refs);
  useEffect(() => { start.current = useApp.getState().project.references; }, [returnTo]);
  if (inLesson) return null; // the lesson card says it instead
  if (active?.at === 'bar') return <div className="assist-bar"><Notice g={active.g} stuck={active.stuck} tries={active.n} onClose={dismiss} /></div>;
  if (closed && toolName) return <div className="assist-bar"><Notice id="assist-closed" g={{ id: 'panel:details', severity: 'block', title: 'The Details panel is closed.', text: `The settings for ${toolName} are in it.`, fixes: [{ do: 'openDetails', label: 'Open Details' }] }} /></div>;
  if (returnTo && level !== 'minimal') {
    const made = Object.values(refs).find((r) => !start.current[r.id]);
    if (made) return <div className="assist-bar"><Notice id="assist-return" g={{ id: 'tool:return', severity: 'block', title: `“${made.name}” is in the layout.`, text: 'You can go back to what you were doing and use it.', fixes: [{ do: 'tool', tool: returnTo, label: 'Go back to the other tool' }] }} onClose={() => useAssist.setState({ returnTo: null })} /></div>;
  }
  return null;
}
/** Mounted once: keeps explanations current and connects "point this out" to the drawing. */
export function AssistRoot() {
  useEffect(() => { setGuideSink((ids) => viewportRef.current?.setGuide(ids)); const stop = watchAssist(); return () => { stop(); setGuideSink(null); }; }, []);
  return <WhyTip />;
}
