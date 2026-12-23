# Testing

Results below are from 2026-12-23 on the development container (Linux, Node 22, headless Chromium with software
rendering). Nothing has been run on Windows.

## Unit tests — `npm test`

5 files, **132 tests, all passing**.

| File | Covers |
| --- | --- |
| `tests/units.test.ts` | every documented input form, rejection of bad input, formatting at each precision, round-trips, exact sums of fractions, metric conversion, lumber table |
| `tests/geometry.test.ts` | volumes and extents after crosscut / miter / bevel / compound / rip / notch / hole against hand-computed values; long/short point; cut-to-line and circle trims; invalid and no-effect cuts; split identity; solid cache |
| `tests/parametric.test.ts` | linear and radial patterns, place-between, reference-following cuts, measurement bindings, locked and hand-edited pieces (conflict, approval, cancel), cycle detection, undo/redo, file round-trip, damaged files, version handling |
| `tests/tutorial.test.ts` | lesson data (ten lessons, unique ids, text short enough for a card, every exercise has a demonstration, stated limits present), practice projects rebuild from commands, done / shown / skipped summary, help registry, card placement at three window sizes |
| `tests/samples.test.ts` | each example rebuilt from its command script; deck invariants (full 360° walkway, three levels, pool left of house, no excluded features, every provisional value flagged, guard recorded as unresolved); register bindings do not move anything on first use |

## Browser tests — `npm run test:e2e`

Playwright, 1366×768, real clicks and typing against the production build. **33 tests, all passing** (14 application, 19 tutorial). About 8 minutes.

| Demonstration | Test |
| --- | --- |
| A — basic carpentry | place, cut, miter, move, rotate, duplicate, measure, undo; measuring between two corners with real clicks and snapping; bad entries refused |
| B — circular walkway from an empty project | layout circle → offset → section lines → joist fitted between them → pattern around the circle → decking trimmed to the curve → resize the circle and watch it follow. (Changing the section count is covered by a unit test, not in the browser.) |
| C — existing demo | load Kristen's Deck, hide decking, resize a joist, move and lock a post, change a driving measurement (conflict dialog), undo; materials list, checks, performance panel |
| D — reproducibility | covered by A and B (interface) plus `tests/samples.test.ts` (the deck from commands only) |
| Other | save and reopen, damaged file refused, all views and display modes, layout at 1366×768 with panels collapsed, 1/16" precision, autosave recovery, 2D plan fallback, portable file offline from `file://` |

### Tutorial — `e2e/tutorial.spec.ts`

Every test uses the visible controls: real mouse clicks, drags, wheel and typing. Tests never set a completion flag;
they read progress only to assert on it.

| Requirement | Test |
| --- | --- |
| First launch, four choices, "don't show again" remembered | welcome dialog |
| Lesson list: titles, times, progress | lesson browser |
| Unsaved project, selection, view, undo/redo history, panels and ribbon restored; autosave refused while practising; recovery copy still the user's work | practice sandbox |
| Saving a practice project separately | practice sandbox (second test) |
| Lesson 1 completed by hand; summary reads "16 of 16 exercises on your own" | lesson 1 |
| Skip, back, exit midway, resume after restart, replay, reset progress | navigation and progress |
| Show Me recorded as shown, not done; does not auto-advance; reset step + doing it by hand upgrades it | navigation and progress (second test) |
| Camera steps need real camera movement (drag, right-drag, wheel, double-click, view buttons) | lesson 2 |
| 3D highlight is on the right piece, follows the camera and a window resize; highlighting changes nothing in the project; wrong piece gets specific guidance; keyboard alternative accepted | lesson 3 |
| Collapsed side panel reported and recoverable; hint after repeated tries | lesson 3 (second test) |
| Snapped tape clicks; measuring the wrong thing explained; `144` accepted for 12 ft, `12ft 6in`, `150`, `12' 6 3/8"`, `150-3/8`, `3/16`; a wrong length corrected | lesson 4 |
| Machining judged from the cut solid; wrong miter angle corrected; editing, disabling, removing a cut; undo | lesson 6 |
| Circular walkway built from nothing by hand, wrong polygon fit corrected, boards verified to lie between pool and edge, pool resized and followed, the re-trim limit shown | lesson 8 |
| Conflict dialog reviewed and cancelled; nothing changed; undo returns the post | lesson 9 |
| Every step of all ten lessons: card on screen, clear of its target, no missing target, at 1366×768 and 1920×1080; demonstrations complete each exercise and count as 0 done | every lesson (two tests) |
| "What's this?" explains without operating the control, works on disabled controls, opens the related lesson; tooltips | context help |
| Keyboard-only start, focus on the card, reduced motion, button size, no redraw while idle, listeners and highlights released on exit | accessibility and idle cost |
| Portable file from `file://` with the network blocked; progress survives a restart | portable copy, offline |

Lessons 5, 7 and 10 are covered by the every-lesson sweep (their checks pass on the results of the real controls
operated by Show Me) but have no test that performs them by hand.

## Benchmark — `npm run bench`

See PERFORMANCE.md.

## Not covered by automated tests

- The tutorial with a real person, a real mouse or touchpad, Windows, or display scaling above 100%.

- Any real GPU or any Windows machine.
- Mouse-drag orbiting feel, touchpad gestures, high-DPI scaling.
- The native file picker (tests use the download path).
- PowerShell script, `.cmd` launcher, Tauri build.
- Visual correctness is checked by state assertions plus screenshots that were inspected by eye during development,
  not by pixel comparison.
