/**
 * Recovery actions. Each one is an ordinary command or the same store action the interface itself uses, so undo,
 * validation and lesson checks see nothing unusual. They only run from a click on a clearly named button.
 */
import { viewportRef } from '../render/viewport';
import { useApp } from '../state/store';
import { clearSpot, dismiss, pointOut, useAssist } from './store';
import type { Fix } from './types';

const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(id)}"]`) ?? document.getElementById(id);
const soon = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));

/** Scroll a real control into view, give it the keyboard focus and mark it briefly. */
export function showControl(id: string) {
  const go = () => {
    const e = byId(id); if (!e) return;
    e.scrollIntoView({ block: 'center', inline: 'nearest' });
    e.focus({ preventScroll: true });
    if (e instanceof HTMLInputElement) e.select();
    e.classList.remove('assist-flash'); void e.offsetWidth; e.classList.add('assist-flash');
    e.addEventListener('animationend', () => e.classList.remove('assist-flash'), { once: true });
  };
  if (byId(id)) go(); else { useApp.getState().set({ rightOpen: true }); soon(go); }
}
/** Is any of these pieces inside the part of the drawing that can be seen? A few projected corners; asked only when needed. */
export function onScreen(ids: string[]): boolean {
  const vp = viewportRef.current; if (!vp) return true;
  const r = vp.screenRectOf(ids.filter((id) => vp.isDrawn(id))); if (!r) return false;
  const h = vp.host.getBoundingClientRect();
  return Math.min(r.right, h.right) - Math.max(r.left, h.left) > 6 && Math.min(r.bottom, h.bottom) - Math.max(r.top, h.top) > 6;
}

export function runFix(f: Fix) {
  const s = useApp.getState(), vp = viewportRef.current;
  switch (f.do) {
    case 'select': if (s.pick) s.requestPick(null); clearSpot(); s.select(f.ids.filter((id) => s.project.components[id])); break;
    case 'clear': s.select([]); break;
    case 'highlight':
      if (f.control) showControl(f.control);
      if (f.ids?.length) { if (!onScreen(f.ids)) vp?.fit(f.ids); pointOut(f.ids, f.note); }
      return; // the note stays: the thing pointed at still has to be clicked
    case 'openDetails': s.set({ rightOpen: true }); break;
    case 'openProject': s.set({ leftOpen: true }); if (f.tab) { const t = f.tab; soon(() => byId(`left-tab-${t}`)?.click()); } return;
    case 'ribbon': s.set({ ribbon: f.tab }); break;
    case 'tool': s.setTool(f.tool); s.set({ rightOpen: true }); if (f.from) useAssist.setState({ returnTo: f.from }); break;
    case 'showLayer': s.dispatch({ type: 'setLayerState', layerId: f.layerId, state: 'visible' }, 'Layer'); break;
    case 'showPieces': s.dispatch({ type: 'setHidden', ids: f.ids, hidden: false }, 'Unhide'); break;
    case 'showAll': s.set({ isolate: null }); break;
    case 'shaded': s.set({ displayMode: 'shaded' }); break;
    case 'focus': vp?.fit(f.ids); break;
    case 'fitAll': vp?.fit(); break;
    case 'unlock': s.dispatch({ type: 'setLocked', ids: f.ids, locked: false }, 'Unlock'); break;
    case 'command': s.dispatch(f.cmd, f.label); break;
    case 'undo': s.undo(); break;
    case 'redo': s.redo(); break;
    case 'field': showControl(f.id); return;
    case 'press': byId(f.id)?.click(); return;
    case 'stopPick': s.setTool('select'); break;
    case 'showMe': case 'resetStep': return; // carried out by the tutorial card
  }
  if (useAssist.getState().active && f.do !== 'unlock' && f.do !== 'select') dismiss();
}
