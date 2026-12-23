/**
 * Contextual assistance: why something cannot be done right now, in ordinary words, and what to do about it.
 * Guidance is plain data. It is worked out from application state by the pure rules in `rules.ts`, shown by the
 * components in `ui.tsx`, and acted on by `actions.ts`. See docs/CONTEXTUAL_ASSISTANCE.md.
 */
import type { Command } from '../core/commands/commands';
import type { AppState, ToolId } from '../state/store';

/** Exactly the state a rule may look at. Nothing here changes while the camera moves or the pointer hovers. */
export type World = Pick<AppState, 'project' | 'selection' | 'selectedRef' | 'tool' | 'pick' | 'isolate' | 'displayMode' | 'leftOpen' | 'rightOpen' | 'ribbon'> & {
  history?: AppState['history'];
  pinned?: number;
  /** The last thing that was selected before the selection was emptied (for "select it again"). */
  last?: string[];
};

/** A way forward. Every one of these runs an ordinary command or store action; see `runFix`. */
export type Fix = { label: string } & (
  | { do: 'select'; ids: string[] }
  | { do: 'clear' }
  | { do: 'highlight'; ids?: string[]; control?: string; note?: string }
  | { do: 'openDetails' }
  | { do: 'openProject'; tab?: 'layers' | 'parts' | 'layout' }
  | { do: 'ribbon'; tab: string }
  | { do: 'tool'; tool: ToolId; from?: ToolId }
  | { do: 'showLayer'; layerId: string }
  | { do: 'showPieces'; ids: string[] }
  | { do: 'showAll' }
  | { do: 'shaded' }
  | { do: 'focus'; ids: string[] }
  | { do: 'fitAll' }
  | { do: 'unlock'; ids: string[] }
  | { do: 'command'; cmd: Command }
  | { do: 'undo' }
  | { do: 'redo' }
  | { do: 'field'; id: string }
  | { do: 'press'; id: string }
  | { do: 'stopPick' }
  // the two below belong to a lesson and are carried out by the tutorial card
  | { do: 'showMe' }
  | { do: 'resetStep' });

export type Severity =
  /** The operation cannot go ahead. */
  | 'block'
  /** It can, but something will happen that the user should know first. Shown at every assistance level. */
  | 'warn'
  /** Worth knowing. Shown only at the Guided level. */
  | 'info';

export interface Guidance {
  /** Stable name of the rule that produced this, e.g. `linear-array:none`. */
  id: string;
  severity: Severity;
  /** What is needed, as an instruction: "Select a board to repeat." */
  title: string;
  /** Why, and how to do it. */
  text: string;
  /** Best way forward first. */
  fixes: Fix[];
  /** Pieces this is about; outlined in the drawing when a lesson asks for them. */
  pieces?: string[];
}

export type AssistLevel = 'guided' | 'standard' | 'minimal';
export const ASSIST_LEVELS: readonly (readonly [AssistLevel, string])[] = [['guided', 'Guided'], ['standard', 'Standard'], ['minimal', 'Minimal']];

/** Fixes that change the drawing itself (not just how it is looked at). They are only ever run by a deliberate click. */
export const changesProject = (f: Fix) => f.do === 'unlock' || f.do === 'command' || f.do === 'undo' || f.do === 'redo' || f.do === 'resetStep';
