/**
 * Sample projects are SCRIPTS of ordinary construction commands — the same commands the toolbar issues.
 * Nothing here can create geometry any other way, which keeps the samples reproducible by a user.
 */
import { execute, type AddComponentInput, type Command, type CommandResult } from '../commands/commands';
import { lookupLumber } from '../lumber/library';
import type { Vec3 } from '../math';
import { emptyProject, type Component, type ComponentKind, type Project, type ReferenceInput, type Verification } from '../model/types';
import type { OrientationPreset } from '../geometry/bounds';

export class Script {
  project: Project;
  /** Every command issued, in order (the reproducible recipe). */
  log: Command[] = [];
  warnings: string[] = [];
  constructor(name: string, description?: string) {
    this.project = emptyProject(name);
    if (description) this.run({ type: 'renameProject', name, description });
  }
  run(cmd: Command): CommandResult {
    const r = execute(this.project, cmd);
    if (!r.report.ok) throw new Error(`Sample script: ${cmd.type} failed — ${r.report.errors.join('; ')}`);
    this.project = r.project;
    this.log.push(cmd);
    return r;
  }
  add(input: AddComponentInput): string { return this.run({ type: 'addComponent', ...input }).report.created[0]!; }
  ref(ref: ReferenceInput): string { return this.run({ type: 'addReference', ref }).report.createdRefs[0]!; }
  group(name: string, ids: string[] = [], reference = false, parentId?: string): string {
    return this.run({ type: 'group', ids, name, reference, ...(parentId ? { parentId } : {}) }).report.created[0]!;
  }
  c(id: string): Component { return this.project.components[id]!; }
  copiesOf(arrayId: string): Component[] { return Object.values(this.project.components).filter((c) => c.generatedBy?.arrayId === arrayId); }
}

export interface PieceOpts {
  name?: string; orient?: OrientationPreset; layer?: string; asm?: string; material?: string;
  ver?: Verification; source?: string; notes?: string; kind?: ComponentKind; allow?: boolean;
}
/**
 * Convenience for scripts: place a stock piece by the minimum corner of the space it occupies, running along
 * the world X, Y or Z direction. It only computes the arguments for an ordinary "add" command.
 */
export function piece(s: Script, kind: ComponentKind, nominal: string, min: Vec3, axis: 'x' | 'y' | 'z', length: number, o: PieceOpts = {}): string {
  const size = lookupLumber(nominal, s.project.settings.lumberOverrides)!;
  const orient: OrientationPreset = axis === 'z' ? 'upright' : o.orient ?? 'edge';
  const lateral = orient === 'edge' ? size.thickness : size.width;
  const position: Vec3 = axis === 'y' ? [min[0] + lateral, min[1], min[2]] : min;
  return s.add({
    kind, nominal, length, position, orientation: orient, headingDeg: axis === 'y' ? 90 : 0,
    ...(o.name ? { name: o.name } : {}), ...(o.layer ? { layer: o.layer } : {}), ...(o.asm ? { assemblyId: o.asm } : {}),
    ...(o.material ? { material: o.material } : {}), verification: o.ver ?? 'proposed', ...(o.source ? { source: o.source } : {}),
    ...(o.notes ? { notes: o.notes } : {}), ...(o.allow ? { allowIntersect: true } : {}),
  });
}
/** A custom rectangular object occupying the box from `min`, sized (dx, dy, dz). */
export function block(s: Script, name: string, min: Vec3, size: Vec3, o: PieceOpts = {}): string {
  return s.add({
    kind: o.kind ?? 'generic', name, stock: { shape: 'box', width: size[1], thickness: size[2] }, length: size[0], position: min, orientation: 'flat',
    material: o.material ?? 'generic', layer: o.layer ?? 'site', ...(o.asm ? { assemblyId: o.asm } : {}), verification: o.ver ?? 'estimated',
    ...(o.source ? { source: o.source } : {}), ...(o.notes ? { notes: o.notes } : {}), ...(o.allow ? { allowIntersect: true } : {}),
  });
}
