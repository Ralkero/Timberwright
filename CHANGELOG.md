# Changelog

## Unreleased — interactive tutorial (2026-12-23)

Not released. Awaiting review of the implementation and test results.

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
