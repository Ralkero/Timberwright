/**
 * Tutorial interface: spotlight, instruction card, welcome, lesson list, completion screen and the Help menu.
 * It draws ON TOP of the real application and never intercepts it: the dimming layer ignores the mouse, so every
 * real control stays usable and the learner can never be trapped behind it.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { viewportRef } from '../render/viewport';
import { labelLayerRef } from '../annotate/layer';
import { Notice, dismiss, runFix, useAssist, type Fix } from '../assist';
import { saveProject } from '../state/files';
import { useApp } from '../state/store';
import {
  back, closeBrowser, currentLesson, currentStep, dismissWelcome, exitTutorial, lessonById, lessons, makeCtx, next, nextLessonAfter, openBrowser, openWelcome,
  answerRewind, resetProgress, resetStep, restartLesson, resumeLesson, setHelpMode, showMe, skip, startLesson, suggestedLesson, summary, targetsOf, tryAgain, useTutor,
} from './engine';
import { helpFor } from './help';
import { RESULT_LABEL, type Step, type StepResult } from './types';

interface Rect { left: number; top: number; right: number; bottom: number }
interface Measured { holes: Rect[]; rings: Rect[]; dots: { x: number; y: number }[]; anchor: Rect | null; missing: string | null }
const pad = (r: Rect, n: number): Rect => ({ left: r.left - n, top: r.top - n, right: r.right + n, bottom: r.bottom + n });
const rectOf = (e: Element): Rect => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
const same = (a: Measured, b: Measured) => JSON.stringify(a) === JSON.stringify(b);
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(id)}"]`);
/** On screen and not scrolled out of sight inside a scrolling list. */
const visible = (e: HTMLElement) => {
  const b = e.getBoundingClientRect();
  if (b.width <= 0 || b.height <= 0 || b.bottom < 4 || b.right < 4 || b.top > window.innerHeight - 4 || b.left > window.innerWidth - 4) return false;
  for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
    const o = getComputedStyle(n);
    if (/(auto|scroll|hidden)/.test(o.overflowY + o.overflowX)) { const r = n.getBoundingClientRect(); if (b.bottom < r.top + 4 || b.top > r.bottom - 4 || b.right < r.left + 4 || b.left > r.right - 4) return false; }
  }
  return true;
};
/** Bring the first real control of a step into view if it is scrolled away inside a list or panel. */
export function reveal(step: Step | null) {
  for (const t of targetsOf(step)) {
    if (!('ui' in t)) continue;
    let id = ''; try { id = typeof t.ui === 'function' ? t.ui(makeCtx()) : t.ui; } catch { id = ''; }
    const e = id ? q(id) : null;
    if (e && e.getBoundingClientRect().width > 0) { if (!visible(e)) e.scrollIntoView({ block: 'center', inline: 'nearest' }); return; }
  }
}

function measure(step: Step | null): Measured {
  const m: Measured = { holes: [], rings: [], dots: [], anchor: null, missing: null };
  if (!step) return m;
  const vp = viewportRef.current;
  const host = q('viewport');
  const hostRect = host ? rectOf(host) : null;
  let c: ReturnType<typeof makeCtx> | null = null;
  let wantView = false;
  let missed: string | null = null;
  for (const t of targetsOf(step)) {
    if ('ui' in t) {
      let id = ''; try { id = typeof t.ui === 'function' ? t.ui((c ??= makeCtx())) : t.ui; } catch { id = ''; }
      const e = id ? q(id) : null;
      if (!e || !visible(e)) { missed ??= id || 'control'; continue; }
      const r = pad(rectOf(e), 4);
      m.holes.push(r); m.rings.push(r);
      if (!m.anchor) {
        // A control inside a side panel: put the card beside the whole panel, level with the control,
        // so it never covers the control's label or its neighbours in the same panel.
        const side = e.closest<HTMLElement>('[data-testid="left-panel"], [data-testid="right-panel"], [data-testid="bottom-panel"]');
        const pr = side && side !== e ? rectOf(side) : null;
        if (pr && side!.dataset.testid === 'bottom-panel') m.anchor = { left: r.left, right: r.right, top: pr.top, bottom: pr.bottom };
        else m.anchor = pr && pr.right - pr.left < window.innerWidth * 0.45 ? { left: pr.left, right: pr.right, top: r.top, bottom: r.bottom } : r;
      }
    } else if ('area' in t) {
      if (hostRect) { m.holes.push(hostRect); m.anchor ??= hostRect; }
    } else if ('pieces' in t) {
      wantView = true;
      c ??= makeCtx();
      let ids: string[] = [];
      try { ids = t.pieces(c); } catch { ids = []; }
      const r = vp && ids.length ? vp.screenRectOf(ids.filter((id) => vp.isDrawn(id))) : null;
      if (r && hostRect) {
        const cl: Rect = { left: Math.max(r.left, hostRect.left), top: Math.max(r.top, hostRect.top), right: Math.min(r.right, hostRect.right), bottom: Math.min(r.bottom, hostRect.bottom) };
        if (cl.right > cl.left && cl.bottom > cl.top) { const ring = pad(cl, 8); m.rings.push(ring); m.anchor ??= ring; }
      }
    } else {
      wantView = true;
      c ??= makeCtx();
      let pts: ReturnType<typeof t.points> = [];
      try { pts = t.points(c); } catch { pts = []; }
      if (vp && hostRect) for (const p of pts) { const s = vp.screenOfPoint(p); if (s.x >= hostRect.left && s.x <= hostRect.right && s.y >= hostRect.top && s.y <= hostRect.bottom) { m.dots.push({ x: Math.round(s.x), y: Math.round(s.y) }); m.anchor ??= { left: s.x - 14, top: s.y - 14, right: s.x + 14, bottom: s.y + 14 }; } }
    }
  }
  // a piece that has to be selected again is ringed too, and the drawing stays bright while it is
  const lost = useTutor.getState().assist?.pieces ?? [];
  if (lost.length && vp && hostRect) {
    wantView = true;
    const r = vp.screenRectOf(lost.filter((id) => vp.isDrawn(id)));
    const cl = r ? { left: Math.max(r.left, hostRect.left), top: Math.max(r.top, hostRect.top), right: Math.min(r.right, hostRect.right), bottom: Math.min(r.bottom, hostRect.bottom) } : null;
    if (cl && cl.right > cl.left && cl.bottom > cl.top) { const ring = pad(cl, 8); m.rings.push(ring); m.anchor ??= ring; }
  }
  if (step.labels) wantView = true; // labelled geometry must stay bright
  if (wantView && hostRect) m.holes.push(hostRect);
  if (missed && !m.anchor) m.missing = missed; // only when nothing at all can be pointed at
  const round = (r: Rect): Rect => ({ left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) });
  const W = window.innerWidth, Hh = window.innerHeight;
  const fit = (r: Rect): Rect => ({ left: Math.max(3, r.left), top: Math.max(3, r.top), right: Math.min(W - 3, r.right), bottom: Math.min(Hh - 3, r.bottom) });
  m.holes = m.holes.map(round); m.rings = m.rings.map(round).map(fit); m.anchor = m.anchor ? round(m.anchor) : null;
  return m;
}

/** Re-measure only when something real happened: a drawn frame, a resize, a scroll, a store change, a DOM change. */
function useMeasured(step: Step | null, on: boolean): Measured {
  const [m, setM] = useState<Measured>({ holes: [], rings: [], dots: [], anchor: null, missing: null });
  const stepRef = useRef(step); stepRef.current = step;
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const run = () => { raf = 0; const n = measure(stepRef.current); setM((o) => (same(o, n) ? o : n)); };
    const ask = () => { if (!raf) raf = requestAnimationFrame(run); };
    const offs: (() => void)[] = [];
    window.addEventListener('resize', ask); offs.push(() => window.removeEventListener('resize', ask));
    document.addEventListener('scroll', ask, true); offs.push(() => document.removeEventListener('scroll', ask, true));
    offs.push(useApp.subscribe(ask), useTutor.subscribe(ask));
    const vp = viewportRef.current; if (vp) offs.push(vp.onFrame(ask));
    const app = document.querySelector('.app');
    if (app) {
      const mo = new MutationObserver(ask); mo.observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed', 'class', 'disabled', 'aria-disabled'] }); offs.push(() => mo.disconnect());
      if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(ask); ro.observe(app); const v = q('viewport'); if (v) ro.observe(v); offs.push(() => ro.disconnect()); }
    }
    ask();
    return () => { cancelAnimationFrame(raf); for (const o of offs) o(); };
  }, [on]);
  useLayoutEffect(() => { if (on) { const n = measure(step); setM((o) => (same(o, n) ? o : n)); } }, [step, on]);
  return m;
}

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
type Side = 'left' | 'right' | 'top' | 'bottom';
/** Choose where the card goes: beside the target if it fits, otherwise the corner that covers the targets least. */
export function placeCard(w: number, h: number, vw: number, vh: number, anchor: Rect | null, avoid: Rect[], prefer: Step['place']): { x: number; y: number; side: Side | null } {
  const M = 10, G = 16;
  const clampX = (x: number) => Math.max(M, Math.min(vw - w - M, x)), clampY = (y: number) => Math.max(M, Math.min(vh - h - M, y));
  if (!anchor || prefer === 'center') {
    if (!avoid.length) return { x: (vw - w) / 2, y: Math.max(M, (vh - h) / 2.4), side: null };
  }
  const cands: { x: number; y: number; side: Side | null; cost: number }[] = [];
  if (anchor && prefer !== 'center') {
    const cx = (anchor.left + anchor.right) / 2, cy = (anchor.top + anchor.bottom) / 2;
    const opts: Record<Side, { x: number; y: number; fits: boolean }> = {
      right: { x: anchor.right + G, y: clampY(cy - h / 2), fits: anchor.right + G + w <= vw - M },
      left: { x: anchor.left - G - w, y: clampY(cy - h / 2), fits: anchor.left - G - w >= M },
      bottom: { x: clampX(cx - w / 2), y: anchor.bottom + G, fits: anchor.bottom + G + h <= vh - M },
      top: { x: clampX(cx - w / 2), y: anchor.top - G - h, fits: anchor.top - G - h >= M },
    };
    const order: Side[] = prefer && prefer !== 'auto' ? [prefer, 'right', 'left', 'bottom', 'top'] : ['right', 'left', 'bottom', 'top'];
    order.forEach((side, i) => { const o = opts[side]; if (o.fits) cands.push({ x: o.x, y: o.y, side, cost: i }); });
  }
  for (const [x, y] of [[vw - w - M, vh - h - M - 30], [M, vh - h - M - 30], [vw - w - M, 96], [M, 96], [(vw - w) / 2, vh - h - M - 30], [(vw - w) / 2, 96]] as const) cands.push({ x: clampX(x), y: clampY(y), side: null, cost: 10 });
  let best = cands[0]!, bestScore = Infinity;
  for (const c of cands) {
    const r: Rect = { left: c.x, top: c.y, right: c.x + w, bottom: c.y + h };
    // covering a control the learner must use is far worse than sitting away from it
    const score = avoid.reduce((s, a) => s + overlap(r, a) / Math.max(1, Math.min(w * h, (a.right - a.left) * (a.bottom - a.top))), 0) * 1000 + c.cost;
    if (score < bestScore) { best = c; bestScore = score; }
  }
  return { x: Math.round(clampX(best.x)), y: Math.round(clampY(best.y)), side: best.side };
}

/** `**bold**` → <b>. */
export function rich(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : part));
}

function Figure({ kind }: { kind: NonNullable<Step['figure']> }) {
  if (kind === 'miter') return (
    <svg className="tut-fig" viewBox="0 0 300 92" role="img" aria-label="Miter: looking down on the wide face, the cut line is angled across the board">
      <text x="4" y="12">Miter — looking down on the board</text>
      <path d="M10 30 H230 L190 76 H10 Z" fill="#e7cf9c" stroke="#23292c" strokeWidth="1.5" />
      <path d="M230 30 L190 76" stroke="#b3261e" strokeWidth="3" /><path d="M230 30 V76" stroke="#23292c" strokeDasharray="4 3" />
      <text x="236" y="58">angle</text>
    </svg>);
  if (kind === 'bevel') return (
    <svg className="tut-fig" viewBox="0 0 300 92" role="img" aria-label="Bevel: looking at the edge, the blade is tilted through the thickness">
      <text x="4" y="12">Bevel — looking at the edge of the board</text>
      <path d="M10 44 H230 L212 70 H10 Z" fill="#e7cf9c" stroke="#23292c" strokeWidth="1.5" />
      <path d="M230 44 L212 70" stroke="#b3261e" strokeWidth="3" /><path d="M230 44 V70" stroke="#23292c" strokeDasharray="4 3" />
      <text x="236" y="62">blade tilt</text>
    </svg>);
  if (kind === 'entry') return (
    <table className="tut-entry" aria-label="Ways to type a length"><tbody>
      <tr><td><kbd>12'</kbd></td><td>12 feet</td><td><kbd>12' 6"</kbd></td><td>12 ft 6 in</td></tr>
      <tr><td><kbd>12' 6-3/8"</kbd></td><td>feet, inches, fraction</td><td><kbd>150 3/8</kbd></td><td>150-3/8 inches</td></tr>
      <tr><td><kbd>3/16</kbd></td><td>a fraction of an inch</td><td><kbd>150</kbd></td><td>plain number = inches</td></tr>
    </tbody></table>);
  return (
    <svg className="tut-fig" viewBox="0 0 300 78" role="img" aria-label="Mouse: left button turns, right button slides, wheel zooms">
      <rect x="14" y="8" width="44" height="62" rx="20" fill="#fff" stroke="#23292c" strokeWidth="1.5" /><path d="M36 8 V34 M14 34 H58" stroke="#23292c" strokeWidth="1.5" /><rect x="32" y="14" width="8" height="14" rx="4" fill="#c8651b" />
      <text x="70" y="22">Left button + drag: turn</text><text x="70" y="42">Right button + drag: slide</text><text x="70" y="62">Wheel: closer / farther</text>
    </svg>);
}

/** A lesson can also be shown or reset; everything else is the application's own recovery action. */
const recover = (f: Fix) => { if (f.do === 'showMe') void showMe(); else if (f.do === 'resetStep') void resetStep(); else runFix(f); };

const CARD_W = 372;
function LessonOverlay() {
  const t = useTutor();
  const lesson = currentLesson();
  const step = currentStep();
  const m = useMeasured(step, true);
  const tried = useAssist((a) => a.active); // something blocked was pressed on the ribbon: the card explains it, once
  const card = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: CARD_W, h: 260 });
  const [win, setWin] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [more, setMore] = useState(false);
  useEffect(() => { const f = () => setWin({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  useLayoutEffect(() => { const e = card.current; if (e) { const w = e.offsetWidth, h = e.offsetHeight; if (w !== size.w || h !== size.h) setSize({ w, h }); } });
  useEffect(() => { setMore(false); }, [t.step, t.lessonId]);
  useEffect(() => { if (!t.busy) card.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }); }, [t.step, t.lessonId, t.busy]);
  useEffect(() => { const id = window.setTimeout(() => reveal(currentStep()), 120); return () => clearTimeout(id); }, [t.step, t.lessonId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && more) setMore(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [more]);
  // the card may have moved or changed size: let the drawing's labels make room for it
  useEffect(() => { labelLayerRef.current?.refresh(); });
  if (!lesson || !step) return null;
  const total = lesson.steps.length;
  const pos = placeCard(size.w, size.h, win.w, win.h, m.anchor, [...m.rings, ...m.dots.map((d) => ({ left: d.x - 22, top: d.y - 34, right: d.x + 22, bottom: d.y + 22 }))], step.place);
  const holes = m.holes;
  const path = `M0 0H${win.w}V${win.h}H0Z` + holes.map((r) => `M${r.left} ${r.top}V${r.bottom}H${r.right}V${r.top}Z`).join('');
  const isInfo = !step.done;
  const done = t.status === 'done';
  const last = t.step === total - 1;
  const showHint = !!step.hint && !done && (t.tries >= 2 || !!t.note);
  const shown = done && t.result === 'shown';
  const recorded = t.progress[lesson.id]?.results[step.id];
  // what the card says about this exercise right now; an earlier result is mentioned while it is being repeated
  const state: StepResult | 'open' = done ? (t.result ?? 'done') : 'open';
  const arrow = pos.side && m.anchor ? (() => {
    const cx = (m.anchor.left + m.anchor.right) / 2, cy = (m.anchor.top + m.anchor.bottom) / 2;
    if (pos.side === 'left' || pos.side === 'right') return { top: Math.max(18, Math.min(size.h - 18, cy - pos.y)), [pos.side === 'right' ? 'left' : 'right']: -8 } as const;
    return { left: Math.max(18, Math.min(size.w - 18, cx - pos.x)), [pos.side === 'bottom' ? 'top' : 'bottom']: -8 } as const;
  })() : null;
  return (
    <>
      <svg className="tut-dim" width={win.w} height={win.h} aria-hidden="true" data-testid="tut-dim"><path d={path} fillRule="evenodd" /></svg>
      {m.rings.map((r, i) => <div key={i} className={`tut-ring${done ? ' ok' : ''}`} data-testid="tut-ring" style={{ left: r.left, top: r.top, width: r.right - r.left, height: r.bottom - r.top }} />)}
      {m.dots.map((d, i) => <div key={i} className="tut-dot" data-testid="tut-dot" style={{ left: d.x, top: d.y }}><span>{m.dots.length > 1 ? i + 1 : ''}</span></div>)}
      <div ref={card} className="tut-card" role="dialog" aria-modal="false" aria-labelledby="tut-title" data-testid="tut-card" data-step={step.id} data-status={t.status} data-result={t.result ?? ''} data-side={pos.side ?? 'free'} style={{ left: pos.x, top: pos.y, width: Math.min(step.cardWidth ?? CARD_W, win.w - 20) }}>
        {arrow && <i className="tut-arrow" style={arrow} aria-hidden="true" />}
        <div className="tut-head">
          <span className="tut-lesson" data-testid="tut-lesson">Lesson {lesson.number} · {lesson.title}</span>
          <span className="tut-count" data-testid="tut-count">Step {t.step + 1} of {total}</span>
        </div>
        <div className="tut-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={t.step + (done ? 1 : 0)} aria-label="Lesson progress"><i style={{ width: `${((t.step + (done || isInfo ? 1 : 0)) / total) * 100}%` }} /></div>
        <h2 id="tut-title" data-testid="tut-title">{step.title}</h2>
        <p className="tut-body">{rich(step.body)}</p>
        {step.figure && <Figure kind={step.figure} />}
        {step.action && <p className={`tut-action${done ? ' ok' : ''}`} data-testid="tut-action"><span className="tut-mark" aria-hidden="true">{done ? '✓' : '➤'}</span><span>{rich(step.action)}</span></p>}
        <div aria-live="polite">
          {done && !isInfo && !shown && <p className="tut-ok" data-testid="tut-done">{t.result === 'skipped' ? 'This step was skipped and set up for you.' : '✓ Done — you did this yourself.'}</p>}
          {done && shown && <p className="tut-ok" data-testid="tut-done">✓ Demonstrated. Look over the result, then choose:</p>}
          {t.coach && <p className="tut-coach" data-testid="tut-coach">{t.coach}</p>}
          {!done && t.note && <p className="tut-note" data-testid="tut-note"><b>Not quite.</b> {t.note}</p>}
          {!done && t.demoFailed && <p className="tut-note" data-testid="tut-demo-failed"><b>The demonstration did not complete this step,</b> so it has not been counted. Press Reset Step and try Show Me once more, or Skip Step to move on.</p>}
          {!done && t.assist && <Notice id="tut-assist" g={t.assist} onFix={recover} />}
          {!done && !t.assist && tried?.at === 'bar' && !t.busy && <Notice id="tut-tried" compact g={tried.g} stuck={tried.stuck} tries={tried.n} onFix={recover} onClose={dismiss} />}
          {!done && !t.assist && m.missing && <p className="tut-note" data-testid="tut-missing">The control for this step is not on screen just now. <button type="button" className="btn small" data-testid="tut-bring" onClick={() => { try { step.require?.(makeCtx()); } catch { /* ignore */ } useApp.getState().set({ leftOpen: true, rightOpen: true }); window.setTimeout(() => reveal(step), 80); }}>Take me to it</button></p>}
          {showHint && <p className="tut-hint" data-testid="tut-hint"><b>Tip:</b> {step.hint}</p>}
          {t.rewindAsk && (
            <div className="tut-ask" role="alertdialog" aria-label="Repeat this step?" data-testid="tut-rewind">
              <p><b>Repeating this step undoes the steps after it.</b> The practice project goes back to how it was just before “{step.title}”. Your record of the later steps is kept, and you can do them again or use Show Me. Your own project is not affected.</p>
              <div className="tut-nav">
                <button type="button" className="btn" data-testid="tut-rewind-no" onClick={() => answerRewind(false)}>Keep everything</button>
                <button type="button" className="btn primary" data-testid="tut-rewind-yes" onClick={() => answerRewind(true)}>{t.rewindAsk === 'demo' ? 'Go back and show me' : 'Go back and repeat it'}</button>
              </div>
            </div>
          )}
        </div>
        {done && shown && !t.rewindAsk ? (
          // after a demonstration nothing moves on by itself: the learner decides
          <div className="tut-choice" data-testid="tut-demo-panel">
            <button type="button" className="btn primary" data-autofocus data-testid="tut-try-myself" disabled={t.busy} title="Put this exercise back to its start and do it yourself" onClick={() => void resetStep()}>Try It Myself</button>
            <button type="button" className="btn" data-testid="tut-replay" disabled={t.busy} title="Put this exercise back to its start and watch it again" onClick={() => void showMe()}>Replay Demonstration</button>
            <button type="button" className="btn" data-testid="tut-next" disabled={t.busy} title="Keep the demonstrated result and go on" onClick={next}>{last ? 'Finish Lesson' : 'Continue to Next Step'}</button>
            <button type="button" className="btn tut-backbtn" data-testid="tut-back" disabled={t.step === 0 || t.busy} onClick={back}>◀ Back</button>
          </div>
        ) : !t.rewindAsk && (
          <div className="tut-nav">
            <button type="button" className="btn" data-testid="tut-back" disabled={t.step === 0 || t.busy} title="Return to the step before this one" onClick={back}>◀ Back</button>
            {!isInfo && !done && step.showMe && <button type="button" className="btn" data-testid="tut-show" disabled={t.busy} title="Watch this step carried out on the real controls" onClick={() => void showMe()}>Show Me</button>}
            {!isInfo && !done && t.note && <button type="button" className="btn" data-testid="tut-retry" disabled={t.busy} title="Take away what that attempt added and keep your settings, so you can correct them" onClick={tryAgain}>Try Again</button>}
            {!isInfo && <button type="button" className="btn" data-testid="tut-reset-step" disabled={t.busy} title={done ? 'Put this exercise back to its start and do it again' : 'Put this exercise back to exactly how it started'} onClick={() => void resetStep()}>{done ? 'Do It Again' : 'Reset Step'}</button>}
            {!isInfo && !done && <button type="button" className="btn" data-testid="tut-skip" disabled={t.busy} title="Go on without doing this step; it is set up for you and recorded as skipped" onClick={() => void skip()}>Skip Step</button>}
            {(isInfo || done) && <button type="button" className="btn primary" data-autofocus data-testid="tut-next" disabled={t.busy} onClick={next}>{last ? 'Finish lesson' : 'Next ▶'}</button>}
          </div>
        )}
        <div className="tut-foot">
          <button type="button" className="tut-link" data-testid="tut-more" aria-expanded={more} onClick={() => setMore(!more)}>More ▾</button>
          {/* where this exercise stands; kept in the foot so the card is no taller for it */}
          {!isInfo && <span className={`tut-state s-${state}`} data-testid="tut-state" data-state={state}><span aria-hidden="true">{state === 'done' ? '●' : state === 'shown' ? '◐' : state === 'skipped' ? '○' : '…'}</span> {RESULT_LABEL[state]}{state === 'open' && recorded ? ` (earlier: ${RESULT_LABEL[recorded].toLowerCase()})` : ''}</span>}
          <button type="button" className="tut-link" data-testid="tut-exit" onClick={exitTutorial}>Exit Tutorial</button>
          {more && (
            <div className="tut-more" role="menu">
              <button type="button" role="menuitem" data-testid="tut-restart" onClick={() => { setMore(false); restartLesson(); }}>Restart this lesson</button>
              <button type="button" role="menuitem" data-testid="tut-to-lessons" onClick={openBrowser}>Choose another lesson</button>
              <button type="button" role="menuitem" data-testid="tut-save-copy" onClick={() => { setMore(false); void saveProject(true); }}>Save this practice project as a file…</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Modal({ id, title, children, onClose, wide }: { id: string; title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>('button, input, [tabindex]')].filter((x) => !x.hasAttribute('disabled'));
      if (!f.length) return;
      const first = f[0]!, lastEl = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); } else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true); return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className="scrim tut-scrim">
      <div ref={ref} className={`dialog tut-dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-h`} data-testid={id}>
        <h2 id={`${id}-h`}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Welcome() {
  const t = useTutor();
  const [never, setNever] = useState(t.introDismissed);
  const started = Object.keys(t.progress).length > 0;
  const go = suggestedLesson();
  return (
    <Modal id="tut-welcome" title="Welcome to Timberwright" onClose={() => dismissWelcome(never)}>
      <div className="body">
        <p className="tut-lead">Timberwright helps you design, measure, cut, and assemble construction projects in three dimensions.</p>
        <p>Take a few minutes to learn your way around the workshop. You can practice using the tools without affecting your own projects.</p>
        <div className="tut-choices">
          <button type="button" className="btn primary big" data-autofocus data-testid="welcome-start" disabled={!go} onClick={() => { dismissWelcome(never); if (go) void resumeLesson(go.id); }}>
            {started ? 'Resume Guided Tutorial' : 'Start Guided Tutorial'}<small>{go ? `Lesson ${go.number}: ${go.title} · ${go.minutes}` : ''}</small>
          </button>
          <button type="button" className="btn big" data-testid="welcome-browse" onClick={() => { dismissWelcome(never); openBrowser(); }}>Browse Lessons<small>Pick any lesson from the list</small></button>
          <button type="button" className="btn big" data-testid="welcome-explore" onClick={() => dismissWelcome(never)}>Explore Timberwright<small>Close this and look around on your own</small></button>
        </div>
        <label className="tut-check"><input type="checkbox" data-testid="welcome-never" checked={never} onChange={(e) => setNever(e.target.checked)} /> Don't show this introduction again</label>
        <p className="tut-small">You can come back to the lessons any time from <b>Help</b> in the top bar.</p>
      </div>
    </Modal>
  );
}

function Browser() {
  const t = useTutor();
  const practicing = useApp((s) => s.practice);
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal id="tut-browser" title="Lessons" onClose={closeBrowser} wide>
      <div className="body">
        <p className="tut-small">Every lesson uses a practice project. Your own work is set aside and comes back untouched when you leave.</p>
        <ol className="tut-list">
          {lessons().map((l) => {
            const p = t.progress[l.id]; const s = summary(l, p);
            const state = p?.completed ? 'Completed' : p && (p.step > 0 || Object.keys(p.results).length) ? `In progress — step ${p.step + 1} of ${s.total}` : 'Not started';
            return (
              <li key={l.id} data-testid={`lesson-${l.id}`} data-state={p?.completed ? 'completed' : p ? 'started' : 'new'}>
                <span className={`tut-num${p?.completed ? ' ok' : ''}`} aria-hidden="true">{p?.completed ? '✓' : l.number}</span>
                <div className="tut-li-main">
                  <b>{l.number}. {l.title}</b> <span className="tut-min">{l.minutes}</span>
                  <div>{l.blurb}</div>
                  <div className="tut-state" data-testid={`lesson-${l.id}-state`}>{state}{p?.completed ? ` · ${s.done} of ${s.practical} exercises done on your own${s.shown ? `, ${s.shown} shown` : ''}${s.skipped ? `, ${s.skipped} skipped` : ''}` : ''}</div>
                  <div className="tut-prog" aria-hidden="true"><i style={{ width: `${p?.completed ? 100 : p ? (p.step / s.total) * 100 : 0}%` }} /></div>
                </div>
                <div className="tut-li-btns">
                  {p && !p.completed && p.step > 0
                    ? <><button type="button" className="btn primary" data-testid={`lesson-${l.id}-resume`} onClick={() => void resumeLesson(l.id)}>Resume</button><button type="button" className="btn" data-testid={`lesson-${l.id}-start`} onClick={() => void startLesson(l.id)}>Start over</button></>
                    : <button type="button" className={`btn${p?.completed ? '' : ' primary'}`} data-testid={`lesson-${l.id}-start`} onClick={() => void startLesson(l.id)}>{p?.completed ? 'Replay' : 'Start'}</button>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="foot">
        {confirm
          ? <><span>Forget all lesson progress?</span><button type="button" className="btn" data-testid="browser-reset-yes" onClick={() => { resetProgress(); setConfirm(false); }}>Yes, reset</button><button type="button" className="btn" onClick={() => setConfirm(false)}>No</button></>
          : <button type="button" className="btn" data-testid="browser-reset" onClick={() => setConfirm(true)}>Reset progress</button>}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn" data-autofocus data-testid="browser-close" onClick={closeBrowser}>{practicing ? 'Close and return to my project' : 'Close'}</button>
      </div>
    </Modal>
  );
}

function Complete() {
  const t = useTutor();
  const lesson = lessonById(t.lessonId);
  if (!lesson) return null;
  const s = summary(lesson, t.progress[lesson.id]);
  const nxt = nextLessonAfter(lesson.id);
  return (
    <Modal id="tut-complete" title={`Lesson ${lesson.number} complete`} onClose={exitTutorial}>
      <div className="body">
        <p className="tut-lead"><span className="tut-num ok" aria-hidden="true">✓</span> {lesson.title}</p>
        <p data-testid="complete-summary">{s.practical ? <>You did <b>{s.done} of {s.practical}</b> exercises on your own{s.shown ? <>, <b>{s.shown}</b> were shown to you</> : null}{s.skipped ? <>, <b>{s.skipped}</b> skipped</> : null}.</> : 'You read through every step.'}</p>
        {(s.shown > 0 || s.skipped > 0) && <p className="tut-small">Replay the lesson any time to try those yourself.</p>}
        {lesson.limits && lesson.limits.length > 0 && <><p className="tut-small"><b>Good to know — what Timberwright does not do here yet:</b></p><ul className="tut-limits">{lesson.limits.map((x) => <li key={x}>{x}</li>)}</ul></>}
        <p className="tut-small">Your own project is exactly as you left it.</p>
      </div>
      <div className="foot">
        <button type="button" className="btn" data-testid="complete-replay" onClick={() => void startLesson(lesson.id)}>Replay</button>
        <button type="button" className="btn" data-testid="complete-lessons" onClick={openBrowser}>All lessons</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn" data-testid="complete-exit" onClick={exitTutorial}>Return to my project</button>
        {nxt && <button type="button" className="btn primary" data-autofocus data-testid="complete-next" onClick={() => void startLesson(nxt.id)}>Next: {nxt.title} ▶</button>}
      </div>
    </Modal>
  );
}

/** "What's this?" — click any real control to read what it does. A clear sheet over the window takes the click,
 *  so the control itself is never operated (and disabled controls can be asked about too). */
function WhatsThis() {
  const [hit, setHit] = useState<{ id: string; rect: Rect; label: string } | null>(null);
  const [hover, setHover] = useState<Rect | null>(null);
  const find = useCallback((x: number, y: number) => {
    for (const top of document.elementsFromPoint(x, y)) {
      if ((top as HTMLElement).closest('.tut-root')) continue;
      for (let n: HTMLElement | null = top as HTMLElement; n && n !== document.body; n = n.parentElement) {
        const id = n.getAttribute('data-testid');
        if (id && helpFor(id)) { const label = n.tagName === 'BUTTON' ? (n.childNodes[0]?.textContent ?? '').replace(/[▾↶↷«»]/g, '').trim() : ''; return { id, rect: pad(rectOf(n), 3), label: label.length > 1 && label.length < 34 ? label : '' }; }
      }
      break; // only the topmost real element counts
    }
    return null;
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setHelpMode(false); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
  const h = hit ? helpFor(hit.id) : null;
  const lesson = h?.lesson ? lessonById(h.lesson) : null;
  const pos = hit ? placeCard(340, 250, window.innerWidth, window.innerHeight, hit.rect, [hit.rect], 'auto') : null;
  const r = hit?.rect ?? hover;
  return (
    <>
      <div className="tut-catch" data-testid="help-sheet" onClick={(e) => setHit(find(e.clientX, e.clientY))} onMouseMove={(e) => { const f = find(e.clientX, e.clientY); setHover(f ? f.rect : null); }} />
      {r && <div className="tut-ring help" style={{ left: r.left, top: r.top, width: r.right - r.left, height: r.bottom - r.top }} />}
      <div className="tut-help-bar" data-testid="help-bar" role="status">
        <b>What’s this?</b> Click any button, box or panel to read what it does. <button type="button" className="btn small" data-testid="help-done" onClick={() => setHelpMode(false)}>Done (Esc)</button>
      </div>
      {hit && h && pos && (
        <div className="tut-card tut-help-card" role="dialog" aria-label={hit.label || h.name} data-testid="help-card" style={{ left: pos.x, top: pos.y, width: 340 }}>
          <h2>{hit.label || h.name}</h2>
          <p className="tut-body">{h.what}</p>
          {h.when && <p className="tut-body"><b>Use it when:</b> {h.when}</p>}
          {h.applies && <p className="tut-body"><b>Works on:</b> {h.applies}</p>}
          {h.how && <p className="tut-body"><b>How:</b> {h.how}</p>}
          {h.keys && <p className="tut-body"><b>Keyboard:</b> <kbd>{h.keys}</kbd></p>}
          <div className="tut-nav">
            {lesson && <button type="button" className="btn primary" data-testid="help-lesson" onClick={() => { setHelpMode(false); void startLesson(lesson.id); }}>Open lesson {lesson.number}: {lesson.title}</button>}
            <button type="button" className="btn" data-testid="help-close" onClick={() => setHit(null)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Mounted once by the application shell. Renders nothing at all while no tutorial screen is open. */
export function TutorialRoot() {
  const screen = useTutor((s) => s.screen);
  const help = useTutor((s) => s.help);
  if (screen === 'none' && !help) return null;
  return createPortal(
    <div className="tut-root" data-testid="tut-root">
      {screen === 'lesson' && <LessonOverlay />}
      {screen === 'welcome' && <Welcome />}
      {screen === 'browser' && <Browser />}
      {screen === 'complete' && <Complete />}
      {help && screen !== 'welcome' && screen !== 'browser' && screen !== 'complete' && <WhatsThis />}
    </div>, document.body);
}

/** The Help menu in the top bar. */
export function HelpMenu({ onAbout }: { onAbout: () => void }) {
  const [open, setOpen] = useState(false);
  const t = useTutor();
  const inLesson = t.screen === 'lesson';
  const go = suggestedLesson();
  const started = Object.keys(t.progress).length > 0;
  useEffect(() => { if (!open) return; const f = () => setOpen(false); window.addEventListener('click', f); return () => window.removeEventListener('click', f); }, [open]);
  const item = (id: string, label: string, sub: string, fn: () => void, disabled = false) => <button type="button" role="menuitem" data-testid={id} disabled={disabled} onClick={() => { setOpen(false); fn(); }}>{label}<small>{sub}</small></button>;
  return (
    <div className="menu">
      <button type="button" className="tb" data-testid="help-menu" aria-haspopup="menu" aria-expanded={open} title="Lessons and help" onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>Help ▾</button>
      {open && (
        <div className="menu-list right" role="menu">
          {inLesson
            ? item('help-exit', 'Exit tutorial', 'Put the practice project away and return to your own', exitTutorial)
            : item('help-start', started ? 'Resume guided tutorial' : 'Start guided tutorial', go ? `Lesson ${go.number}: ${go.title}` : '', () => { if (go) void resumeLesson(go.id); }, !go)}
          {item('help-lessons', 'Browse lessons', 'All ten lessons, with your progress', openBrowser)}
          {item('help-whats', 'What’s this?', 'Click any control to read what it does', () => setHelpMode(true))}
          {!inLesson && item('help-welcome', 'Show the welcome screen', 'The introduction shown at first start', openWelcome)}
          {item('help-about', 'About Timberwright', 'Version, limits and keyboard shortcuts', onAbout)}
        </div>
      )}
    </div>
  );
}
