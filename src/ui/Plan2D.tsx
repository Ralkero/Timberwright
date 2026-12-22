/** Lightweight plan (overhead) drawing used when 3D graphics are not available. Read-only: selection and all numeric tools still work. */
import { useMemo } from 'react';
import { worldAabb } from '../core/geometry/bounds';
import { resolveRef, refSegments } from '../core/geometry/reference';
import { materialById } from '../core/lumber/library';
import { useApp } from '../state/store';

export function Plan2D() {
  const p = useApp((s) => s.project);
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const hidden = useMemo(() => new Set(p.layers.filter((l) => l.state === 'hidden').map((l) => l.id)), [p.layers]);
  const items = useMemo(() => Object.values(p.components).filter((c) => !c.hidden && !hidden.has(c.layer)).map((c) => ({ c, b: worldAabb(c) })).sort((a, b) => a.b.max[2] - b.b.max[2]), [p.components, hidden]);
  const lines = useMemo(() => Object.values(p.references).filter((r) => !r.hidden).flatMap((r) => { const res = resolveRef(p, r.id); return res.kind === 'error' ? [] : refSegments(res); }), [p]);
  let x0 = -96, x1 = 96, y0 = -96, y1 = 96;
  if (items.length || lines.length) {
    x0 = y0 = Infinity; x1 = y1 = -Infinity;
    for (const { b } of items) { x0 = Math.min(x0, b.min[0]); x1 = Math.max(x1, b.max[0]); y0 = Math.min(y0, b.min[1]); y1 = Math.max(y1, b.max[1]); }
    for (const [a, b] of lines) for (const q of [a, b]) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  }
  const pad = Math.max(x1 - x0, y1 - y0) * 0.05 + 6;
  const sel = new Set(selection);
  // plan view: +Y (back) is drawn upward, so flip Y
  return (
    <svg className="plan2d" data-testid="plan2d" viewBox={`${x0 - pad} ${-(y1 + pad)} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`} preserveAspectRatio="xMidYMid meet" onClick={() => select([])}>
      {items.map(({ c, b }) => (
        <rect key={c.id} x={b.min[0]} y={-b.max[1]} width={Math.max(0.2, b.max[0] - b.min[0])} height={Math.max(0.2, b.max[1] - b.min[1])}
          fill={materialById(c.material).color} fillOpacity={0.85} stroke={sel.has(c.id) ? '#ff6d00' : '#3b3b3b'} strokeWidth={sel.has(c.id) ? 3 : 0.5} vectorEffect="non-scaling-stroke"
          onClick={(e) => { e.stopPropagation(); select([c.id], e.shiftKey); }}><title>{c.name}</title></rect>
      ))}
      {lines.map(([a, b], i) => <line key={i} x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} stroke="#1565c0" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}
