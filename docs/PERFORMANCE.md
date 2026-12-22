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
