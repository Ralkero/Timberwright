/** Material inventory generated from the construction model. A component list — NOT an optimised purchasing list. */
import { lookupLumber, materialById, stockLengthFor } from '../lumber/library';
import { KIND_LABEL, type Component, type Project } from '../model/types';
import { describeOp } from '../geometry/machining';
import { evaluate } from '../geometry/solid';
import { formatLength } from '../units/length';

export interface InventoryRow {
  id: string; name: string; kind: string; nominal: string;
  actualThickness: number; actualWidth: number;
  /** Length of the original stock the piece is modelled from. */
  stockLength: number;
  /** Overall finished length after cuts, along the piece. */
  finishedLength: number;
  material: string; assembly: string; cuts: string; reference: boolean;
  /** Smallest standard retail length this piece could be cut from (estimate only). */
  suggestedStock?: number;
}
export interface InventorySummaryRow { nominal: string; material: string; count: number; totalFinished: number; totalStock: number }

export function isReferenceComponent(p: Project, c: Component): boolean {
  let a = c.assemblyId ? p.assemblies[c.assemblyId] : undefined;
  for (let i = 0; a && i < 20; i++) { if (a.reference) return true; a = a.parentId ? p.assemblies[a.parentId] : undefined; }
  return false;
}

export function buildInventory(p: Project, opts: { includeReference?: boolean } = {}): InventoryRow[] {
  const fmt = (x: number) => formatLength(x, { precision: p.settings.displayPrecision === 'decimal' ? 16 : p.settings.displayPrecision, style: 'in' });
  const rows: InventoryRow[] = [];
  for (const c of Object.values(p.components)) {
    const reference = isReferenceComponent(p, c);
    if (reference && !opts.includeReference) continue;
    const r = evaluate(c.stock, c.ops);
    const finished = r.max[0] - r.min[0];
    const active = c.ops.filter((o) => o.enabled && o.type !== 'keepPiece');
    rows.push({
      id: c.id, name: c.name, kind: KIND_LABEL[c.kind], nominal: c.nominal ? c.nominal.replace('x', '×') : c.stock.shape === 'box' ? 'custom' : c.stock.shape === 'round' ? 'round' : 'tube',
      actualThickness: c.stock.thickness, actualWidth: c.stock.width, stockLength: c.stock.length, finishedLength: finished,
      material: materialById(c.material).name, assembly: c.assemblyId ? p.assemblies[c.assemblyId]?.name ?? '' : '',
      cuts: active.map((o) => describeOp(o, fmt)).join('; '), reference,
      ...(c.nominal && lookupLumber(c.nominal) ? { suggestedStock: stockLengthFor(finished) } : {}),
    });
  }
  return rows;
}

export function summarizeInventory(rows: InventoryRow[]): InventorySummaryRow[] {
  const map = new Map<string, InventorySummaryRow>();
  for (const r of rows) {
    if (r.reference) continue;
    const key = `${r.nominal}|${r.material}`;
    const s = map.get(key) ?? { nominal: r.nominal, material: r.material, count: 0, totalFinished: 0, totalStock: 0 };
    s.count++; s.totalFinished += r.finishedLength; s.totalStock += r.stockLength;
    map.set(key, s);
  }
  return [...map.values()].sort((a, b) => a.nominal.localeCompare(b.nominal, undefined, { numeric: true }));
}

const csvCell = (x: string | number) => { const s = String(x); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function inventoryCsv(p: Project, rows: InventoryRow[]): string {
  const lines: string[] = [];
  lines.push(csvCell(`Timberwright material inventory — ${p.name}`));
  if (p.preliminary) lines.push(csvCell('PRELIMINARY — based on unverified measurements. Not a purchasing list. Verify on site before ordering or cutting.'));
  lines.push(csvCell('Lengths in inches. "Modeled stock length" is the length of the piece as drawn; "Finished length" is after cuts; "Suggested retail length" is an estimate only (no waste or offcut optimisation).'));
  lines.push(['Component ID', 'Name', 'Type', 'Nominal size', 'Actual thickness (in)', 'Actual width (in)', 'Modeled stock length (in)', 'Finished length (in)', 'Suggested retail length (ft)', 'Quantity', 'Material', 'Assembly', 'Cuts'].map(csvCell).join(','));
  for (const r of rows) {
    lines.push([r.id, r.name, r.kind, r.nominal, r.actualThickness, r.actualWidth, Number(r.stockLength.toFixed(4)), Number(r.finishedLength.toFixed(4)), r.suggestedStock ? r.suggestedStock / 12 : '', 1, r.material, r.assembly, r.cuts].map(csvCell).join(','));
  }
  lines.push('');
  lines.push(['Summary by size', 'Material', 'Pieces', 'Total finished length (ft)', 'Total modeled stock (ft)'].map(csvCell).join(','));
  for (const s of summarizeInventory(rows)) lines.push([s.nominal, s.material, s.count, Number((s.totalFinished / 12).toFixed(2)), Number((s.totalStock / 12).toFixed(2))].map(csvCell).join(','));
  return lines.join('\r\n') + '\r\n';
}
