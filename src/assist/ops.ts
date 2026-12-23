/**
 * What each operation needs before it can be carried out. ONE table: the buttons' availability, the notes in the
 * tool panel, the ribbon's explanations and the lessons' recovery help are all read from it, so they cannot
 * disagree. `tests/assist.test.ts` runs every entry against the real construction command.
 */
import { MIN_PIECES } from '../core/commands/commands';
import type { ToolId } from '../state/store';

export interface OpSpec {
  /** Name as the interface shows it. */
  name: string;
  /** How many pieces must be selected. */
  min: number;
  max?: number;
  /** Heading when nothing (or too little) is selected. */
  ask: string;
  /** What to do, and what it is for. */
  how: string;
  /** The command refuses locked pieces. */
  edits?: boolean;
  /** …except the one selected last, which only serves as the reference. */
  lastMayBeLocked?: boolean;
  /** Locked pieces are left alone and the rest are changed. */
  skipsLocked?: boolean;
  /** Said when too many are selected. */
  tooMany?: string;
  /** At least one selected piece must belong to an assembly. */
  assembly?: boolean;
}

const CUT = { name: 'Cut', min: 1, ask: 'Select a board to cut.', how: 'Click the board in the drawing. The cut settings are kept while you do.', edits: true } as const;
export const OPS = {
  move: { name: 'Move', min: 1, ask: 'Select a piece to move.', how: 'Click a piece in the drawing or select it from the Parts list. Then type a distance, or drag the piece.', edits: true },
  rotate: { name: 'Rotate', min: 1, ask: 'Select a piece to rotate.', how: 'Click a piece in the drawing or select it from the Parts list.', edits: true },
  duplicate: { name: 'Duplicate', min: 1, ask: 'Select a piece to copy.', how: 'Click a piece in the drawing or select it from the Parts list. Hold Shift to add more.' },
  align: { name: 'Align', min: 2, ask: 'Select at least two pieces.', how: 'Select the first piece, then hold Shift and click another piece. The one selected last stays where it is.', edits: true, lastMayBeLocked: true },
  'space-oc': { name: 'Space on centre', min: MIN_PIECES.spaceOnCenter, ask: 'Select at least two pieces.', how: 'Hold Shift and click each piece to be spaced. The first one along the chosen direction stays where it is.', edits: true },
  distribute: { name: 'Spread evenly', min: MIN_PIECES.distribute, ask: 'Select at least three pieces.', how: 'The first and last pieces establish the overall distance. The pieces between them are spaced evenly.', edits: true },
  between: { name: 'Fit between', min: 1, max: 1, ask: 'Select one piece.', how: 'This operation adjusts a single member to fit between two points you pick.', tooMany: 'Fit between adjusts a single member to fit between two points, so it works on one piece at a time.', edits: true },
  'linear-array': { name: 'Row pattern', min: 1, ask: 'Select a board to repeat.', how: 'Click the board you want to copy. You can then enter the number of boards and the spacing between them.' },
  'radial-array': { name: 'Radial pattern', min: 1, ask: 'Select a piece to repeat.', how: 'Click the piece you want to copy. You can then enter how many and the centre they swing around.' },
  'cut-cross': { ...CUT, name: 'Crosscut' },
  'cut-rip': { ...CUT, name: 'Rip', ask: 'Select a board to rip.' },
  'cut-notch': { ...CUT, name: 'Notch', ask: 'Select a board to notch.' },
  'cut-hole': { ...CUT, name: 'Drill', ask: 'Select a board to drill.' },
  'cut-ref': { ...CUT, name: 'Cut to line', ask: 'Select the boards to cut.', how: 'Click a board in the drawing; hold Shift to add more. Each one is cut where the layout line crosses it.' },
  'cut-boundary': { name: 'Trim to boundary', min: 1, ask: 'Select the boards to trim.', how: 'Click a board in the drawing; hold Shift to add more. Boards that cross the boundary are trimmed to it.', skipsLocked: true },
  'cut-split': { ...CUT, name: 'Cut in two', max: 1, ask: 'Select one board to cut in two.', tooMany: 'Cut in two works on one board at a time.' },
  props: { name: 'Edit', min: 1, ask: 'Select a piece to change.', how: 'Click a piece in the drawing. Its sizes, position and cuts then appear in the Details panel.', edits: true },
  'act-group': { name: 'Group', min: 1, ask: 'Select the pieces to group.', how: 'Click the first piece, then hold Shift and click the others. Group then keeps them together under one name.' },
  'act-ungroup': { name: 'Ungroup', min: 1, ask: 'Select a piece belonging to an assembly.', how: 'Click any piece of the group you want to take apart.', assembly: true },
  'act-lock': { name: 'Lock', min: 1, ask: 'Select the pieces to lock or unlock.', how: 'Click a piece first. A locked piece cannot be moved, resized or cut until it is unlocked.' },
  'act-hide': { name: 'Hide', min: 1, ask: 'Select the pieces to hide.', how: 'Click a piece first. Hidden pieces stay in the project; Unhide all brings them back.' },
  'act-isolate': { name: 'Isolate', min: 1, ask: 'Select the pieces to look at by themselves.', how: 'Click a piece, or hold Shift and click several. Isolate then shows only those.' },
  'act-delete': { name: 'Delete', min: 1, ask: 'Select the pieces to delete.', how: 'Click a piece first. Undo brings a deleted piece back.', edits: true },
  'view-focus': { name: 'Zoom to selection', min: 1, ask: 'Select something to zoom to.', how: 'Click a piece in the drawing or select it from the Parts list. Fit all shows the whole job.' },
  'view-orbit': { name: 'Orbit selection', min: 1, ask: 'Select a piece to turn the view around.', how: 'Click a piece in the drawing or select it from the Parts list.' },
} satisfies Record<string, OpSpec>;
export type OpId = keyof typeof OPS;
export const opSpec = (id: OpId): OpSpec => OPS[id];

/** The selection each tool's form works on. Tools that create something new need none. */
const TOOL_OP: Partial<Record<ToolId, OpId>> = {
  move: 'move', rotate: 'rotate', duplicate: 'duplicate', align: 'align', spacing: 'align', between: 'between', 'linear-array': 'linear-array', 'radial-array': 'radial-array',
  'cut-cross': 'cut-cross', 'cut-rip': 'cut-rip', 'cut-notch': 'cut-notch', 'cut-hole': 'cut-hole', 'cut-ref': 'cut-ref', 'cut-boundary': 'cut-boundary', 'cut-split': 'cut-split',
};
export const opOfTool = (t: ToolId): OpId | null => TOOL_OP[t] ?? null;
