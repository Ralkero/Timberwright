/**
 * Tutorial content model. Lessons are plain data: text, a target to point at, and predicates over the REAL
 * application state that decide when a step has been carried out. See docs/TUTORIALS.md for how to add one.
 */
import type { Vec3 } from '../core/math';
import type { Component, Project } from '../core/model/types';
import type { AppState } from '../state/store';
import type { Viewport } from '../render/viewport';
import type { StepLabel } from '../annotate/types';
import type { Guidance } from '../assist/types';

/** What kind of thing a step asks for. Used for reporting and tests; validation is always the `done` predicate. */
export type StepKind =
  | 'info' | 'button' | 'tab' | 'panel' | 'select' | 'property' | 'entry' | 'camera' | 'view' | 'layer'
  | 'measure' | 'build' | 'machining' | 'pattern' | 'undo' | 'project';

/** Something to point at. `ui` values are the stable `data-testid` names of real controls. */
export type Target =
  | { ui: string | ((c: Ctx) => string) }
  | { pieces: (c: Ctx) => string[] }
  | { points: (c: Ctx) => Vec3[] }
  | { area: 'viewport' };

export interface CameraPose { position: Vec3; target: Vec3 }

/** Read-only view of the application handed to every predicate. */
export interface Ctx {
  app: AppState;
  project: Project;
  vp: Viewport | null;
  /** Application state as it was when this step began. */
  base: { project: Project; selection: string[]; camera: (CameraPose & { ortho: boolean }) | null; past: number; future: number; tool: string; ribbon: string };
  /** Has a real control with this id been clicked since the step began? */
  clicked: (id: string | RegExp) => boolean;
  /** Camera change since the step began. */
  cam: { turnedDeg: number; panned: number; zoom: number; dir: Vec3 | null; ortho: boolean };
  /** The last text the learner typed into a real box since the step began (null if nothing was typed there). */
  typed: (id: string) => string | null;
  /** Text currently shown in a real control or readout (null if it is not on screen). */
  text: (id: string) => string | null;
  /** Pieces by exact name, or by a test on the piece. */
  named: (name: string) => Component | undefined;
  pieces: (test?: (c: Component) => boolean) => Component[];
  selected: () => Component[];
  /** Notes kept for the length of one lesson (ids of things the learner made, and so on). */
  memo: Record<string, unknown>;
  /**
   * Was this layout line, pattern or piece made during the current exercise (it did not exist when the step began)?
   * Validators use this so that an exercise is judged on what was made FOR it — never on whichever object of that
   * type happens to come first in the project.
   */
  isNew: (id: string) => boolean;
}

/**
 * Something a step needs for as long as it is being worked on — not only when it opens. It is checked again on every
 * change; when it stops being true the card says so and offers a way back. It is never part of deciding whether the
 * step is done, and putting it right never completes anything.
 */
export interface Need {
  /** Pieces that have to be selected. */
  pieces: (c: Ctx) => string[];
  /** The same, in words that fit after "This step needs": "the decking board you placed in the previous exercise". */
  what: string;
  /** Heading when nothing is selected. Default: "Select “name” first." */
  title?: string;
  /** Why: "The row pattern needs a board to copy." */
  why?: string;
  /** What to do afterwards: "Click the highlighted decking board, then choose Modify and Row pattern." */
  then?: string;
  /** Word for the buttons: "Board" gives "Highlight Board" and "Select Board". */
  noun?: string;
  /**
   * For exercises where choosing the pieces is part of the task: say nothing until this is true (usually: until the
   * tool that uses them is open).
   */
  when?: (c: Ctx) => boolean;
  /** What having more selected would do: "The pattern would repeat all of them." */
  extra?: string;
}

export interface Step {
  id: string;
  kind: StepKind;
  title: string;
  /** One or two short sentences. `**bold**` is supported. */
  body: string;
  /** The single thing to do, shown as the call to action. Omit for a read-and-continue step. */
  action?: string;
  target?: Target | Target[];
  /** A narrower card, in pixels, for the rare step where the normal one cannot fit beside its target. */
  cardWidth?: number;
  /** Where the card should prefer to sit relative to the target. */
  place?: 'auto' | 'left' | 'right' | 'top' | 'bottom' | 'center';
  /** Put the application in the state this step needs (open a tab, show a panel). Must be safe to repeat. */
  require?: (c: Ctx) => void;
  /**
   * What must STAY true while the step is open (`require` only arranges it once, `done` only judges the result).
   * Most steps need nothing here: a step that opens with a piece selected and points at a form or property that
   * works on it is watched automatically (see needs.ts). Use `needs` to say it in the lesson's own words, or `null`
   * if the selection is meant to change.
   */
  needs?: Need | null;
  /**
   * Something made in an earlier step that this exercise builds on and that may have been changed by hand since: what is
   * wrong with it, or `null`. Unlike `needs` it is not about the selection.
   */
  relies?: (c: Ctx) => Guidance | null;
  /** True once the learner has done it. Absent = informational (Next button). */
  done?: (c: Ctx) => boolean;
  /** A short correction when the learner has done something else, or null. Say WHICH requirement failed. */
  wrong?: (c: Ctx) => string | null;
  /**
   * A neutral remark about where the learner stands (not an error): "your settings are correct — now click Add",
   * or, once the step is done, "an earlier attempt is still in the layout". Null for nothing to say.
   */
  coach?: (c: Ctx) => string | null;
  /** Extra help offered after several unsuccessful tries. */
  hint?: string;
  /** Carry the step out for the learner. The step is then recorded as "shown", not as done unaided. */
  showMe?: (c: Ctx) => void | Promise<void>;
  /** Where the camera should be so the target can be seen. Only applied if the target is not already in view. */
  camera?: (c: Ctx) => CameraPose | null;
  /**
   * Name things in the drawing for this step: which circle, line, point or board the words mean. Declarative —
   * the label layer (src/annotate) draws them and merges them with whatever the open tool already shows.
   * Refer to geometry by id looked up from the project (by name or relationship), never by fixed coordinates.
   */
  labels?: (c: Ctx) => StepLabel[];
  /** Bring everything `labels` names into the part of the view the card does not cover. The learner can still move the camera. */
  frame?: 'overhead' | 'keep';
  /** Small built-in diagram to show on the card. */
  figure?: 'miter' | 'bevel' | 'mouse' | 'entry';
  /** Called once when the step is first reached (remember ids and so on). */
  enter?: (c: Ctx) => void;
}

export interface Lesson {
  id: string;
  number: number;
  title: string;
  blurb: string;
  minutes: string;
  /** Builds the disposable practice project and, optionally, the opening camera. Uses ordinary commands only. */
  setup: () => { project: Project; camera?: CameraPose | 'overall' };
  steps: Step[];
  /** Honest notes shown on the completion screen (limits of the software this lesson ran into). */
  limits?: string[];
}

/** How an exercise was completed: by the learner unaided, by a demonstration, or skipped. No entry = in progress. */
export type StepResult = 'done' | 'shown' | 'skipped';
export const RESULT_LABEL: Record<StepResult | 'open', string> = { done: 'Completed independently', shown: 'Completed with demonstration', skipped: 'Skipped', open: 'In progress' };
export interface LessonProgress { step: number; completed: boolean; results: Record<string, StepResult> }
