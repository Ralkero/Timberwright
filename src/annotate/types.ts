/**
 * Contextual viewport labels: what can be pointed at in the drawing, and how it is described.
 * Annotations are plain data produced by tool forms, the selection and tutorial steps. They name things by
 * stable ids (reference ids, piece ids) or by world points; nothing here holds screen coordinates.
 * See docs/VIEWPORT_LABELS.md.
 */
import type { Vec3 } from '../core/math';

/**
 * Visual role. Every role differs by line pattern, marker shape and icon as well as colour:
 *  primary   blue, solid, round marker        — the first reference a tool works from
 *  secondary orange, solid double, diamond    — the second reference
 *  guide     purple, dash-dot, cross          — construction guides (section lines, axes, centres)
 *  subject   dark, solid thin, square         — the piece(s) being worked on
 *  fresh     amber, long dashes, star         — what the pending operation will create ("New")
 *  candidate slate, thin solid, ring          — something that can be chosen now
 *  requested amber, thick, arrow, pulsing     — the one to choose now
 *  keep      green, check                     — what stays
 *  waste     red, dotted, cross               — what is removed / cannot be used
 *  measure   magenta, ticks                   — a dimension
 */
export type Role = 'primary' | 'secondary' | 'guide' | 'subject' | 'fresh' | 'candidate' | 'requested' | 'keep' | 'waste' | 'measure';

export type Geo =
  /** A layout reference; `index` narrows it to one of its lines or sides (0-based). */
  | { ref: string; index?: number }
  /** The centre of a circle / polygon / radial reference. */
  | { refCenter: string }
  /** A layout reference that is not in the project yet (a tool's preview). */
  | { draft: Record<string, unknown> }
  /** One piece, outlined. `part` narrows it to an end face. */
  | { piece: string; part?: 'start' | 'end' }
  /** Several pieces under one label. */
  | { pieces: string[] }
  | { point: Vec3 }
  | { segment: [Vec3, Vec3]; arrow?: boolean }
  | { path: Vec3[]; closed?: boolean };

export interface Annot {
  /** Stable identity within its source (used to keep a label where it was between frames). */
  key: string;
  geo: Geo;
  /** Primary text — the name used by the matching control or list. */
  label: string;
  /** Secondary text — what it is for, in trade terms. */
  note?: string;
  /** Small heading above the label: the form field this fills ("Inner circle"). */
  tag?: string;
  role: Role;
  /** Higher wins when space is short. Default 5. */
  priority?: number;
  /** `data-testid` of the control(s) this belongs to. Hovering or focusing one emphasises the annotation, and the reverse. */
  field?: string | string[];
  /** 'active': only shown while one of its fields is hovered or focused. */
  when?: 'always' | 'active';
  /** Show a confirmation check: this is what the form currently holds. It says nothing about anything having been added. */
  accepted?: boolean;
  /**
   * Set while a lesson is asking for a particular choice: 'match' = the form holds the one the step asks for,
   * 'mismatch' = the form holds a different one (shown as a cross, never as a check).
   */
  verdict?: 'match' | 'mismatch';
  /** Clicking the label (or the geometry) calls this. It must go through the same path as the control it mirrors. */
  onSelect?: () => void;
  /** Shown under the label on hover when it is selectable ("Click to use as Inner circle"). */
  hint?: string;
  /** A point that answers the application's "click a point" request when its label is clicked. */
  pick?: boolean;
  /** Draw the geometry, show the label only on hover. */
  quiet?: boolean;
  /** Not drawn at all until hovered (used to explain why something cannot be chosen). */
  hoverOnly?: boolean;
  /** Preferred place around a circle / along a line, 0–1. Used to keep labels of concentric shapes apart. */
  bias?: number;
  /** Number shown in the marker (pick order). */
  n?: number;
}

/** A form field that takes a layout reference. The label layer turns slots into annotations. */
export interface Slot {
  /** `data-testid` of the control. */
  field: string;
  /** The field's label exactly as the form shows it. */
  label: string;
  role: 'primary' | 'secondary' | 'guide';
  /** Chosen reference id, or ''. */
  value: string;
  /** References that may be chosen. */
  candidates: { id: string; name: string }[];
  /** Sets the field, exactly as choosing from its list does. */
  onPick: (id: string) => void;
  /** Ask for this one automatically while it is empty (otherwise only when its control is hovered or focused). */
  auto?: boolean;
  /** Which line / side of the chosen reference is in use (0-based). */
  index?: number;
  /** Only speak up while this field is hovered or focused (forms that edit something already drawn). */
  passive?: boolean;
  /** What the chosen reference does here. */
  note?: string;
}

export type LabelMode = 'auto' | 'tutorial' | 'selected' | 'off';
export const LABEL_MODES: readonly (readonly [LabelMode, string])[] = [['auto', 'Automatic'], ['tutorial', 'Tutorial only'], ['selected', 'Selected objects'], ['off', 'Off']];

/** What a tutorial step says about something in the drawing. Merged with whatever the open tool already shows. */
export interface StepLabel {
  geo: Geo;
  /** Defaults to the reference's or piece's own name. */
  label?: string;
  note?: string;
  role?: Role;
  priority?: number;
  /** This is the one to choose for the control with this `data-testid`. */
  choose?: string;
  /** The field's caption, e.g. "Inner circle". Give it when several forms share one control id: the label then only asks while that form is open. */
  as?: string;
  pick?: boolean;
  n?: number;
  quiet?: boolean;
  bias?: number;
  field?: string | string[];
}
