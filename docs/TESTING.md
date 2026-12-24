# Testing

Results below are from 2026-12-23 on the development container (Linux, Node 22, headless Chromium with software
rendering). Nothing has been run on Windows.

## Unit tests — `npm test`

8 files, **198 tests, all passing**.

| File | Covers |
| --- | --- |
| `tests/units.test.ts` | every documented input form, rejection of bad input, formatting at each precision, round-trips, exact sums of fractions, metric conversion, lumber table |
| `tests/geometry.test.ts` | volumes and extents after crosscut / miter / bevel / compound / rip / notch / hole against hand-computed values; long/short point; cut-to-line and circle trims; invalid and no-effect cuts; split identity; solid cache |
| `tests/parametric.test.ts` | linear and radial patterns, place-between, reference-following cuts, measurement bindings, locked and hand-edited pieces (conflict, approval, cancel), cycle detection, undo/redo, file round-trip, damaged files, version handling |
| `tests/tutorial.test.ts` | lesson data (ten lessons, unique ids, text short enough for a card, every exercise has a demonstration, stated limits present), practice projects rebuild from commands, done / shown / skipped summary, help registry, card placement at three window sizes |
| `tests/assist.test.ts` | every operation's stated requirements against the real command (allowed ⇔ it works; locked ⇔ refused); wording for nothing / too few / too many selected; hidden, isolated, layer; patterns; missing layout lines; cut positions; levels; repeated tries are bounded |
| `tests/samples.test.ts` | each example rebuilt from its command script; deck invariants (full 360° walkway, three levels, pool left of house, no excluded features, every provisional value flagged, guard recorded as unresolved); register bindings do not move anything on first use |

## Browser tests — `npm run test:e2e`

Playwright, 1366×768, real clicks and typing against the production build. **100 tests, all passing** (14 resuming and skipping; 37 application, portable file, labels and update notice; 28 tutorial; 2 every-lesson sweeps; 19 assistance). About 17 minutes one after another; about 5 with the suites split into parallel parts.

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
| Show Me recorded as shown, not done; does not auto-advance; Try It Myself + doing it by hand upgrades it | navigation and progress (second test) |
| Lesson 8 step 6: clean completion; count typed without Enter; "settings correct, click Add" remark | tutorial-steps: first test |
| Wrong outer circle then a correction without Undo is accepted at once; the message names the wrong setting; later steps use the accepted lines, and cutting to the abandoned ones is explained | tutorial-steps: second test |
| Wrong count then Undo; stale correction disappears; Try Again keeps the form | tutorial-steps: third test |
| Several abandoned radial sets in any order; Do It Again clears them | tutorial-steps: fourth test |
| Circles chosen from labels in the drawing give the same command as the lists; ✓ / ✗ on labels follow the step | tutorial-steps: second and fifth tests |
| Show Me from a stuck state starts clean and passes the step's own check; panel with three choices; no auto-advance; replay does not pile up geometry; Try It Myself restores project, history, tool and form; by hand afterwards upgrades to done; lesson then runs to its end | tutorial-steps: sixth test |
| Reset Step six times: identical project, history, selection, tool, view and checkpoint count each time | tutorial-steps: seventh test |
| Back to a finished exercise, decline and accept the "undoes later steps" question, consistent checkpoint afterwards | tutorial-steps: eighth test |
| Skip sets up from a clean start, says so, records skipped | tutorial-steps: ninth test |
| Lesson 7: wrong line then right line without Undo | tutorial-steps: lesson 7 |
| The user's own project, history and selection after attempts, demonstrations, resets and exit; no checkpoints kept | tutorial-steps: last test |
| `accept` / `held` / `attempts` / `leftovers`; no lesson looks objects up by position | unit: "which object an exercise is about" |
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

### Assistance — `e2e/assist.spec.ts`

| Requirement | Test |
| --- | --- |
| The reported case: deselect → explained; form still open and values kept; wrong piece named; two pieces explained and not overruled; Select Board; nine boards by hand; the lesson moves on by its own check | Lesson 8, step 14 |
| Hidden layer, deleted, undone past the start, ribbon tab, locked, Details closed | recovery in any lesson |
| Correct work is never interrupted, in all ten lessons | nothing is said while… (×3) |
| Missing, too few, too many; grey buttons by mouse and keyboard; shortcuts; repeated tries; locked; hidden layer; off screen; closed panel; bad sizes; missing layout line and return; Undo / Redo; three levels remembered; clean-up; nothing runs at rest | ordinary work |

### Resuming, skipping, Lesson 8 step 19 — `e2e/resume.spec.ts`

Resuming each of the ten lessons at its last step gives the same pieces, layout and patterns as working through it.
Step 19 by hand and with Show Me after resuming, with a rim that came loose, a locked rim, and a hand-changed copy.
Every exercise of Lesson 8 skipped, through to the end.

### Labels in the drawing — `e2e/labels.spec.ts`

Geometry is identified the way a person does it: by the words on the label in the drawing. Internal ids are read
back only afterwards, to check the label named the right thing.

| Requirement | Test |
| --- | --- |
| Circle identification; label name equals the list's option; label click fills the field; nothing is added by choosing | candidates carry the names from the list |
| Concentric circles labelled apart; each leader ends on its own circle (anchor accuracy ≤ 2.5 px); inner / outer told apart; non-candidates not offered | concentric circles |
| Hover sync and keyboard-focus sync, control → drawing and drawing → control and list row | hover and keyboard focus |
| Clicking the line itself; invalid selection explained and refused; camera and selection untouched | clicking the line itself |
| Camera movement: orbit drag, wheel zoom, view presets, perspective and parallel, side panel closed/open, window resize | orbit, zoom, projection change |
| Label cleanup when the tool closes; object deletion; undo / redo; geometry regeneration after a resize | labels go when the operation ends |
| No redraw while idle; highlighting leaves the project file and undo history byte-identical | an idle screen draws nothing |
| The four modes; Labels button; L key; preference restored after a restart | label visibility |
| Other tools: crosscut (incl. long / short point and cut-line position), move, duplicate, align, row pattern, Details dimensions on focus, measuring | other tools |
| Lesson 8 start to finish, every circle, line and corner chosen by clicking its label; choosing never completes a step; all exercises recorded as done by hand | lesson 8 through the viewport labels |
| A wrong choice does not complete the step; labels clear on step change and on exit | a wrong choice |
| 1366×768, 1920×1080, and the CSS sizes those give at 125% and 150% scaling: no overlaps, nothing under the card, requested circle wholly visible, no clipped names | labels stay readable (×4) |
| Portable file from `file://`, network blocked; preference survives a restart | portable copy, offline |

Unit tests for the engine are in `tests/annotate.test.ts` (18): anchors, concentric separation, deleted and
regenerated geometry, placement rules, and a check that the engine's source names no lesson geometry.

Not covered: lessons 4 and 7 point labels have no dedicated assertion beyond the every-lesson sweep; rotate,
fit-between (outside lesson 8), radial pattern (outside lesson 8), notch, drill, rip and split labels are exercised
by the screenshot script but have no assertions; touch and screen readers.

### Update notice — `e2e/update.spec.ts`

GitHub's answer is supplied by the test. Newer release announced, download link confined to the project's release
pages, "Not now" remembered, once-an-hour limit, "Check now", what-to-do text after starting the download, nothing
shown for same / older / pre-release / file-less releases, silence when blocked or refused, switch-off remembered.
Every other browser test opens the page with `?fresh`, which leaves the automatic check off, so the offline tests
still assert zero network requests.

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
