/**
 * The label layer: draws annotations over the 3D view as SVG strokes and HTML labels.
 *
 * Imperative on purpose. It composes its list only when a source, the selection or the project changes, and
 * re-projects only when the 3D view has actually drawn a frame (the view renders on demand, so an idle screen
 * costs nothing). No React state changes per frame, no WebGL objects, no text meshes.
 */
import type { Vec3 } from '../core/math';
import { useApp, type AppState } from '../state/store';
import type { Viewport } from '../render/viewport';
import { geoKey, shapeOf, type Shape } from './geometry';
import { distToLine, leaderEnd, placeLabels, type Box, type LayoutItem, type Pt } from './layout';
import { registry, useLabels } from './store';
import type { Annot, Geo, Role, Slot } from './types';

const SVG = 'http://www.w3.org/2000/svg';
const ICON: Record<Role, string> = { primary: '●', secondary: '◆', guide: '✛', subject: '■', fresh: '✦', candidate: '○', requested: '➤', keep: '✓', waste: '✕', measure: '↔' };
const REF_KIND: Record<string, string> = { point: 'Point', line: 'Line', rect: 'Rectangle', circle: 'Circle', arc: 'Arc', polygon: 'Polygon', ngon: 'Regular polygon', offset: 'Offset line', radial: 'Radial lines', plane: 'Cutting plane', elevation: 'Level line' };
const fieldsOf = (a: Annot): string[] => (a.field ? (Array.isArray(a.field) ? a.field : [a.field]) : []);

interface Item {
  a: Annot; shape: Shape; key: string;
  g: SVGGElement; casing: SVGPathElement; stroke: SVGPathElement; main: SVGPathElement; leader: SVGLineElement; dot: SVGCircleElement;
  el: HTMLElement; text: string; w: number; h: number;
  lines: Pt[][]; closed: boolean[]; anchor: Pt | null; shown: boolean; prev?: { dx: number; dy: number; ai: number };
}

export class LabelLayer {
  private root: HTMLDivElement; private svg: SVGSVGElement; private labels: HTMLDivElement; private banner: HTMLDivElement;
  private items = new Map<string, Item>();
  private offs: (() => void)[] = [];
  private live: (() => void)[] = [];
  private hoverKey: string | null = null;
  private field: { focus: string | null; hover: string | null } = { focus: null, hover: null };
  private linked: Element[] = [];
  private composeQueued = false; private drawQueued = 0;
  private disposed = false;
  private bannerText = '';
  /** Counters for tests and the performance panel. */
  stats = { composes: 0, draws: 0, lastDrawMs: 0 };

  constructor(private vp: Viewport) {
    this.root = document.createElement('div'); this.root.className = 'ann-root'; this.root.setAttribute('data-testid', 'ann-root');
    this.svg = document.createElementNS(SVG, 'svg'); this.svg.setAttribute('class', 'ann-svg'); this.svg.setAttribute('aria-hidden', 'true');
    this.labels = document.createElement('div'); this.labels.className = 'ann-labels';
    this.banner = document.createElement('div'); this.banner.className = 'ann-banner'; this.banner.setAttribute('role', 'status'); this.banner.setAttribute('data-testid', 'ann-banner'); this.banner.hidden = true;
    this.root.append(this.svg, this.labels, this.banner);
    vp.host.appendChild(this.root);
    let prev = useApp.getState();
    this.offs.push(
      registry.subscribe(() => this.queueCompose()),
      useLabels.subscribe(() => this.queueCompose()),
      useApp.subscribe((s) => {
        const p = prev; prev = s;
        if (s.project !== p.project || s.selection !== p.selection || s.selectedRef !== p.selectedRef || s.pick !== p.pick || s.practice !== p.practice) this.queueCompose();
      }),
    );
    vp.labelClick = (ev) => this.clickAt(ev);
    this.offs.push(() => { vp.labelClick = null; });
    this.queueCompose();
  }

  dispose() { this.disposed = true; clearTimeout(this.again); this.sleep(); for (const o of this.offs) o(); this.vp.setRefDim(false); this.root.remove(); }
  /** Ask for a redraw (something outside the 3D view moved — a tutorial card, for instance). */
  refresh() { this.queueDraw(); clearTimeout(this.again); this.again = window.setTimeout(() => this.queueDraw(), 420); /* once more when the card has finished gliding */ }
  private again = 0;
  private lastW = 0;
  /** Number of labels on screen (tests). */
  get count() { let n = 0; for (const it of this.items.values()) if (it.shown) n++; return n; }

  // ───────────────────────── composing: which annotations, in what role ─────────────────────────
  private queueCompose() { if (this.composeQueued || this.disposed) return; this.composeQueued = true; queueMicrotask(() => { this.composeQueued = false; if (!this.disposed) this.compose(); }); }

  private activeField(): string | null { return this.field.focus ?? this.field.hover; }
  private activeSlot(slots: Slot[]): Slot | null {
    const f = this.field.focus, h = this.field.hover;
    return slots.find((s) => s.field === f) ?? slots.find((s) => s.field === h) ?? slots.find((s) => s.auto && !s.value) ?? null;
  }

  private gather(s: AppState): { list: Annot[]; banner: string; dim: boolean } {
    const { mode, hidden } = useLabels.getState();
    const none = { list: [], banner: '', dim: false };
    if (hidden || mode === 'off') return none;
    const p = s.project;
    const list: Annot[] = [], byGeo = new Map<string, Annot>();
    const add = (a: Annot): Annot => {
      const k = geoKey(a.geo), had = byGeo.get(k);
      if (!had) { list.push(a); byGeo.set(k, a); return a; }
      // the same thing named twice shares one label: the first keeps its name, the second adds what it knows
      if (!had.note && a.note) had.note = a.note;
      if (!had.tag && a.tag) had.tag = a.tag;
      if (!had.onSelect && a.onSelect) { had.onSelect = a.onSelect; had.hint = a.hint; }
      if (a.field) had.field = [...fieldsOf(had), ...fieldsOf(a)];
      had.priority = Math.max(had.priority ?? 5, a.priority ?? 5);
      if (had.quiet && !a.quiet) had.quiet = false;
      if (had.hoverOnly && !a.hoverOnly) { had.hoverOnly = false; had.role = a.role; }
      return had;
    };
    let banner = '', dim = false;
    const contextual = mode === 'auto' || (mode === 'tutorial' && s.practice);
    if (contextual) {
      const slots = registry.slots().filter((sl) => !sl.value || p.references[sl.value]);
      const active = s.pick ? null : this.activeSlot(slots);
      const actF = this.activeField();
      slots.forEach((sl, i) => {
        if (!sl.value || (sl.passive && sl.field !== actF)) return;
        add({ key: `slot:${sl.field}`, geo: { ref: sl.value, ...(sl.index !== undefined ? { index: sl.index } : {}) }, tag: sl.label, label: p.references[sl.value]!.name, role: sl.role, accepted: true, field: sl.field, bias: i * 0.31, priority: 8, ...(sl.note ? { note: sl.note } : {}) });
      });
      if (active) {
        const ok = new Set(active.candidates.map((c) => c.id));
        // when a lesson says which one to choose, the other possibilities keep quiet until pointed at
        const led = !!registry.tutorial()?.labels.some((t) => t.choose === active.field && (!t.as || t.as === active.label));
        for (const c of active.candidates) {
          if (c.id === active.value || !p.references[c.id]) continue;
          add({ key: `cand:${c.id}`, geo: { ref: c.id }, label: c.name, role: 'candidate', onSelect: () => active.onPick(c.id), hint: `Click to use as ${active.label}`, quiet: !!active.value || led, priority: 6, bias: 0.17 + list.length * 0.23 });
        }
        for (const r of Object.values(p.references)) if (!ok.has(r.id) && !r.hidden && r.id !== active.value) add({ key: `no:${r.id}`, geo: { ref: r.id }, label: r.name, note: `Cannot be used as ${active.label}`, role: 'waste', hoverOnly: true, priority: 1 });
        if (!active.value && active.candidates.length) banner = `${active.label}: click a labelled line in the drawing, or choose it from the list`;
        // (nothing drawn yet that can be used: the tool's own panel says so and offers to draw it)
      }
      const act = this.activeField();
      // while a lesson is asking for another piece to be selected, the tool's names for the present one would contradict it
      for (const a of registry.annots(registry.tutorial()?.mute ? 'assist' : undefined)) { if (a.when === 'active' && !(act && fieldsOf(a).includes(act))) continue; add({ ...a }); }
      const tut = registry.tutorial();
      const nextSlot = tut ? tut.labels.map((t) => (t.choose && 'ref' in t.geo ? { t, sl: slots.find((x) => x.field === t.choose && (!t.as || x.label === t.as)) } : null)).find((x) => x && x.sl && x.sl.value !== ('ref' in x.t.geo ? x.t.geo.ref : ''))?.sl : undefined;
      if (tut) {
        dim = tut.dimOthers;
        for (const t of tut.labels) {
          const refId = 'ref' in t.geo ? t.geo.ref : null;
          const own = refId ? p.references[refId]?.name : 'piece' in t.geo ? p.components[t.geo.piece]?.name : undefined;
          const had = byGeo.get(geoKey(t.geo));
          // the field must be the one the lesson means: another form may reuse the same control id
          const slot = t.choose ? slots.find((sl) => sl.field === t.choose && (!t.as || sl.label === t.as)) : undefined;
          if (slot && refId && slot.value === refId && had) { if (t.note) had.note = t.note; had.verdict = 'match'; continue; }
          if (slot && refId && slot.value !== refId) {
            // the form holds something else for this field: that is a choice, not a correct one — no green check
            const held = slot.value ? list.find((x) => x.key === `slot:${slot.field}`) : undefined;
            if (held) { held.accepted = false; held.verdict = 'mismatch'; held.note = `Chosen, but this step asks for ${own ?? 'a different one'}`; }
            // the one the lesson wants next: the field in use, or else the first one still to be chosen
            const isActive = active ? active.field === slot.field : !s.pick && slot === nextSlot;
            if (isActive && !active) banner = `${slot.label}: click the highlighted line in the drawing, or choose it from the list`;
            const a = add({ key: `tut:${geoKey(t.geo)}`, geo: t.geo, label: t.label ?? own ?? '', role: 'candidate', priority: 6, ...(t.bias !== undefined ? { bias: t.bias } : {}) });
            a.role = isActive ? 'requested' : 'candidate';
            a.tag = isActive ? `Choose as ${slot.label}` : `Then: ${slot.label}`;
            if (t.note) a.note = t.note;
            a.quiet = false; a.hoverOnly = false; a.priority = isActive ? 10 : 7;
            a.onSelect = () => slot.onPick(refId); a.hint = `Click to use as ${slot.label}`;
            continue;
          }
          const a = add({ key: `tut:${geoKey(t.geo)}`, geo: t.geo, label: t.label ?? own ?? '', role: t.role ?? 'guide', priority: t.priority ?? 7, ...(t.pick ? { pick: true } : {}), ...(t.n !== undefined ? { n: t.n } : {}), ...(t.quiet ? { quiet: true } : {}), ...(t.bias !== undefined ? { bias: t.bias } : {}), ...(t.field ? { field: t.field } : {}) });
          if (t.note) a.note = t.note;
          if (had && t.label && had.hoverOnly) had.label = t.label;
          if (t.pick) { a.pick = true; if (t.n !== undefined) a.n = t.n; if (t.label) a.label = t.label; }
        }
      }
    }
    // the selection: a selected layout line always says what it is; pieces only in "Selected objects" mode
    if (mode === 'auto' || mode === 'selected') {
      const r = s.selectedRef ? p.references[s.selectedRef] : undefined;
      if (r && (mode === 'selected' || (s.tool === 'select' && !registry.tutorial()))) add({ key: `sel:${r.id}`, geo: { ref: r.id }, label: r.name, note: `Selected · ${REF_KIND[r.type] ?? 'Layout'}`, role: 'subject', priority: 4 });
    }
    if (mode === 'selected') {
      const ids = s.selection.filter((id) => p.components[id]);
      if (ids.length && ids.length <= 4) for (const id of ids) add({ key: `sel:${id}`, geo: { piece: id }, label: p.components[id]!.name, note: 'Selected', role: 'subject', priority: 4 });
      else if (ids.length) add({ key: 'sel:group', geo: { pieces: ids }, label: `${ids.length} pieces selected`, role: 'subject', priority: 4 });
    }
    return { list: list.filter((a) => a.label), banner, dim };
  }

  private compose() {
    this.stats.composes++;
    const s = useApp.getState();
    const { list, banner, dim } = this.gather(s);
    const seen = new Set<string>();
    for (const a of list) {
      let shape: Shape | null = null;
      try { shape = shapeOf(s.project, a.geo, a.bias ?? 0); } catch { shape = null; }
      if (!shape) continue; // points at something that no longer exists: no label
      seen.add(a.key);
      let it = this.items.get(a.key);
      if (!it) { it = this.make(a.key); this.items.set(a.key, it); }
      it.a = a; it.shape = shape;
      this.fill(it);
    }
    for (const [k, it] of this.items) if (!seen.has(k)) { it.g.remove(); it.el.remove(); this.items.delete(k); }
    if (this.hoverKey && !this.items.has(this.hoverKey)) this.hoverKey = null;
    this.bannerText = banner;
    this.vp.setRefDim(dim && this.items.size > 0);
    // listen to the page only while there is something to show or a form field to link
    const need = this.items.size > 0 || registry.slots().length > 0 || registry.annots().some((a) => a.when === 'active');
    if (need) this.wake(); else this.sleep();
    this.draw();
  }

  private make(key: string): Item {
    const g = document.createElementNS(SVG, 'g');
    const mk = <K extends 'path' | 'line' | 'circle'>(tag: K, cls: string) => { const e = document.createElementNS(SVG, tag); e.setAttribute('class', cls); g.appendChild(e); return e; };
    const casing = mk('path', 'ann-casing'), stroke = mk('path', 'ann-stroke'), main = mk('path', 'ann-main'), leader = mk('line', 'ann-leader'), dot = mk('circle', 'ann-dot');
    this.svg.appendChild(g);
    const el = document.createElement('div');
    el.addEventListener('pointerenter', () => this.setHover(key));
    el.addEventListener('pointerleave', () => { if (this.hoverKey === key) this.setHover(null); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => { e.stopPropagation(); this.activate(key, e); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.activate(key); } });
    this.labels.appendChild(el);
    return { a: null as unknown as Annot, shape: null as unknown as Shape, key, g, casing, stroke, main, leader, dot, el, text: '', w: 0, h: 0, lines: [], closed: [], anchor: null, shown: false };
  }

  private selectable(a: Annot): boolean { return !!a.onSelect || (!!a.pick && !!useApp.getState().pick); }

  private fill(it: Item) {
    const a = it.a, sel = this.selectable(a);
    const text = [a.role, a.tag ?? '', a.label, a.note ?? '', a.accepted ? 'y' : '', a.verdict ?? '', sel ? `s${a.hint ?? ''}` : '', a.n ?? ''].join('|');
    it.g.setAttribute('class', `ann-g role-${a.role}`);
    if (text === it.text) return;
    it.text = text;
    const el = it.el;
    el.className = `ann-label role-${a.role}${sel ? ' selectable' : ''}${a.accepted ? ' accepted' : ''}${a.verdict === 'mismatch' ? ' rejected' : ''}`;
    el.setAttribute('data-testid', 'ann-label'); el.setAttribute('data-key', a.key); el.setAttribute('data-role', a.role); el.setAttribute('data-geo', geoKey(a.geo));
    el.setAttribute('data-label', a.label);
    if (a.tag) el.setAttribute('data-tag', a.tag); else el.removeAttribute('data-tag');
    if (a.accepted) el.setAttribute('data-accepted', 'true'); else el.removeAttribute('data-accepted');
    if (a.verdict) el.setAttribute('data-verdict', a.verdict); else el.removeAttribute('data-verdict');
    if (sel) { el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', `${a.tag ? `${a.tag}: ` : ''}${a.label}${a.note ? `, ${a.note}` : ''}. ${a.hint ?? 'Click to choose'}`); }
    else { el.removeAttribute('role'); el.removeAttribute('tabindex'); el.removeAttribute('aria-label'); }
    el.textContent = '';
    const span = (cls: string, t: string) => { const e = document.createElement('span'); e.className = cls; e.textContent = t; return e; };
    const icon = span('ann-icon', a.n !== undefined ? String(a.n) : a.verdict === 'mismatch' ? '✗' : a.accepted ? '✓' : ICON[a.role]); icon.setAttribute('aria-hidden', 'true');
    const body = document.createElement('span'); body.className = 'ann-body';
    // the check means "this is what the form holds"; in a lesson it also says whether that is the one asked for
    if (a.tag) body.appendChild(span('ann-tag', a.verdict === 'mismatch' ? `${a.tag} ✗ not this one` : a.accepted ? `${a.tag} ✓ ${a.verdict === 'match' ? 'as the step asks' : 'chosen'}` : a.tag));
    body.appendChild(span('ann-name', a.label));
    if (a.note) body.appendChild(span('ann-note', a.note));
    if (sel) body.appendChild(span('ann-hint', a.hint ?? 'Click to choose'));
    el.append(icon, body);
    it.w = 0; it.el.classList.remove('ann-compact'); // measure again, full size
  }

  // ───────────────────────── page listeners (only while labels or linked fields exist) ─────────────────────────
  private wake() {
    if (this.live.length) return;
    const fieldOf = (t: EventTarget | null): string | null => {
      const el = t instanceof Element ? t : null; if (!el) return null;
      const known = new Set<string>(); for (const sl of registry.slots()) known.add(sl.field); for (const a of registry.annots()) for (const f of fieldsOf(a)) known.add(f); const tut = registry.tutorial(); if (tut) for (const l of tut.labels) for (const f of l.field ? (Array.isArray(l.field) ? l.field : [l.field]) : []) known.add(f);
      if (!known.size) return null;
      const own = el.closest('[data-testid]')?.getAttribute('data-testid');
      if (own && known.has(own)) return own;
      // the field's own caption counts as the field
      const row = el.closest('.field');
      if (row) for (const c of row.querySelectorAll('[data-testid]')) { const id = c.getAttribute('data-testid')!; if (known.has(id)) return id; }
      return null;
    };
    const setField = (k: 'focus' | 'hover', v: string | null) => { if (this.field[k] === v) return; this.field[k] = v; this.queueCompose(); };
    const onIn = (e: Event) => setField('focus', fieldOf(e.target));
    const onOut = () => setField('focus', null);
    const onOver = (e: Event) => { if (e.target instanceof Node && this.root.contains(e.target)) return; setField('hover', fieldOf(e.target)); };
    const onMove = (e: PointerEvent) => { if (e.buttons === 0) this.hoverAt(e); };
    const onLeave = () => this.setHover(null);
    const c = this.vp.canvas;
    document.addEventListener('focusin', onIn); document.addEventListener('focusout', onOut); document.addEventListener('pointerover', onOver);
    c.addEventListener('pointermove', onMove); c.addEventListener('pointerleave', onLeave);
    const offFrame = this.vp.onFrame(() => this.draw());
    this.live = [() => document.removeEventListener('focusin', onIn), () => document.removeEventListener('focusout', onOut), () => document.removeEventListener('pointerover', onOver), () => c.removeEventListener('pointermove', onMove), () => c.removeEventListener('pointerleave', onLeave), offFrame];
  }
  private sleep() { for (const o of this.live) o(); this.live = []; this.field = { focus: null, hover: null }; this.unlink(); cancelAnimationFrame(this.drawQueued); this.drawQueued = 0; }
  get awake() { return this.live.length > 0; }

  // ───────────────────────── hover and click ─────────────────────────
  private nearest(ev: { clientX: number; clientY: number }, want: (it: Item) => boolean): Item | null {
    const r = this.vp.canvas.getBoundingClientRect(); const p = { x: ev.clientX - r.left, y: ev.clientY - r.top };
    let best: Item | null = null, bd = 10;
    for (const it of this.items.values()) {
      if (!want(it)) continue;
      let d = Infinity;
      it.lines.forEach((l, i) => { d = Math.min(d, distToLine(p, l, it.closed[i])); });
      if (it.shape.dot && it.anchor) d = Math.min(d, Math.hypot(p.x - it.anchor.x, p.y - it.anchor.y) - 4);
      // something that can be chosen wins over something that only explains
      const adj = d - (it.a.onSelect ? 2 : 0) - (it.a.priority ?? 5) * 0.1;
      if (d < 10 && adj < bd) { bd = adj; best = it; }
    }
    return best;
  }
  private hoverAt(ev: PointerEvent) {
    if (useApp.getState().pick) { if (this.hoverKey) this.setHover(null); return; }
    const it = this.nearest(ev, () => true);
    this.setHover(it ? it.key : null);
    if (it?.a.onSelect) this.vp.canvas.style.cursor = 'pointer';
  }
  private setHover(key: string | null) { if (key === this.hoverKey) return; this.hoverKey = key; this.queueDraw(); }
  private clickAt(ev: { clientX: number; clientY: number }): boolean {
    const it = this.nearest(ev, (x) => !!x.a.onSelect || !!x.a.hoverOnly);
    if (!it) return false;
    if (it.a.onSelect) { it.a.onSelect(); return true; }
    useApp.getState().toast('warn', `"${it.a.label}": ${(it.a.note ?? 'cannot be used here').replace(/^C/, 'c')}.`);
    return true;
  }
  /** A label was clicked (or Enter pressed on it). Goes through the same path as the control or the drawing. */
  private activate(key: string, ev?: MouseEvent) {
    const it = this.items.get(key); if (!it) return;
    if (it.a.onSelect) { it.a.onSelect(); return; }
    if (it.a.pick && it.anchor && useApp.getState().pick) { const r = this.vp.canvas.getBoundingClientRect(); this.vp.pickAtClient(r.left + it.anchor.x, r.top + it.anchor.y); return; }
    // a label that is only a name must not keep the user from clicking the lumber behind it
    if (ev && !useApp.getState().pick) this.vp.selectAt(ev);
  }
  private unlink() { for (const e of this.linked) e.classList.remove('ann-linked'); this.linked = []; }
  private link(a: Annot | null) {
    this.unlink(); if (!a) return;
    const ids = [...fieldsOf(a)];
    if ('ref' in a.geo) ids.push(`ref-row-${a.label}`); if ('piece' in a.geo) ids.push(`part-row-${a.label}`);
    if (a.key.startsWith('cand:') || a.role === 'requested') { const sl = this.activeSlot(registry.slots()); if (sl) ids.push(sl.field); }
    for (const id of ids) for (const e of document.querySelectorAll(`[data-testid="${CSS.escape(id)}"]`)) { e.classList.add('ann-linked'); this.linked.push(e); }
  }

  // ───────────────────────── drawing ─────────────────────────
  private queueDraw() { if (this.drawQueued || this.disposed) return; this.drawQueued = requestAnimationFrame(() => { this.drawQueued = 0; this.draw(); }); }

  private avoid(host: DOMRect): { boxes: Box[]; dots: Pt[] } {
    const boxes: Box[] = [], dots: Pt[] = [];
    const W = host.width, H = host.height;
    for (const e of document.querySelectorAll('.tut-card, .assist-bar, .vp-tools, .vp-banner, .vp-note, .vp-compass, .ann-banner:not([hidden]), .vp-label, .tut-help-bar')) {
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const b = { left: r.left - host.left - 6, top: r.top - host.top - 6, right: r.right - host.left + 6, bottom: r.bottom - host.top + 6 };
      if (b.right > 0 && b.left < W && b.bottom > 0 && b.top < H) boxes.push(b);
    }
    for (const e of document.querySelectorAll('.tut-dot')) { const r = e.getBoundingClientRect(); dots.push({ x: r.left + r.width / 2 - host.left, y: r.top + r.height / 2 - host.top }); }
    return { boxes, dots };
  }

  private draw() {
    if (this.disposed) return;
    const t0 = performance.now();
    this.stats.draws++;
    const host = this.vp.host.getBoundingClientRect();
    const W = host.width, H = host.height;
    const showBanner = !!this.bannerText && !useApp.getState().pick;
    if (this.banner.hidden === showBanner || this.banner.textContent !== this.bannerText) { this.banner.hidden = !showBanner; this.banner.textContent = this.bannerText; }
    if (!this.items.size) { this.unlink(); return; }
    const act = this.activeField();
    const hot = new Set<string>();
    for (const it of this.items.values()) if (it.key === this.hoverKey || (act && fieldsOf(it.a).includes(act))) hot.add(it.key);
    const anyHot = hot.size > 0;
    const proj = (p: Vec3) => this.vp.projectPoint(p);
    const layout: LayoutItem[] = [];
    for (const it of this.items.values()) {
      const a = it.a, isHot = hot.has(it.key);
      // project the lines; drop any stretch that passes behind the camera
      it.lines = []; it.closed = [];
      let d = '', dm = '';
      for (const path of it.shape.paths) {
        let cur: Pt[] = [], whole = true;
        const flush = () => { if (cur.length > 1) { it.lines.push(cur); it.closed.push(false); const s = 'M' + cur.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L'); if (path.main) dm += s; d += s; } cur = []; };
        const n = path.pts.length;
        for (let i = 0; i < n + (path.closed ? 1 : 0); i++) { const q = proj(path.pts[i % n]!); if (q.behind || Math.abs(q.x) > 20000 || Math.abs(q.y) > 20000) { whole = false; flush(); } else cur.push({ x: q.x, y: q.y }); }
        void whole; flush();
      }
      const anchors = it.shape.anchors.map(proj).filter((q) => !q.behind).map((q) => ({ x: q.x, y: q.y }));
      const visible = !(a.hoverOnly && !isHot);
      it.g.style.display = visible ? '' : 'none';
      it.g.classList.toggle('hot', isHot); it.g.classList.toggle('faded', anyHot && !isHot);
      it.el.classList.toggle('hot', isHot); it.el.classList.toggle('faded', anyHot && !isHot);
      it.casing.setAttribute('d', d); it.stroke.setAttribute('d', d); it.main.setAttribute('d', dm);
      if (it.shape.arrow && it.lines[0] && it.lines[0].length > 1) {
        const l = it.lines[0], e = l[l.length - 1]!, b = l[l.length - 2]!, ang = Math.atan2(e.y - b.y, e.x - b.x), k = 11;
        const head = `M${(e.x - k * Math.cos(ang - 0.45)).toFixed(1)} ${(e.y - k * Math.sin(ang - 0.45)).toFixed(1)}L${e.x.toFixed(1)} ${e.y.toFixed(1)}L${(e.x - k * Math.cos(ang + 0.45)).toFixed(1)} ${(e.y - k * Math.sin(ang + 0.45)).toFixed(1)}`;
        it.casing.setAttribute('d', d + head); it.stroke.setAttribute('d', d + head);
      }
      const wantLabel = visible && !(a.quiet && !isHot) && anchors.length > 0;
      if (wantLabel) {
        if (!it.w) { it.el.style.display = ''; it.el.style.visibility = 'hidden'; it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; it.el.style.visibility = ''; }
        const c = proj(it.shape.center);
        layout.push({ id: it.key, w: it.w, h: it.h, anchors, center: { x: c.x, y: c.y }, priority: (a.priority ?? 5) + (isHot ? 20 : 0), lines: it.lines, must: isHot || a.role === 'requested', ...(it.prev ? { prev: it.prev } : {}) });
      }
      it.shown = false;
    }
    const { boxes, dots } = this.avoid(host);
    const bounds = { left: 0, top: 0, right: W, bottom: H };
    let placed = placeLabels(layout, bounds, boxes, dots);
    // No room for the label that is being asked for (small window, big card): try it again in its short form —
    // name and heading only — before giving up on it.
    const tight = layout.filter((l) => l.must && !placed.some((q) => q.id === l.id) && !this.items.get(l.id)!.el.classList.contains('ann-compact'));
    if (tight.length) {
      for (const l of tight) { const el = this.items.get(l.id)!.el; el.classList.add('ann-compact'); el.style.display = ''; el.style.visibility = 'hidden'; l.w = el.offsetWidth; l.h = el.offsetHeight; el.style.visibility = ''; const it = this.items.get(l.id)!; it.w = l.w; it.h = l.h; }
      placed = placeLabels(layout, bounds, boxes, dots);
    }
    if (W !== this.lastW) { if (this.lastW) for (const it of this.items.values()) if (it.el.classList.contains('ann-compact')) { it.el.classList.remove('ann-compact'); it.w = 0; this.queueDraw(); } this.lastW = W; }
    for (const p of placed) {
      const it = this.items.get(p.id)!;
      it.shown = true; it.prev = { dx: p.dx, dy: p.dy, ai: p.ai }; it.anchor = { x: p.ax, y: p.ay };
      it.el.style.display = ''; it.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      it.el.setAttribute('data-ax', p.ax.toFixed(1)); it.el.setAttribute('data-ay', p.ay.toFixed(1));
      const end = leaderEnd({ left: p.x, top: p.y, right: p.x + it.w, bottom: p.y + it.h }, { x: p.ax, y: p.ay });
      it.leader.setAttribute('x1', p.ax.toFixed(1)); it.leader.setAttribute('y1', p.ay.toFixed(1)); it.leader.setAttribute('x2', end.x.toFixed(1)); it.leader.setAttribute('y2', end.y.toFixed(1));
      it.leader.style.display = ''; it.dot.style.display = '';
      it.dot.setAttribute('cx', p.ax.toFixed(1)); it.dot.setAttribute('cy', p.ay.toFixed(1)); it.dot.setAttribute('r', it.shape.dot ? '6' : '4.5');
    }
    for (const it of this.items.values()) if (!it.shown) {
      it.el.style.display = 'none'; it.leader.style.display = 'none';
      // a point keeps its marker even when its label had to be dropped
      const q = it.shape.dot ? proj(it.shape.dot) : null;
      if (q && !q.behind && it.g.style.display !== 'none') { it.dot.style.display = ''; it.dot.setAttribute('cx', q.x.toFixed(1)); it.dot.setAttribute('cy', q.y.toFixed(1)); it.dot.setAttribute('r', '6'); it.anchor = { x: q.x, y: q.y }; }
      else { it.dot.style.display = 'none'; if (!q) it.anchor = null; }
    }
    const hov = this.hoverKey ? this.items.get(this.hoverKey) : null;
    this.link(hov ? hov.a : null);
    this.stats.lastDrawMs = performance.now() - t0;
  }

  /** World points of everything labelled at the moment (for bringing it into view). Things shown only on hover are left out. */
  points(): Vec3[] {
    const pts: Vec3[] = [];
    for (const it of this.items.values()) if (!it.a.hoverOnly && it.a.when !== 'active') { for (const p of it.shape.paths) pts.push(...p.pts); if (it.shape.dot) pts.push(it.shape.dot); }
    return pts;
  }
  /** Geometry a label points at, as the layer sees it (tests). */
  describe(): { key: string; label: string; tag: string | null; role: Role; geo: Geo; shown: boolean; anchor: Pt | null; accepted: boolean; selectable: boolean }[] {
    return [...this.items.values()].map((it) => ({ key: it.key, label: it.a.label, tag: it.a.tag ?? null, role: it.a.role, geo: it.a.geo, shown: it.shown, anchor: it.anchor, accepted: !!it.a.accepted, selectable: this.selectable(it.a) }));
  }
}

export const labelLayerRef: { current: LabelLayer | null } = { current: null };
