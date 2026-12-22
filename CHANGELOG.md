# Changelog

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
