/**
 * .timberwright project file format (JSON, versioned). See docs/PROJECT_FORMAT.md.
 * The file stores ONLY the construction model (stock, placement, machining operations, references,
 * patterns, measurements …). Display meshes are never saved; they are regenerated on load.
 */
import { DEFAULT_LAYERS, type Project } from '../model/types';
import { findReferenceCycle } from '../geometry/reference';

export const FORMAT_ID = 'timberwright';
export const CURRENT_VERSION = 1;
export const FILE_EXTENSION = '.timberwright';

export class ProjectFormatError extends Error {
  constructor(message: string, readonly problems: string[] = []) { super(message); }
}

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isVec = (x: unknown, n: number) => Array.isArray(x) && x.length === n && x.every(isNum);

/** Migrations: index i upgrades a version-(i+1) document to version i+2. None are needed yet. */
const MIGRATIONS: ((doc: Json) => Json)[] = [];

/** Structural validation. Returns a list of problems (empty = valid). */
export function validateProject(doc: unknown): string[] {
  const problems: string[] = [];
  const bad = (m: string) => { if (problems.length < 50) problems.push(m); };
  if (!isObj(doc)) return ['The file does not contain a project.'];
  if (doc.format !== FORMAT_ID) return ['This is not a Timberwright project file.'];
  if (doc.version !== CURRENT_VERSION) bad(`Unsupported project version ${String(doc.version)}.`);
  if (typeof doc.name !== 'string') bad('Project name is missing.');
  if (!isNum(doc.nextId)) bad('Project id counter is missing.');
  if (!isObj(doc.settings)) bad('Project settings are missing.');
  if (!Array.isArray(doc.layers)) bad('Layer list is missing.');
  for (const key of ['assemblies', 'components', 'references', 'arrays', 'measurements']) if (!isObj(doc[key])) bad(`"${key}" is missing.`);
  if (problems.length) return problems;

  const comps = doc.components as Record<string, unknown>;
  const refs = doc.references as Record<string, unknown>;
  for (const [id, c] of Object.entries(comps)) {
    if (!isObj(c)) { bad(`Piece ${id} is not valid.`); continue; }
    if (c.id !== id) bad(`Piece ${id} has a mismatched id.`);
    if (typeof c.name !== 'string' || typeof c.kind !== 'string' || typeof c.layer !== 'string') bad(`Piece ${id} is missing its name, type or layer.`);
    const s = c.stock;
    if (!isObj(s) || !isNum(s.length) || !isNum(s.width) || !isNum(s.thickness) || !['box', 'round', 'tube'].includes(s.shape as string)) bad(`Piece ${id} has invalid stock dimensions.`);
    const pl = c.placement;
    if (!isObj(pl) || !isVec(pl.position, 3) || !isVec(pl.rotation, 4)) bad(`Piece ${id} has an invalid position.`);
    if (!Array.isArray(c.ops)) bad(`Piece ${id} has no machining list.`);
    else for (const op of c.ops) if (!isObj(op) || typeof op.id !== 'string' || typeof op.type !== 'string' || typeof op.enabled !== 'boolean') bad(`Piece ${id} has an invalid machining operation.`);
  }
  for (const [id, r] of Object.entries(refs)) {
    if (!isObj(r) || r.id !== id || typeof r.type !== 'string') bad(`Layout reference ${id} is not valid.`);
  }
  for (const [id, a] of Object.entries(doc.arrays as Json)) {
    if (!isObj(a) || !Array.isArray(a.sourceIds) || !isNum(a.count)) bad(`Pattern ${id} is not valid.`);
  }
  for (const [id, m] of Object.entries(doc.measurements as Json)) {
    if (!isObj(m) || typeof m.name !== 'string' || !Array.isArray(m.bindings) || !(m.value === null || isNum(m.value))) bad(`Measurement ${id} is not valid.`);
  }
  if (!problems.length && findReferenceCycle(refs as Project['references'])) bad('Layout references depend on each other in a loop.');
  return problems;
}

/** Serialise, then prove the text parses back into a valid project BEFORE anything is written to disk. */
export function serializeProject(project: Project): string {
  const text = JSON.stringify(project);
  const problems = validateProject(JSON.parse(text));
  if (problems.length) throw new ProjectFormatError('The project could not be saved because it failed its own integrity check. Your existing file was not changed.', problems);
  return text;
}

export function parseProject(text: string): Project {
  let doc: unknown;
  try { doc = JSON.parse(text); } catch { throw new ProjectFormatError('This file is damaged or is not a Timberwright project (it could not be read).'); }
  if (isObj(doc) && doc.format === FORMAT_ID && isNum(doc.version)) {
    if (doc.version > CURRENT_VERSION) throw new ProjectFormatError(`This project was saved by a newer version of Timberwright (file version ${doc.version}). Update Timberwright to open it.`);
    let d = doc;
    for (let ver = doc.version; ver < CURRENT_VERSION; ver++) { const m = MIGRATIONS[ver - 1]; if (!m) throw new ProjectFormatError(`No upgrade path from file version ${ver}.`); d = m(d); }
    doc = d;
  }
  const problems = validateProject(doc);
  if (problems.length) throw new ProjectFormatError(problems[0]!, problems);
  const p = doc as Project;
  // tolerate files from builds that lacked optional collections
  return {
    ...p, pinned: p.pinned ?? [], cameras: p.cameras ?? [], intentionalIntersections: p.intentionalIntersections ?? [],
    layers: p.layers.length ? p.layers : DEFAULT_LAYERS.map((l) => ({ ...l })), preliminary: p.preliminary ?? true,
  };
}
