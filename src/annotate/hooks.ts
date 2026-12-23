import { useEffect, useId } from 'react';
import { registry } from './store';
import type { Annot, Slot } from './types';

/** Publish annotations for as long as the calling component is on screen. `deps` say when to rebuild them. */
export function useAnnots(build: () => Annot[], deps: unknown[]) {
  const id = useId();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { let list: Annot[] = []; try { list = build(); } catch { list = []; } registry.setAnnots(id, list); }, deps);
  useEffect(() => () => registry.setAnnots(id, null), [id]);
}
/** Publish the form's reference fields. */
export function useSlots(build: () => Slot[], deps: unknown[]) {
  const id = useId();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { registry.setSlots(id, build()); }, deps);
  useEffect(() => () => registry.setSlots(id, null), [id]);
}
