# Implementation status — 0.1.0 (2026-12-22)

**Done** = implemented, exercised by automated tests, and looked at in the running application.
**Partial** = works within stated limits. **Not done** = absent.
Everything was verified in a Linux container with software rendering. Nothing was verified on Windows or Intel graphics.

## Foundation

| Item | Status | Notes |
| --- | --- | --- |
| TypeScript strict, React, Vite, Three.js, Zustand, Vitest, Playwright | Done | versions pinned; lockfile committed |
| React Three Fiber | Not used | deliberate — ARCHITECTURE.md decision 2 |
| Manifold WASM solid kernel | Done | |
| Offline, no CDN / fonts / telemetry | Done | portable copy tested with the network blocked |
| WebGL 2 detection, compatibility message, 2D plan fallback | Done / Partial | fallback is view-and-select |
| Tauri desktop shell | Skeleton | not compiled |

## Model, measurement, files

| Item | Status | Notes |
| --- | --- | --- |
| Persistent ids, kinds, nominal / actual / stock sizes, placement, machining history, assembly, layer, notes, lock, verification, source, revision | Done | |
| Generated vs hand-altered vs locked; conflicts never silently overwritten | Done | approval dialog with cancel; full undo |
| Imperial parsing and display (all listed forms; 1/2 … 1/64, decimal) | Done | 1/16 default |
| Editable lumber table | Done | saved per project |
| `.timberwright` v1: new, open, save, save as, duplicate, validation, refusal of damaged / newer files | Done | |
| Migration framework | Done (empty) | no older versions exist yet |
| Autosave and recovery | Done | browser storage, every 15 s |
| Undo / redo of every command | Done | not saved in the file |

## Tools

| Item | Status | Notes |
| --- | --- | --- |
| Add lumber, post, beam, joist, rim, blocking, decking, footing, railing parts, stair parts, generic object | Done | rectangular, round, hollow round stock |
| Select, multi-select, select all | Done | no box select |
| Move (typed, point-to-point, drag with snapping), rotate, resize, duplicate, delete | Done | resize is typed |
| Move relative to world or the piece's own directions | Done | |
| Move relative to a line / face / plane | Partial | via snapping, point-to-point and Align; no dedicated "along this face" mode |
| Align faces, centres, flush, gap, offset, distribute, on-centre spacing, fit between two points | Done | |
| Group / ungroup, lock, hide, isolate (layer "Only") | Done | one level of grouping |
| Layout: point, line, centerline, rectangle, circle, arc, polygon, offset, regular polygon, radial lines, cutting plane, elevation | Done | |
| Snapping with visible label and Shift / toggle override; grid | Done | |
| Crosscut, length trim, miter, bevel, compound | Done | long / short / centre reference shown |
| Rip, rectangular notch, hole | Done | |
| Cut to reference line / plane (follows the reference) | Done | |
| Circular and polygon boundary trim, many boards at once | Done | breaks patterns apart — see limitations |
| Cut in two with separate identities | Done | |
| Edit / disable / remove / reorder cuts; live waste preview; invalid and no-effect detection | Done | |
| Linear and radial patterns; count from a polygon's sides | Done | |
| Parent–child, shared dimensions via the register, dependent cuts, cycle detection | Done | fixed evaluation order, not a general solver |
| Decking / joist counts that grow automatically | Not done | |

## Viewing

| Item | Status | Notes |
| --- | --- | --- |
| Orbit, pan, zoom, focus, fit, reset, perspective / parallel | Done | |
| Views: Overall, Overhead, Front, Rear, Left, Right, Underneath, Isometric, Framing; saved views | Done | |
| Modes: shaded, edges, framing, x-ray, by type, by status | Done | |
| Orientation dial | Done | display only (not clickable) |
| Layer shown / see-through / hidden / only | Done | |
| Section cut (movable, three directions, flip) | Done | display only |
| Measure: distance (straight, level, rise), angle; pin and clear | Done | |
| Measure: radius, diameter, centre-to-centre, face-to-face as separate tools | Not done | use snapped distance |
| Dimension lines for length / width / thickness on the drawing | Not done | values are in Details |
| Graphics presets, adaptive quality, performance panel | Done | |

## Reports

| Item | Status | Notes |
| --- | --- | --- |
| Materials list, summary by size, CSV, two-way highlight | Done | modelled pieces only |
| Optimised purchase list | Not done | by design for now |
| Measurement register with source, status, notes, bound geometry, filters, missing summary | Done | |
| Model checks | Done | drawing checks only — never structural |
| PNG of the view | Done | |
| Printed drawings / PDF | Not done | |

## Examples and demonstrations

| Item | Status | Notes |
| --- | --- | --- |
| Kristen's Deck from 321 public commands → 709 pieces, full 360° walkway, three levels, pool left / house right | Done | preliminary; see SOURCE_RECONCILIATION.md |
| Woodworking cuts example | Done | |
| Circular walkway example | Done | decks one side only, to show the trim |
| Demonstration A, B, C in a real browser | Done | TESTING.md |
| Demonstration D (reproducibility) | Done | unit test rebuilds the deck from commands; A and B drive the interface |

## Performance work

| Item | Status |
| --- | --- |
| Instancing, shared shapes, merged batches, solid cache, on-demand drawing, adaptive resolution, CPU picking, disposal, model / display separation, presets, diagnostics, benchmark scenes | Done |
| Frustum culling | Per batch only |
| Selective display updates | Partial — model and solids are reused; display batches are refilled |
| Worker threads, deferred / time-sliced regeneration | Not done |
| Verification on the target laptop | Not done |

## Distribution

| Item | Status |
| --- | --- |
| Portable single HTML file | Built; tested from `file://` in headless Chromium |
| `npm start` launcher | Run on Linux |
| Windows `.cmd`, PowerShell 7 build script with progress, Windows workflow | Written, never run |
| Desktop installer | Not built |

## Tutorial and onboarding (added 2026-12-23, unreleased)

| Item | Status |
| --- | --- |
| Overlay on the real interface (dim, outline, pointer, card, auto-reposition) | Done; tested at 1366×768 and 1920×1080 |
| Welcome window, remembered choice | Done |
| Lesson list with time, progress and completion | Done |
| Start / resume / replay / skip / back / reset step / restart lesson / reset progress / exit | Done |
| Practice sandbox with full restore; autosave and recovery protected; save practice copy | Done |
| Validation from real state for all 16 step kinds | Done |
| Wrong-action guidance, hints after repeated tries, missing-target recovery | Done |
| 3D highlighting of pieces and points, camera assist, reduced motion | Done |
| Lessons 1–10 | All written; each walked end to end by test; lessons 1, 2, 4, 8 fully by hand, 3, 6, 9 largely by hand |
| Lessons 5, 7, 10 | Completed in tests through Show Me only (every step's check passes on the real result); not yet driven by hand in a test |
| "What's this?" help and tooltips | Done (about 100 controls) |
| Trial by a real first-time user; Windows; touchpad; high display scaling; screen reader | **Not done** |

## Labels in the drawing (added 2026-12-23, unreleased)

| Item | Status |
|---|---|
| Screen-space labels with leaders and markers, projected from 3D anchors | Done |
| Automatic placement: no overlaps, inside the view, clear of the tutorial card and view buttons, priority-based suppression | Done |
| Fields that take a layout line: candidates named in the drawing, click label / line / list | Done |
| Control ↔ geometry linking by hover and keyboard focus, both directions | Done |
| Per-option highlighting inside native drop-downs | Not possible; candidates are labelled in the drawing instead |
| Roles distinguished by line pattern, marker and icon as well as colour | Done |
| Labels for layout, move, rotate, duplicate, align, fit between, patterns, all cuts, measuring, Details dimensions | Done (see docs/VIEWPORT_LABELS.md for the exact list and gaps) |
| Kept / removed marks | Crosscut, rip, split; trim to circular / polygonal boundary. Not for other outlines |
| Declarative labels per tutorial step, merged with the tool's own | Done (lessons 4, 7, 8) |
| Framing a step's geometry into the part of the view the card leaves free | Done |
| Modes: Automatic, Tutorial only, Selected objects, Off; Labels button and L key; remembered | Done |
| Works offline in release/Timberwright.html | Done, tested from file:// with the network blocked |
| Touch input, screen readers | Not tested |

## Help while you work (added 2026-12-23, unreleased)

| Item | Status |
|---|---|
| One table of what each operation needs, checked against the real commands | Done |
| Reasons on every blocked ribbon button, tool button and Details box; mouse, keyboard and press | Done |
| Locked, hidden, isolated, off-screen, pattern-copy notes with a way on | Done |
| Missing layout line: offers to draw one and returns to the tool | Done |
| Specific messages for sizes; typed text kept; not-yet-entered mark | Done |
| Lessons watch what each exercise relies on | Done, all ten lessons |
| Guided / Standard / Minimal | Done |
| Piece obscured by another piece | Not detected |
| Try-out by the intended user on the intended laptop | Not done |
