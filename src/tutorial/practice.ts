/** Disposable practice projects. Every one is built with ordinary construction commands (the Script helper). */
import type { Project } from '../core/model/types';
import { buildCarpentryExample } from '../core/samples/examples';
import { buildKristensDeck } from '../core/samples/kristensDeck';
import { Script } from '../core/samples/script';
import type { CameraPose } from './types';

let deckCache: Project | null = null;
/** A fresh copy of Kristen's Deck. Project data is immutable, so one build serves every lesson safely. */
export function practiceDeck(): { project: Project; camera: CameraPose | 'overall' } {
  deckCache ??= buildKristensDeck().project;
  const cam = deckCache.cameras[0];
  return { project: { ...deckCache, name: "Kristen's Deck — practice copy" }, camera: cam ? { position: cam.position, target: cam.target } : 'overall' };
}
export const emptyPractice = (name: string) => () => ({ project: new Script(name).project, camera: { position: [-110, -230, 150], target: [48, 30, 0] } as CameraPose });

export function measurePractice() {
  const s = new Script('Practice — measuring');
  s.add({ kind: 'lumber', nominal: '2x6', length: 96, name: 'Practice board', position: [0, 0, 0], orientation: 'flat' });
  s.add({ kind: 'post', nominal: '6x6', length: 36, name: 'Practice post', position: [120, 0, 0], orientation: 'upright' });
  s.add({ kind: 'generic', name: 'Steel shim plate', stock: { shape: 'box', width: 6, thickness: 0.25 }, length: 12, position: [0, 30, 0], orientation: 'flat', material: 'generic' });
  return { project: s.project, camera: { position: [-70, -170, 120], target: [60, 12, 6] } as CameraPose };
}
export function cutPractice() {
  const s = new Script('Practice — cutting');
  s.add({ kind: 'lumber', nominal: '2x6', length: 96, name: 'Board A', position: [0, 0, 0], orientation: 'flat' });
  s.add({ kind: 'lumber', nominal: '2x6', length: 96, name: 'Board B', position: [0, 14, 0], orientation: 'flat' });
  s.add({ kind: 'lumber', nominal: '2x10', length: 72, name: 'Board C', position: [0, 28, 0], orientation: 'flat' });
  s.add({ kind: 'lumber', nominal: '2x6', length: 72, name: 'Board D', position: [0, 46, 0], orientation: 'flat' });
  s.add({ kind: 'post', nominal: '4x4', length: 48, name: 'Practice post', position: [0, 60, 0], orientation: 'flat' });
  return { project: s.project, camera: { position: [-60, -120, 110], target: [44, 32, 0] } as CameraPose };
}
export function layoutPractice() {
  const s = new Script('Practice — layout and patterns');
  s.add({ kind: 'rim', nominal: '2x10', length: 144, name: 'Ledger', position: [0, 0, 0], orientation: 'edge' });
  s.add({ kind: 'joist', nominal: '2x8', length: 96, name: 'Joist', position: [0, 12, 0], orientation: 'edge', headingDeg: 90 });
  s.add({ kind: 'blocking', nominal: '2x8', length: 14.5, name: 'Block 1', position: [0, 130, 0], orientation: 'edge' });
  s.add({ kind: 'blocking', nominal: '2x8', length: 14.5, name: 'Block 2', position: [24, 130, 0], orientation: 'edge' });
  s.add({ kind: 'blocking', nominal: '2x8', length: 14.5, name: 'Block 3', position: [120, 130, 0], orientation: 'edge' });
  s.ref({ type: 'point', at: [230, 60, 0], name: 'Hub' });
  s.add({ kind: 'lumber', nominal: '2x4', length: 30, name: 'Spoke', position: [236, 58.25, 0], orientation: 'flat' });
  return { project: s.project, camera: { position: [-40, -250, 230], target: [110, 60, 0] } as CameraPose };
}
export function filesPractice() {
  const p = buildCarpentryExample().project;
  return { project: { ...p, name: 'Practice — saving and lists' }, camera: 'overall' as const };
}
