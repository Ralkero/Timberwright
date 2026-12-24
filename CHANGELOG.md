# Changelog

## 0.1.3

- The portable file carries its version in its name: `Timberwright-v0.1.3.html`.
- The version shown inside the program now matches the release number. The files released as v0.1.1 and v0.1.2 called
  themselves 0.2.0, so they do not notice this release and have to be replaced by hand once.

## Resuming lessons, and Lesson 8 step 19 (part of 0.1.3)

- Fixed: Lesson 8, step 19 (The pool is bigger than you thought) could be finished neither by hand nor with Show Me
  after **resuming** the lesson. Resuming redoes the earlier exercises; it pressed "Fit between" before the button had
  been drawn, missed it, and did not notice, so the rim joist was never fitted and could not follow the pool. The same
  happened to the row pattern in Lesson 7 (step 8) and to step 17 of Inspecting.
- Resume and Skip now check that each exercise they carry out really worked, try once more if not, and never build on
  one that did not: Resume opens the lesson there, Skip says so.
- In Lesson 8 a rim joist that no longer follows the layout (moved or changed by hand) or is locked is pointed out at
  once, with Undo, Fit It Again or Unlock. Before, nothing was said and step 19 could not be finished.
- Fixed: Show Me at step 19 stopped at the "Review before changing" question when a piece had been changed by hand.

## 0.1.2 — 2026-12-23 (called itself 0.2.0)

## Help while you work (part of 0.1.2)

- Fixed: in Lesson 8, step 14 (A row of boards), deselecting the board left the row-pattern controls dead with no
  explanation. The card now says what is missing and offers Highlight Board, Select Board and Show Me. The same
  applies to every exercise that relies on a piece, a tool, a panel or an earlier step.
- Every grey button and box says why, on pointing, on keyboard focus and when pressed, and offers a way on.
- Tool forms stay open, with what was typed, while nothing is selected.
- Notes for locked, hidden and off-screen pieces and for pattern copies; warnings before a cut takes a pattern apart
  or passes over locked boards.
- A tool that needs a circle or line offers to draw one, then leads back.
- Messages about sizes name the problem and an entry that works; an unusable entry can no longer be passed over by
  pressing the button.
- Settings → Guide → Help: Guided, Standard, Minimal. The label setting has moved beside it.
- Fixed: the text of a cut problem in Details read "[object Object]".
- Fixed: Ungroup looked only at the first selected piece.
- Fixed: the Offset tool offered lines and arcs, which cannot be offset.
- Fixed: a name label lying over a board kept the board from being clicked.
- Fixed: M, R and T did nothing visible while Details was closed.
- docs/USABILITY_AUDIT.md, docs/CONTEXTUAL_ASSISTANCE.md.

## 0.1.1 — 2026-12-23 (called itself 0.2.0)

Adds the tutorial, the labels in the drawing (both described below) and an update check.

- Update check: when the computer is online, Timberwright asks GitHub's public releases address whether a newer
  version has been published and, if so, shows a notice with a download. One request, at most once an hour;
  nothing about the user or their drawings is sent; silent when offline or refused. Settings → Updates switches it
  off and has "Check now". The file cannot replace itself — the new one is downloaded and swapped in by hand.
- The version number now comes from package.json alone.
- Workflow that attaches the portable file to a published release (written, not yet run). See docs/RELEASING.md.

## Tutorial step fixes (2026-12-23, part of 0.1.1)

- Fixed: in Lesson 8, step 6 (Section lines), a correct set of radial lines was refused when an earlier, wrong set
  was still in the layout. The lesson judged the first radial lines in the project instead of the ones just made,
  so the card kept saying "Not quite" although the form and the drawing were right. The same mistake was present in
  the circle, offset, ring, rim-pattern and decking-row steps of Lesson 8 and in the line, row-pattern and
  radial-pattern steps of Lesson 7; all are fixed the same way. A correct attempt now counts at once.
- Corrections name the setting that is wrong and what it should be. A separate remark says when the settings are
  right and only "Add to layout" is left, and when an earlier attempt is still in the layout.
- A ✓ on a label in the drawing during a lesson now means the form holds the one the step asks for; a different
  choice shows ✗. Outside lessons the ✓ reads "chosen".
- Reset Step is a button on every exercise card (it was under More). It restores the layout, lumber, selection,
  tool, form values, view and Undo history to how they were before the exercise, and can be repeated.
- Show Me starts from the step's clean starting state, must pass the step's own check, and then offers Try It
  Myself, Replay Demonstration and Continue to Next Step. It no longer adds to whatever a failed attempt left.
- Try Again removes the failed attempt but keeps what was typed. Skip Step sets the step up from a clean start.
- Going Back to a finished exercise and repeating it now works; if later steps had been reached, the card asks
  first and explains that they are undone in the practice project.
- Each exercise shows In progress / Completed independently / Completed with demonstration / Skipped.
- Fixed: a camera glide still in flight could carry the view away again after a view button or a reset.
- Fixed: the layout form's preview did not come back after Undo removed the line just added.
- Details: docs/TUTORIALS.md ("Which object an exercise is about", "Checkpoints, Reset Step and Show Me").

## Labels in the drawing (2026-12-23, part of 0.1.1)

- Contextual labels in the 3D view: the thing a form field, tool or lesson step refers to is named in the drawing,
  with a leader line to the exact circle, line, point, end or board. Names match the form's own lists.
- Fields that take a layout line can be filled by clicking the label or the line itself, as well as from the list.
  All three use the same selection code; a line that cannot be used says so and changes nothing.
- Hovering or tabbing to a control emphasises its geometry; hovering labelled geometry outlines its control and its
  row in the Layout / Parts list.
- Kept / removed sides are stated for crosscuts, rips, splits and trims to a circular or polygonal boundary.
- Lesson 8 (circular walkway) names every circle, line and corner at every stage; lessons 4 and 7 gained point
  labels. Lesson 8 now starts by looking straight down (the "overhead" step moved to the front; 22 steps as before).
- Settings → Labels in the drawing: Automatic, Tutorial only, Selected objects, Off. "Labels" button and the L key
  hide and show them for the moment. Remembered on this computer.
- No change to construction geometry, the project file format or the examples. No new measuring abilities.
- Details: docs/VIEWPORT_LABELS.md.

## Interactive tutorial (2026-12-23, part of 0.1.1)

- Built-in tutorial that runs over the real application: welcome window on first launch, lesson list, ten lessons,
  progress remembered on this computer. Help menu in the top bar: start, resume, replay, browse, reset, exit.
- Practice sandbox: the user's project, unsaved changes, undo history, view and workspace are set aside during a
  lesson and restored afterwards; autosave and the recovery copy are left alone; "Tutorial Practice" label.
- Steps are checked against real application state. "Show Me" operates the real controls and is recorded
  separately from exercises done unaided.
- "What's this?" context help and plain tooltips on the tool buttons.
- Fixed: the +, − and Fit buttons at the top left of the drawing were drawn underneath the 3D view and could not
  be clicked (present in 0.1.0).
- Fixed: the top bar could push the window wider than 1366 px when the project name was long.
- Added "Select all found" to the Parts list search.
- No change to construction geometry, the project file format or the examples.

## 0.1.0 — 2026-12-22

First functional version.

- Measurement library (imperial fractions, metric entry, display precision).
- Construction model with nominal / actual lumber sizes and an editable lumber table.
- Machining engine on the Manifold solid kernel: crosscut, miter, bevel, compound, rip, notch, hole, cut to reference,
  trim to boundary, split. Editable cut history with waste preview.
- Layout references, snapping, linear and radial patterns, measurement-driven layout, conflict reporting for
  hand-edited and locked pieces.
- WebGL 2 viewport (instanced and merged batches, on-demand redraw), nine views, six display modes, section cut,
  2D plan fallback.
- Project files (`.timberwright`, version 1), autosave and recovery, undo / redo.
- Materials list with CSV export, measurement register, model checks, performance panel.
- Examples: basic cuts, circular walkway, Kristen's Deck (preliminary).
- Portable single-file build; launcher; benchmark and screenshot scripts.
- Not yet tested on Windows hardware; desktop installer skeleton present but not built. See docs/KNOWN_LIMITATIONS.md.
