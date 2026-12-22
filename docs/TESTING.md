# Testing

Results below are from 2026-12-22 on the development container (Linux, Node 22, headless Chromium with software
rendering). Nothing has been run on Windows.

## Unit tests — `npm test`

4 files, **121 tests, all passing**.

| File | Covers |
| --- | --- |
| `tests/units.test.ts` | every documented input form, rejection of bad input, formatting at each precision, round-trips, exact sums of fractions, metric conversion, lumber table |
| `tests/geometry.test.ts` | volumes and extents after crosscut / miter / bevel / compound / rip / notch / hole against hand-computed values; long/short point; cut-to-line and circle trims; invalid and no-effect cuts; split identity; solid cache |
| `tests/parametric.test.ts` | linear and radial patterns, place-between, reference-following cuts, measurement bindings, locked and hand-edited pieces (conflict, approval, cancel), cycle detection, undo/redo, file round-trip, damaged files, version handling |
| `tests/samples.test.ts` | each example rebuilt from its command script; deck invariants (full 360° walkway, three levels, pool left of house, no excluded features, every provisional value flagged, guard recorded as unresolved); register bindings do not move anything on first use |

## Browser tests — `npm run test:e2e`

Playwright, 1366×768, real clicks and typing against the production build. **14 tests, all passing.**

| Demonstration | Test |
| --- | --- |
| A — basic carpentry | place, cut, miter, move, rotate, duplicate, measure, undo; measuring between two corners with real clicks and snapping; bad entries refused |
| B — circular walkway from an empty project | layout circle → offset → section lines → joist fitted between them → pattern around the circle → decking trimmed to the curve → resize the circle and watch it follow. (Changing the section count is covered by a unit test, not in the browser.) |
| C — existing demo | load Kristen's Deck, hide decking, resize a joist, move and lock a post, change a driving measurement (conflict dialog), undo; materials list, checks, performance panel |
| D — reproducibility | covered by A and B (interface) plus `tests/samples.test.ts` (the deck from commands only) |
| Other | save and reopen, damaged file refused, all views and display modes, layout at 1366×768 with panels collapsed, 1/16" precision, autosave recovery, 2D plan fallback, portable file offline from `file://` |

## Benchmark — `npm run bench`

See PERFORMANCE.md.

## Not covered by automated tests

- Any real GPU or any Windows machine.
- Mouse-drag orbiting feel, touchpad gestures, high-DPI scaling.
- The native file picker (tests use the download path).
- PowerShell script, `.cmd` launcher, Tauri build.
- Visual correctness is checked by state assertions plus screenshots that were inspected by eye during development,
  not by pixel comparison.
