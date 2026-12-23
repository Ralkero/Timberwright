/**
 * Label placement in screen space. Pure: given where things project to, decide where each label sits.
 * Greedy by priority; a label that cannot be placed cleanly is dropped rather than made unreadable.
 */
export interface Pt { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }
export interface LayoutItem {
  id: string;
  w: number; h: number;
  /** Places on its own geometry where the leader may end (already projected, best first). */
  anchors: Pt[];
  /** Middle of its geometry on screen; labels are pushed away from it. */
  center: Pt;
  priority: number;
  /** Its own lines (so a label does not sit on the thing it names). */
  lines: Pt[][];
  /** Where it was last frame, to stop labels jumping about while the camera moves. */
  prev?: { dx: number; dy: number; ai: number };
  /** Must be shown if at all possible (the active request). */
  must?: boolean;
}
export interface Placed { id: string; x: number; y: number; ax: number; ay: number; dx: number; dy: number; ai: number }

const DIRS: [number, number][] = [[1, -1], [1, 1], [-1, -1], [-1, 1], [1, 0], [-1, 0], [0, -1], [0, 1], [2, -1], [-2, -1], [2, 1], [-2, 1]].map(([x, y]) => { const l = Math.hypot(x!, y!); return [x! / l, y! / l]; });
const DISTS = [30, 54, 86];
const HUGE = 1e6;

const area = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
function segHit(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}
function segBox(a: Pt, b: Pt, r: Box): boolean {
  if (Math.max(a.x, b.x) < r.left || Math.min(a.x, b.x) > r.right || Math.max(a.y, b.y) < r.top || Math.min(a.y, b.y) > r.bottom) return false;
  const inside = (p: Pt) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  if (inside(a) || inside(b)) return true;
  const tl = { x: r.left, y: r.top }, tr = { x: r.right, y: r.top }, bl = { x: r.left, y: r.bottom }, br = { x: r.right, y: r.bottom };
  return segHit(a, b, tl, tr) || segHit(a, b, tr, br) || segHit(a, b, br, bl) || segHit(a, b, bl, tl);
}
/** Thin a polyline so crossing tests stay cheap. */
export function thin(line: Pt[], max = 26): Pt[] { if (line.length <= max) return line; const out: Pt[] = []; const k = (line.length - 1) / (max - 1); for (let i = 0; i < max; i++) out.push(line[Math.round(i * k)]!); return out; }

/** Where the leader meets the label box: the nearest point on its edge to the anchor. */
export function leaderEnd(box: Box, a: Pt): Pt { return { x: Math.max(box.left, Math.min(box.right, a.x)), y: Math.max(box.top, Math.min(box.bottom, a.y)) }; }

export function placeLabels(items: LayoutItem[], bounds: Box, avoid: Box[], keepClear: Pt[] = []): Placed[] {
  const order = [...items].sort((a, b) => Number(!!b.must) - Number(!!a.must) || b.priority - a.priority);
  const placed: (Placed & { box: Box; lead: [Pt, Pt] })[] = [];
  const out: Placed[] = [];
  // every emphasised line, thinned, with its bounding box: most candidates are nowhere near most lines
  const allLines = items.map((it) => ({ id: it.id, lines: it.lines.map((l) => { const t = thin(l); let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity; for (const q of t) { if (q.x < left) left = q.x; if (q.x > right) right = q.x; if (q.y < top) top = q.y; if (q.y > bottom) bottom = q.y; } return { t, left, top, right, bottom }; }) }));
  const M = 4;
  for (const it of order) {
    let best: (Placed & { box: Box; lead: [Pt, Pt] }) | null = null, bestCost = Infinity;
    const anchors = it.anchors.slice(0, 10);
    for (let ai = 0; ai < anchors.length; ai++) {
      const a = anchors[ai]!;
      if (a.x < bounds.left + 2 || a.x > bounds.right - 2 || a.y < bounds.top + 2 || a.y > bounds.bottom - 2) continue;
      if (avoid.some((r) => a.x >= r.left && a.x <= r.right && a.y >= r.top && a.y <= r.bottom)) continue; // hidden under a card: do not point at it
      // outward = away from the middle of its own geometry
      const ox = a.x - it.center.x, oy = a.y - it.center.y, ol = Math.hypot(ox, oy);
      for (const [ux, uy] of DIRS) for (const dist of DISTS) {
        // label box centred on the end of the leader
        const cx = a.x + ux * (dist + it.w / 2 * Math.abs(ux)), cy = a.y + uy * (dist + it.h / 2 * Math.abs(uy));
        const box: Box = { left: cx - it.w / 2, top: cy - it.h / 2, right: cx + it.w / 2, bottom: cy + it.h / 2 };
        let cost = ai * 7 + (dist - DISTS[0]!) * 0.12;
        if (box.left < bounds.left + M || box.right > bounds.right - M || box.top < bounds.top + M || box.bottom > bounds.bottom - M) continue;
        let blocked = false;
        for (const r of avoid) if (area(box, r) > 0) { blocked = true; break; }
        if (blocked) continue;
        for (const p of placed) if (area(box, { left: p.box.left - 4, top: p.box.top - 4, right: p.box.right + 4, bottom: p.box.bottom + 4 }) > 0) { blocked = true; break; }
        if (blocked) continue;
        for (const k of keepClear) if (k.x > box.left - 16 && k.x < box.right + 16 && k.y > box.top - 16 && k.y < box.bottom + 16) { cost += 400; }
        if (ol > 1) cost -= ((ux * ox + uy * oy) / ol) * 14; // prefer pointing outward
        if (it.prev) { cost += Math.hypot(cx - a.x - it.prev.dx, cy - a.y - it.prev.dy) * 0.25; if (ai === it.prev.ai) cost -= 9; }
        const end = leaderEnd(box, a);
        const lead: [Pt, Pt] = [a, end];
        // crossing another label's leader, or other emphasised lines, makes the picture harder to read
        for (const p of placed) { if (segHit(lead[0], lead[1], p.lead[0], p.lead[1])) cost += 120; if (segBox(p.lead[0], p.lead[1], box)) cost += 200; }
        if (cost >= bestCost) continue; // everything below only adds
        const rl = Math.min(box.left, a.x), rt = Math.min(box.top, a.y), rr = Math.max(box.right, a.x), rb = Math.max(box.bottom, a.y);
        scan: for (const g of allLines) {
          const own = g.id === it.id;
          for (const ln of g.lines) {
            if (ln.right < rl || ln.left > rr || ln.bottom < rt || ln.top > rb) continue;
            const line = ln.t;
            for (let i = 0; i + 1 < line.length; i++) {
              const p = line[i]!, q = line[i + 1]!;
              if (segBox(p, q, box)) cost += own ? 5 : 16;
              if (!own && segHit(lead[0], lead[1], p, q)) cost += 26;
            }
            if (cost >= bestCost) break scan;
          }
        }
        if (cost < bestCost) { bestCost = cost; best = { id: it.id, x: box.left, y: box.top, ax: a.x, ay: a.y, dx: cx - a.x, dy: cy - a.y, ai, box, lead }; }
      }
    }
    if (best && bestCost < HUGE) { placed.push(best); out.push({ id: best.id, x: best.x, y: best.y, ax: best.ax, ay: best.ay, dx: best.dx, dy: best.dy, ai: best.ai }); }
  }
  return out;
}

/** Distance from a point to a polyline, in pixels. */
export function distToLine(p: Pt, line: Pt[], closed = false): number {
  let best = Infinity;
  const n = line.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = line[i]!, b = line[(i + 1) % n]!;
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}
