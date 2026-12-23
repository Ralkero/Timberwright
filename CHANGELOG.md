# Changelog

## 0.2.0 — 2026-12-23

Adds the tutorial, the labels in the drawing (both described below) and an update check.

- Update check: when the computer is online, Timberwright asks GitHub's public releases address whether a newer
  version has been published and, if so, shows a notice with a download. One request, at most once an hour;
  nothing about the user or their drawings is sent; silent when offline or refused. Settings → Updates switches it
  off and has "Check now". The file cannot replace itself — the new one is downloaded and swapped in by hand.
- The version number now comes from package.json alone.
- Workflow that attaches the portable file to a published release (written, not yet run). See docs/RELEASING.md.

## Labels in the drawing (2026-12-23, part of 0.2.0)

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

## Interactive tutorial (2026-12-23, part of 0.2.0)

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
