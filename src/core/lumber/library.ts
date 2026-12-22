/**
 * Lumber dimension library: nominal size → actual dressed (S4S, dry) size in inches.
 * These are the common North-American softwood dressed sizes. Real stock varies (especially wet
 * pressure-treated lumber), so every size can be overridden per project with measured values.
 */
export interface LumberSize {
  nominal: string;      // "2x10"
  thickness: number;    // actual, inches (smaller face)
  width: number;        // actual, inches (wider face)
  category: 'board' | 'dimensional' | 'timber' | 'decking';
  note?: string;
}

export const LUMBER_SIZES: readonly LumberSize[] = [
  { nominal: '1x2', thickness: 0.75, width: 1.5, category: 'board' },
  { nominal: '1x3', thickness: 0.75, width: 2.5, category: 'board' },
  { nominal: '1x4', thickness: 0.75, width: 3.5, category: 'board' },
  { nominal: '1x6', thickness: 0.75, width: 5.5, category: 'board' },
  { nominal: '1x8', thickness: 0.75, width: 7.25, category: 'board' },
  { nominal: '1x10', thickness: 0.75, width: 9.25, category: 'board' },
  { nominal: '1x12', thickness: 0.75, width: 11.25, category: 'board' },
  { nominal: '5/4x4', thickness: 1, width: 3.5, category: 'decking', note: 'Pressure-treated radius-edge decking' },
  { nominal: '5/4x6', thickness: 1, width: 5.5, category: 'decking', note: 'Pressure-treated radius-edge decking' },
  { nominal: '2x2', thickness: 1.5, width: 1.5, category: 'dimensional' },
  { nominal: '2x3', thickness: 1.5, width: 2.5, category: 'dimensional' },
  { nominal: '2x4', thickness: 1.5, width: 3.5, category: 'dimensional' },
  { nominal: '2x6', thickness: 1.5, width: 5.5, category: 'dimensional' },
  { nominal: '2x8', thickness: 1.5, width: 7.25, category: 'dimensional' },
  { nominal: '2x10', thickness: 1.5, width: 9.25, category: 'dimensional' },
  { nominal: '2x12', thickness: 1.5, width: 11.25, category: 'dimensional' },
  { nominal: '4x4', thickness: 3.5, width: 3.5, category: 'timber' },
  { nominal: '4x6', thickness: 3.5, width: 5.5, category: 'timber' },
  { nominal: '6x6', thickness: 5.5, width: 5.5, category: 'timber' },
  { nominal: '6x8', thickness: 5.5, width: 7.5, category: 'timber', note: 'Timber sizes 5" and thicker dress 1/2" under nominal' },
  { nominal: '8x8', thickness: 7.5, width: 7.5, category: 'timber' },
];

/** Standard retail stock lengths in inches (8' through 20' in 2' steps). */
export const STOCK_LENGTHS: readonly number[] = [96, 120, 144, 168, 192, 216, 240];

export type LumberOverrides = Record<string, { thickness: number; width: number }>;

export function lookupLumber(nominal: string, overrides?: LumberOverrides): LumberSize | undefined {
  const key = nominal.replace(/\s+/g, '').replace(/[×X]/g, 'x').toLowerCase();
  const base = LUMBER_SIZES.find((s) => s.nominal === key);
  const o = overrides?.[key];
  if (o) return { nominal: key, category: base?.category ?? 'dimensional', note: 'Project override (measured stock)', ...o };
  return base;
}
/** Smallest standard stock length that the given length can be cut from, or undefined if longer than any. */
export function stockLengthFor(length: number): number | undefined {
  return STOCK_LENGTHS.find((s) => s >= length - 1e-9);
}

export interface MaterialDef { id: string; name: string; color: string; wood: boolean }
export const MATERIALS: readonly MaterialDef[] = [
  { id: 'pt-pine', name: 'Pressure-treated pine', color: '#b89b6a', wood: true },
  { id: 'pt-weathered', name: 'Weathered treated pine (existing)', color: '#9a8f7e', wood: true },
  { id: 'spf', name: 'Spruce-pine-fir', color: '#d9c08f', wood: true },
  { id: 'cedar', name: 'Cedar', color: '#c2824f', wood: true },
  { id: 'hardwood', name: 'Hardwood', color: '#a8794d', wood: true },
  { id: 'plywood', name: 'Plywood / sheet goods', color: '#cdb485', wood: true },
  { id: 'concrete', name: 'Concrete', color: '#b9b9b4', wood: false },
  { id: 'aluminum-black', name: 'Black aluminum', color: '#26282b', wood: false },
  { id: 'steel', name: 'Steel / hardware', color: '#8d949b', wood: false },
  { id: 'siding-white', name: 'White siding', color: '#eceae4', wood: false },
  { id: 'roofing', name: 'Roofing', color: '#5d5f63', wood: false },
  { id: 'glass', name: 'Glass / window', color: '#7fa2b8', wood: false },
  { id: 'pool-wall', name: 'Pool wall', color: '#c9d2d6', wood: false },
  { id: 'water', name: 'Water', color: '#4ea3c7', wood: false },
  { id: 'generic', name: 'Generic', color: '#a9a9a9', wood: false },
];
export const materialById = (id: string): MaterialDef => MATERIALS.find((m) => m.id === id) ?? MATERIALS[MATERIALS.length - 1]!;
