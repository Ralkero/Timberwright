# Architecture

## Shape of the program

```
src/core/      no browser, no rendering — runs under Node for tests
  units/         length parsing and formatting
  lumber/        nominal → actual size table
  model/         Project, Component, MachiningOp, Reference, PatternArray, Measurement …
  geometry/      references, machining solids, Manifold evaluation + cache, bounds
  commands/      execute(project, command) → new project; regeneration; undo history
  io/            .timberwright serialize / validate / migrate
  report/        materials inventory
  validate/      model checks
  samples/       examples, written as scripts of ordinary commands
src/state/     Zustand store (project + interface state), file open/save, autosave
src/render/    Three.js viewport: batches, picking, snapping, cameras, overlays
src/ui/        React interface: toolbar, ribbons, panels, tool forms, 2D plan fallback
```

**One rule holds it together:** the only way to change a project is `execute(project, command)`. The interface,
the examples and the tests all go through it. That is what makes the fundamental requirement checkable — the deck is a
list of 321 commands of the same kinds the buttons send, and `tests/samples.test.ts` rebuilds it from them.

## Decisions

| # | Decision | Why | Given up |
| --- | --- | --- | --- |
| 1 | TypeScript strict, React, Vite, Zustand | as requested; small, well known, offline | — |
| 2 | Three.js used directly, not React Three Fiber | the scene is a handful of batches rebuilt from the model; an imperative viewport class makes on-demand drawing, batching and disposal explicit and keeps React out of the frame loop | R3F's declarative convenience |
| 3 | Manifold (WASM) for cuts | watertight booleans, fast, 600 kB, offline | true curved faces (see GEOMETRY_ENGINE.md) |
| 4 | Inches as float64 with exact rational parsing | dyadic fractions are exact; simple and fast | exact arithmetic for non-dyadic values |
| 5 | Commands return a new project; undo keeps snapshots | trivially correct undo/redo of *everything*, including regeneration side effects; unchanged records are shared between snapshots | memory grows with history |
| 6 | Machining stored as operations in the piece's own frame | cuts survive moving and rotating; identical pieces share one cached solid | world-space cuts must be converted (done for cut-to-line and trim) |
| 7 | Regeneration is explicit and ordered: measurements → references → between/anchor → patterns → reference-following cuts | predictable; easy to detect cycles; conflicts can be collected before applying | not a general constraint solver |
| 8 | Hand-edited or locked pieces are never overwritten; regeneration reports a conflict and waits for approval | required behaviour | patterns can become partly manual |
| 9 | WebGL 2 with a 2D SVG plan fallback | Intel UHD supports WebGL 2; no WebGPU dependency; the plan view still lets a drawing be read where 3D fails | the fallback is view-and-select only |
| 10 | Picking on the CPU against bounding boxes then triangles | no extra render pass, works with instancing, costs nothing while idle | slower than GPU picking beyond ~10k pieces |
| 11 | Single-file portable HTML as the first distribution; Tauri installer later | double-click, no install, testable here | no file associations, Save goes to Downloads |
| 12 | Regeneration runs on the main thread | simplest correct version; deck rebuild is 0.4–0.7 s once, edits are ~35–100 ms | long rebuilds block the interface (see ROADMAP) |
| 13 | No external services of any kind | privacy and offline use | — |

## Rendering

- All uncut boxes are one `InstancedMesh`; all uncut rounds another; all cut pieces are merged into one mesh with
  per-vertex colour. Edges, selection and layout lines are separate line batches. The deck draws in 9 draw calls.
- Nothing is drawn unless something changed (camera, model, selection, hover). Idle frames measured: 0.
- With *adaptive quality* on, the pixel ratio drops while the camera is moving if frames are slow, and a sharp frame
  is drawn when it stops. Shadows exist only in the High quality preset.
- An edit leaves every unchanged piece's record and cached solid untouched (tested); the display batches are then
  refilled from them, which measured 2–33 ms for 100–5,000 pieces. Per-piece partial buffer updates are not done yet.
- GPU buffers are disposed when batches are rebuilt; repeated project loads hold a constant number of geometry buffers
  (measured in the benchmark).
- Graphics presets (Performance / Balanced / High quality) change pixel ratio, shadows, antialiasing and edge drawing.
  They never touch the model.

Culling is per batch (Three.js frustum culling), not per piece. See KNOWN_LIMITATIONS.md.
