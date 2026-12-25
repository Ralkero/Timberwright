# Screenshots

Captured from the running application by `npm run screenshots` (headless Chromium, 1366×768 at 2× scale, software
rendering). Every picture is the real interface driven by the script in `scripts/screenshots.mjs`; nothing is drawn or
retouched by hand. They show only the bundled examples — no photographs, file paths, account names or other private
information. Kristen's Deck is a preliminary model; see `../SOURCE_RECONCILIATION.md`.

**[preview/](preview)** holds the six pictures on the project's front page, taken from the released v0.1.3 file with
`npm run screenshots:preview`. The numbered pictures below were taken from the first version (0.1.0); the program has
changed since.

| Subject | File |
| --- | --- |
| Empty project workspace | [01-empty-project.png](01-empty-project.png) |
| Overall application interface (toolbar, layers, drawing, details) | [02-deck-presentation.png](02-deck-presentation.png) |
| Kristen's Deck, primary presentation angle | [02-deck-presentation.png](02-deck-presentation.png) |
| Overhead deck view | [03-deck-overhead.png](03-deck-overhead.png) |
| Underneath framing view | [07-deck-underneath.png](07-deck-underneath.png) |
| Deck with surface boards hidden (framing mode) | [12-deck-framing.png](12-deck-framing.png), plan: [13-deck-framing-plan.png](13-deck-framing-plan.png) |
| Individual component properties (a joist selected) | [23-deck-joist-selected.png](23-deck-joist-selected.png) |
| Machining operation interface (miter with waste in red) | [31-cut-preview-waste-in-red.png](31-cut-preview-waste-in-red.png) |
| Circular walkway demonstration | [40-circular-example.png](40-circular-example.png), [41](41-circular-example-plan.png), [42](42-circular-example-framing.png) |
| Measurement register | [19-deck-measurement-register.png](19-deck-measurement-register.png) |
| Material inventory | [20-deck-materials-list.png](20-deck-materials-list.png) |

Also here: front, rear, pool-side and isometric views (04–06, 08), the three levels (09), the far side of the walkway
(10), the existing deck and stairs (11), display modes by status / by type / x-ray / edges (14–17), section cut (18),
model checks (21), performance panel (22), the cuts example (30) and the measure tool (43).

## Tutorial (captured with `npm run screenshots:tutorial`)

Each is the real application with the tutorial running over it.

| Subject | File |
| --- | --- |
| Welcome window | [50](50-tutorial-welcome.png) |
| Lesson list | [51](51-tutorial-lesson-browser.png) |
| Toolbar spotlight | [52](52-tutorial-toolbar-spotlight.png) |
| Left panel guidance | [53](53-tutorial-left-panel.png) |
| Details panel guidance | [54](54-tutorial-details-panel.png) |
| Camera instructions | [55](55-tutorial-camera-instructions.png) |
| Highlighted piece in the 3D view | [56](56-tutorial-highlighted-piece.png) |
| Guided measuring between two marked points | [57](57-tutorial-measure-points.png) |
| Guided dimension entry | [58](58-tutorial-dimension-entry.png) |
| Guided board placement | [59](59-tutorial-board-placement.png) |
| Guided angled cut | [60](60-tutorial-angled-cut.png) |
| Circular walkway exercise | [61](61-tutorial-pool-walkway-fit-rim.png), [62](62-tutorial-pool-walkway-trim.png), [63](63-tutorial-pool-walkway-after-resize.png) |
| Reviewing a change before it is applied | [64](64-tutorial-review-change.png) |
| Lesson complete (done with Show Me — and says so) | [65](65-tutorial-lesson-complete.png) |
| "What's this?" help | [66](66-whats-this-help.png) |
| 1920×1080 | [67](67-tutorial-1920x1080.png) |

## Labels in the drawing — before and after

`labels-before/` was captured from the build before the label system existed; `labels-after/` by
`npm run screenshots:labels`, which carries out Lesson 8 through the ordinary controls and clicks the labels in the
drawing by their visible text.

| Stage | Before | After |
|---|---|---|
| Pool circle | [before](labels-before/01-pool-circle-and-offset-form.png) | [preview](labels-after/01a-pool-circle-preview.png), [added](labels-after/01b-pool-circle-added.png) |
| Offset: which line? | [before](labels-before/01-pool-circle-and-offset-form.png) | [asked](labels-after/02a-offset-which-line.png), [preview](labels-after/02b-offset-preview.png), [added](labels-after/02c-offset-added.png) |
| Segmented perimeter | [before](labels-before/02-ring-form.png) | [asked](labels-after/03a-ring-which-circle.png), [preview](labels-after/03b-ring-preview.png) |
| Radial lines: inner circle | [before](labels-before/04-radial-inner-focused.png) | [asked](labels-after/04a-radial-inner-requested.png), [field focused](labels-after/04b-radial-inner-field-focused.png) |
| Radial lines: outer circle | [before](labels-before/05-radial-outer-focused.png) | [asked](labels-after/04c-radial-inner-chosen-outer-requested.png), [field hovered](labels-after/04d-radial-outer-field-hovered.png) |
| Radial layout | [before](labels-before/06-radial-layout.png) | [preview](labels-after/04e-radial-preview.png), [added](labels-after/04f-radial-layout.png) |
| Fit between two corners | [before](labels-before/07-segment-fit-between.png) | [first](labels-after/07a-between-first-point.png), [both](labels-after/07b-between-both-points.png) |
| Cut to a section line | [before](labels-before/08-cut-to-line.png) | [asked](labels-after/08a-cut-to-line-requested.png), [chosen](labels-after/08b-cut-line-chosen.png), [second](labels-after/08c-cut-second-line.png) |
| Pattern round the pool | — | [around](labels-after/09a-pattern-around.png), [centre](labels-after/09b-pattern-centre.png) |
| Circular trimming | [before](labels-before/09-trim-to-pool.png) | [asked](labels-after/11a-trim-boundary-requested.png), [pool: kept / removed](labels-after/11b-trim-pool-kept-removed.png), [edge: kept / removed](labels-after/11d-trim-edge-kept-removed.png) |
| Completed walkway | [before](labels-before/11-completed-walkway.png) | [done](labels-after/13-completed-walkway.png) |

Other tools (ordinary project, no lesson): [crosscut with miter](labels-after/20-crosscut-miter.png),
[rip](labels-after/21-rip.png), [move](labels-after/22-move.png), [duplicate](labels-after/23-duplicate.png),
[align](labels-after/24-align.png), [row pattern](labels-after/25-row-pattern.png),
[Details: stock length](labels-after/26-details-stock-length-focused.png),
[measure](labels-after/27-measure-two-points.png),
[choosing with no lesson](labels-after/28-free-choice-inner-circle.png),
[label hovered, field linked](labels-after/29-hover-label-links-field.png),
[Settings](labels-after/30-settings-label-mode.png).

## Tutorial step fixes (Lesson 8, step 6)

Taken at 1366×768 in software-rendered Chromium.

| What | Picture |
| --- | --- |
| Before: correct lines (12, pool circle to ring) refused because an earlier 8-line set was still in the layout | [before](step-fix-0-before-correct-lines-refused.png) |
| Before: Show Me from that state added a third set and still did not complete | [before](step-fix-0-before-show-me-piles-up.png) |
| After: the correction names the one wrong setting | [1](step-fix-1-specific-message.png) |
| After: the form has been corrected; the card says so and what to press | [2](step-fix-2-settings-now-correct.png) |
| After: the corrected lines are accepted; the left-over attempt is mentioned | [3](step-fix-3-accepted-with-leftover.png) |
| After: Show Me waits with Try It Myself / Replay Demonstration / Continue to Next Step | [4](step-fix-4-after-show-me.png) |
| After: repeating an earlier exercise asks first | [5](step-fix-5-repeat-asks-first.png) |

## Help while you work

Taken at 1366×768 in software-rendered Chromium; four of them also at 1920×1080 in [assist-after/1920](assist-after/1920).

| What | Before | After |
| --- | --- | --- |
| Lesson 8, step 14, board deselected | [before](assist-before/01-step14-deselected.png) | [after](assist-after/01-step14-deselected.png) |
| The row-pattern form with nothing selected | [before](assist-before/02-step14-row-form-open.png) | [after](assist-after/02-step14-row-form-open.png) |
| Highlight Board | — | [after](assist-after/03-step14-highlight-board.png) |
| The wrong piece selected | [before](assist-before/04-step14-wrong-piece.png) | [after](assist-after/04-step14-wrong-piece.png) |
| Put right with Select Board | [before](assist-before/05-step14-recovered.png) | [after](assist-after/05-step14-recovered.png) |
| No lesson: a tool with nothing selected | [before](assist-before/06-missing-selection.png) | [after](assist-after/06-missing-selection.png) |
| A grey button pressed | [before](assist-before/07-disabled-control.png) | [after](assist-after/07-disabled-control.png) |
| A locked piece | [before](assist-before/08-locked-piece.png) | [after](assist-after/08-locked-piece.png) |
| A piece on a hidden layer | [before](assist-before/09-hidden-layer.png) | [after](assist-after/09-hidden-layer.png) |
| Sizes that cannot be used | [before](assist-before/10-invalid-measurement.png) | [after](assist-after/10-invalid-measurement.png) |
| No circle to offset from | [before](assist-before/11-missing-reference.png) | [after](assist-after/11-missing-reference.png) |
| Settings → Guide → Help | — | [after](assist-after/12-assistance-setting.png) |
