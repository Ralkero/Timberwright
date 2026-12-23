# Performance

## Read this first

Every number below was measured on 2026-12-22 in a development container: a 4-core Xeon at 2.3 GHz, 15.7 GB RAM,
headless Chromium at 1366×768 drawing with **SwiftShader — software rendering on the CPU, no graphics hardware at
all**. These are **not** results for an Intel UHD laptop and must not be quoted as such. Software rendering is
usually slower at drawing than an integrated GPU, but that is an expectation, not a measurement.

Raw data: `docs/benchmarks/latest.json`. Reproduce with `npm run build && npm run bench`.

## Measured (software rendering)

| Scene | Pieces | Cut pieces | Draw calls | Triangles | Orbit avg | Orbit 95th pct | ≈ FPS | Select | Edit a length | Add a cut | Build scene | JS heap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Synthetic framing 100 | 88 | 18 | 9 | 1,554 | 16.7 ms | 17.3 ms | 60 | 33 ms | 34 ms | 32 ms | 19 ms | 8 MB |
| Synthetic framing 500 | 484 | 99 | 9 | 8,538 | 25.1 ms | 34.5 ms | 40 | 33 ms | 34 ms | 33 ms | 65 ms | 9 MB |
| Synthetic framing 2,000 | 1,980 | 405 | 9 | 34,922 | 38.4 ms | 43.6 ms | 26 | 33 ms | 40 ms | 41 ms | 1.0 s | 12 MB |
| Synthetic framing 5,000 | 5,000 | 1,021 | 9 | 88,090 | 63.2 ms | 76.0 ms | 16 | 57 ms | 82 ms | 89 ms | 8.2 s | 17 MB |
| Kristen's Deck | 709 | — | 9 | 31,970 | 34.4 ms | 44.4 ms | 29 | 33 ms | 35 ms | 44 ms | see below | 12 MB |

- "Select / Edit / Add a cut" are from the action until the result has been drawn. The measurement waits two display
  refreshes, so 33 ms is the floor.
- Pixel ratio during orbit was 0.8 (adaptive quality reduced it because frames were slow under software rendering).
- Application load to ready: 271 ms cold, 169 ms warm (local server, no network).
- Idle: **0 frames drawn in 2 seconds** with nothing changing.
- Six repeated loads of the deck: heap alternated 12–15 MB and the number of GPU geometry buffers stayed at 10 —
  no growth.
- Deck example: the status bar reports the 321 commands building in about 0.4–0.7 s. The benchmark's click-to-ready
  time for the deck was 4.4 s; that figure includes the benchmark's own waiting and was not broken down further.
- JS heap is the browser's figure for the page's script memory. Whole-process memory was not measured.

## Against the targets

| Target | Status |
| --- | --- |
| ≥ 30 FPS on the target laptop with a typical project | **Not verified.** Software rendering gave about 29 FPS on the deck and 40 FPS at 500 pieces. Must be measured on the laptop. |
| Several hundred pieces stay interactive | Met under software rendering (edits about 35 ms at 500–700 pieces). |
| Usable at 2,000 pieces | Under software rendering: 26 FPS orbit, 40 ms edits. Usable; laptop result unknown. |
| 5,000 pieces | Opens and edits (about 90 ms per edit), orbit 16 FPS in software. Building the synthetic scene took 8 s. A stress case, not a comfortable working size. |
| Low idle CPU | Met: nothing is drawn while idle. |
| Under 500 MB | JS heap under 20 MB in every scene. Process memory on Windows not measured. |
| About 5 s load | Met here (under 0.3 s from a local server). File-open time on a slow laptop disk not measured. |

## What has to be checked on the real laptop

1. The graphics name shown in Settings → Performance (it should say Intel, not SwiftShader or "Basic Render").
2. Frame rate while orbiting the deck in each preset (the panel shows FPS and frame time).
3. Time to load the deck example, and to open a saved deck file.
4. Whether the default preset chosen automatically is sensible (weak or software graphics start in Performance).
5. Task Manager memory for the browser tab with the deck open.
6. Battery-saver behaviour and whether the fan runs while idle.
7. Text size and button size at the laptop's Windows display scaling.

## What was built for performance

Instanced and merged batches (9 draw calls regardless of size), shared base shapes, solid cache keyed by shape,
on-demand drawing, adaptive pixel ratio, CPU picking with bounding-box rejection, explicit disposal of GPU buffers,
separation of the 64-bit model from 32-bit display meshes, three graphics presets, live diagnostics panel.

Not built: worker-thread regeneration, per-piece frustum culling, level-of-detail meshes, partial buffer updates.
See ROADMAP.md.

## Tutorial: on versus off

Measured 2026-12-23 with `npm run bench:tutorial` (raw figures in `benchmarks/tutorial.json`): Kristen's Deck,
1366×768, the same software-rendering container as above. Same caution applies — these are not laptop numbers.

| | Tutorial closed | Lesson open, piece outlined | After leaving the lesson |
| --- | --- | --- | --- |
| Frames drawn in 2 s while idle | 0 | 0 | 0 |
| Long tasks while idle | 0 | 0 | 0 |
| Orbit, average frame | 29.5 ms | 26.4 ms | 28.6 ms |
| Orbit, 95th percentile | 31.8 ms | 28.2 ms | 31.1 ms |
| Triangles | 31,970 | 28,466 | 31,970 |
| JS heap | 10 MB | 12 MB | 12 MB |
| Page elements | 194 | 304 | 148 |
| Frame listeners | 0 | 2 | 0 |

- The lesson-open column is **not** a like-for-like frame-time comparison: at that step the lesson has the decking
  hidden, so there are fewer triangles and the frame is slightly quicker. What the table does show is that the
  outline costs nothing measurable (one extra line object) and that frame time returns to the starting figure
  afterwards. The orbit benchmark draws the 3D view directly and does not include repositioning the card.
- Repositioning: a redraw plus the overlay re-measure completed within two display frames
  (33.2 ms round trip at 60 Hz) — the overlay does not hold a frame back.
- Starting a lesson (set the session aside, build the practice deck, draw): 342 ms. Leaving:
  92 ms.
- Idle cost is zero in all three states: no timer, no polling, no animation loop. The only animation is a CSS
  pulse on the outline, switched off under "reduce motion".
- No blur, no post-processing, no extra render pass, no network.
- Size: application script 1,040 kB → 1,187 kB (+147 kB, about +40 kB compressed); stylesheet 12 kB → 19 kB;
  portable `Timberwright.html` 2.70 MB → 2.86 MB.

## Labels in the drawing: on versus off

Measured 2026-12-23 with `npm run bench:labels` — Kristen's Deck (709 pieces), 1366×768, software WebGL (SwiftShader). Raw numbers: `docs/benchmarks/labels.json`.

| State | Labels shown | Idle frames in 2 s | Idle label redraws in 2 s | Orbit avg ms | Orbit p95 ms | Label pass median ms | Label pass p95 ms | JS heap MB |
|---|---|---|---|---|---|---|---|---|
| Labels off | 0 | 0 | 0 | 31.3 | 45.9 | 0 | 0 | 11 |
| Automatic, nothing to label | 0 | 0 | 0 | 34.2 | 45.9 | 0 | 0 | 11 |
| Crosscut tool open, labels on | 7 | 0 | 0 | 35.4 | 46.6 | 1.1 | 1.6 | 11 |
| Crosscut tool open, labels off | 0 | 0 | 0 | 31.5 | 41 | 0 | 0 | 11 |
| Radial lines form, three circles to choose from | 11 | 0 | 0 | 35.8 | 47.6 | 4 | 5.2 | 12 |
| "Selected objects" mode, all 709 pieces selected | 2 | 0 | 0 | 44.6 | 57.3 | 2.5 | 5.2 | 13 |

- **Idle cost is zero**: no frames and no label redraws while nothing moves, in every state.
- With nothing to label the layer holds no listeners and no frame callback; the difference between the first two
  rows is run-to-run noise of software rendering (the same code runs).
- The label pass (project, place, write SVG/HTML) runs only on frames the 3D view draws anyway. It was 14.7 ms in
  the radial-lines case before the placement search was pruned; the figures above are after.
- The orbit figure in the last row is dominated by the selection highlight of 709 pieces, which is not new.
- All of this is software rendering in a test container, not the target laptop. See "Read this first" above.
