# The built-in tutorial

The tutorial runs **on top of the real application**. It never draws a copy of the interface: every button a lesson
points at is the working button, every exercise is carried out with the ordinary tools on a real (disposable)
project, and a step is only marked done when the application's own state says the thing was done.

Status on 2026-12-23: all ten lessons are written and each is exercised end to end by automated tests
(see [TESTING.md](TESTING.md)). Nothing has been tried by a first-time user or on Windows hardware yet — see
"Limits" at the end.

## Where the code lives

Everything is in `src/tutorial/`. The rest of the application knows about it in six small places (listed under
"Touch points").

| File | What it is |
| --- | --- |
| `types.ts` | The content model: `Lesson`, `Step`, `Target`, and `Ctx` (the read-only view of the application handed to every check). |
| `lessons/l01.ts` … `l10.ts` | The lessons. Plain data: text, what to point at, and checks. One file per lesson. |
| `lessons/index.ts` | The ordered list of lessons. |
| `lessons/kit.ts` | Helpers for writing lessons: target shorthands, common checks, and the "Show Me" actions that press real controls. |
| `practice.ts` | The practice projects. Each is built by running ordinary commands, exactly like the examples. |
| `engine.ts` | The state machine: start / resume / next / back / skip / show me / reset step / exit, progress storage, and step checking. Knows nothing about any particular lesson. |
| `sandbox.ts` | Sets the user's session aside when a lesson starts and puts it back when it ends. |
| `Overlay.tsx` | What is drawn: the dimming, the outlines, the card, the welcome window, the lesson list, the completion screen and "What's this?". |
| `help.ts` | The context-help text, keyed by control name. Also supplies the plain tooltips. |

## How a step is checked

There is no timer loop and no recording of mouse positions or click sequences.

1. While a lesson is open the engine listens for three things: a change in the application store, a frame drawn by
   the 3D view, and a click / change / key on the page (capture phase, read-only).
2. Any of those schedules **one** check on the next animation frame.
3. The check builds a `Ctx` and calls the step's `done(c)`. If it is true, the step is complete. If not, and the
   learner has done *something*, `wrong(c)` may return a one-line correction.

Because `done` looks at results rather than gestures, any legitimate way of doing the thing counts: a menu or its
keyboard shortcut, `12'` or `144`, clicking a piece in the view or its name in the Parts list.

When a lesson is closed every listener is removed and the overlay is unmounted. A test asserts that the frame
listener count and the highlight list are both zero afterwards.

### Which object an exercise is about

A check must never look an object up by its position in the project (`refs(c, 'radial')[0]`). The first radial
lines in the project may be an abandoned attempt; judging them instead of the ones the learner has just made was
the cause of the Lesson 8 "Section lines" defect (a correct second attempt was refused for ever). A unit test fails
if that pattern reappears in a lesson file. Use the helpers in `lessons/kit.ts`:

| Helper | Meaning |
| --- | --- |
| `c.isNew(id)` | The object did not exist when this step opened. |
| `accept(c, key, list, ok)` | The object this exercise asked for: one made during this step that passes `ok` (or the one accepted earlier, if it still passes). Its id is remembered in the lesson memo under `key`. Use it in `done`. |
| `held(c, key, list)` | The object accepted under `key`, whatever has happened to it since. Later steps use this to mean "your pool circle", "your section lines". |
| `attempts(c, list)` | Everything of that sort made during this step, oldest first. `wrong` describes the last one. |
| `leftovers(c, key, list)` | Attempts that were not the accepted one — mentioned by `coach` once the step is done. |

So: something that was already in the project cannot satisfy a new exercise; several attempts in any order are
fine; a correct one counts the moment it exists; and every later step refers to the accepted object by id.

`wrong(c)` should name the requirement that failed and the value it should have ("its outer circle is Offset
boundary 2 — it should be Segmented perimeter 3"), not list everything the step wanted. `coach(c)` is for remarks
that are not errors: "Your settings are correct. Click Add to layout…" (form state is not geometry), or an earlier
attempt still lying in the layout. A step that finishes with a `coach` remark waits for Next instead of moving on.

### Checkpoints, Reset Step and Show Me

The moment a step opens, the engine keeps a **checkpoint**: the project, undo history, selection, tool, ribbon,
panels, display settings, lesson memo and (once it has come to rest) the camera. The project and its history are
immutable, so a checkpoint is a dozen references, not a copy; there is at most one per step and all are dropped
when the lesson closes.

- **Reset Step** restores the current step's checkpoint and bumps `formEpoch` in the store, which remounts the open
  tool's form so that its boxes return to their defaults. Later checkpoints are discarded.
- **Try Again** restores only the project, history and selection, leaving the tool and its typed values.
- **Show Me** restores the checkpoint, runs `showMe` on the real controls, and then waits for the step's own `done`
  to pass. If it does not, the card says the demonstration failed and nothing is recorded. It never advances by
  itself: the card offers Try It Myself (reset), Replay Demonstration (reset and run again) and Continue.
- **Skip** restores the checkpoint, runs `showMe` as practice setup, records `skipped` and says so.
- **Back** changes nothing in the project. Repeating an earlier step from there restores its checkpoint, which
  undoes the later steps in the practice project; the learner is asked first, and the recorded results are kept.

A step is recorded as `done` (completed independently), `shown` (completed with demonstration) or `skipped`; no
record means in progress. `done` is never downgraded, and doing a shown or skipped step by hand upgrades it.

## The sandbox

Starting a lesson calls `enterPractice`: the user's project, file name and handle, unsaved-changes flag, undo and
redo history, selection, camera, active tool, ribbon tab, panel layout, section cut, display mode and pinned
measurements are held in memory, and the practice project is loaded in their place. A blue **Tutorial Practice**
label sits in the top bar the whole time. `leavePractice` puts everything back.

While practising:

- autosave is switched off and the recovery copy is not cleared, so the recovery copy on disk is still the user's
  own work;
- closing the window still warns if the *held* project had unsaved changes;
- **Help → Save practice project as…** writes the practice project to its own file without touching the user's
  file name.

## Adding a lesson

1. **Practice project.** Add a builder to `practice.ts` (or reuse one). Build it with commands through `Script`,
   never by writing model objects directly, so everything in it is something the learner could have made.
2. **Lesson file.** Copy the shape of `lessons/l02.ts` (short) or `l06.ts` (practical):

   ```ts
   export const lesson11: Lesson = {
     id: 'stairs',                // stable; progress is stored under this id — never rename
     number: 11, title: 'Laying out a stair', minutes: '6–8 min',
     blurb: 'One sentence for the lesson list.',
     setup: stairPractice,
     limits: ['Anything the software cannot do that the lesson ran into.'],
     steps: [
       info('intro', 'Title', 'Two short sentences.', VIEW, { place: 'center' }),
       { id: 'length', kind: 'entry', title: 'Set the stringer length',
         body: 'Why this matters, in a sentence.',
         action: 'Click the **Stock length** box, type **12\' 6"** and press **Enter**.',
         target: U('prop-length'), place: 'left',
         require: panels,                                   // make sure the panel is open
         done: (c) => near(c.named('Stringer')?.stock.length ?? 0, 150),
         wrong: (c) => (c.typed('prop-length') ? 'That is not 12\' 6" yet.' : null),
         hint: 'Shown with a correction, or after two unsuccessful tries.',
         showMe: async (c) => { selectByName(c, 'Stringer'); await typeIn('prop-length', '12\' 6"'); } },
     ],
   };
   ```
3. **Register it** in `lessons/index.ts`.
4. **Help links.** If a control's help should point at the new lesson, set `lesson` on its entry in `help.ts`.
5. **Tests.** `tests/tutorial.test.ts` checks every lesson automatically (unique ids, text lengths, every
   exercise has a Show Me). The sweep in `e2e/tutorial.spec.ts` walks every lesson at 1366×768 and 1920×1080 —
   add the new id to its list. Write at least one by-hand test for the lesson's main exercise.

### Step fields

| Field | Meaning |
| --- | --- |
| `id` | Stable within the lesson. Results are stored under it. |
| `kind` | `info`, `button`, `tab`, `panel`, `select`, `property`, `entry`, `camera`, `view`, `layer`, `measure`, `build`, `machining`, `pattern`, `undo`, `project`. Descriptive; the check is always `done`. |
| `title`, `body`, `action` | Card text. Keep `body` under about 330 characters and `action` under 240 (a unit test enforces this). `**bold**` is supported. Use the exact wording on the real button. |
| `target` | What to outline: `U('testid')` a real control, `P('Piece name')` pieces in the 3D view, `PM('memoKey')` pieces remembered earlier in the lesson, `PTS(fn)` numbered points in the 3D view, `VIEW` the whole drawing. A list outlines several; the first that is on screen positions the card. |
| `place` | Preferred side for the card. It moves if there is no room; it never covers a target. |
| `require` | Puts the application in the state the step needs (open a tab or panel). Must be safe to run twice. |
| `relies` | Something an **earlier** step made that this one builds on and that may have been changed by hand since: returns what is wrong and how to put it right, or `null`. Lesson 8 uses it for the fitted rim. |
| `needs` | What must **stay** true while the step is open, in the lesson's own words. Usually not needed: see CONTEXTUAL_ASSISTANCE.md, "A lesson step". |
| `done` | True when the exercise has been carried out. Omit for a read-and-continue step. |
| `wrong` | A short correction for a specific mistake, or `null`. Only consulted after the learner has acted. |
| `hint` | Extra help shown alongside a correction, or after two unsuccessful tries. |
| `showMe` | Carries the step out through the real controls. Use the `kit.ts` helpers (`press`, `typeIn`, `choose`, `openTool`, `pickAt`). |
| `camera` | A viewpoint from which the target can be seen. Only used when the target is not already in view. |
| `enter` | Runs once on arrival — remember ids in `c.memo`. |
| `figure` | A small built-in diagram: `miter`, `bevel`, `mouse`, `entry`. |

### Resume and Skip

Both carry exercises out with `showMe` and then require `done` to pass, with one more try from the step's checkpoint.
If it still fails, Resume opens the lesson at that step and Skip says that it could not be set up. Exercises that only
change the view, a tab or the selection are not waited for. The `kit.ts` helpers wait briefly for a control that has not
been drawn yet; read live state with `useApp.getState()` after an `await`, because `c.app` is a snapshot.

### Rules for lesson content

- Point only at controls that exist, by their `data-testid`. These names are the stable identifiers; if a control
  is renamed, the sweep test fails with "target missing".
- Check **state**, not gestures. Never check that a particular button was clicked when the result can be checked.
- Teach only what the application does. If a workflow is not supported, say so in `limits` — do not arrange the
  practice project so that it appears to work.
- Short sentences, trade words, one action per step.

## Labels in the drawing

A step can name geometry in the 3D view:

```ts
labels: (c) => [{ geo: { ref: poolCircle(c).id }, as: 'Inner circle', choose: 'ref-source', note: 'Pool wall — section lines start here' }],
frame: 'keep',
```

- `labels` returns plain data (`StepLabel`, `src/annotate/types.ts`). Look geometry up from the practice project
  by type, name or relationship — never a fixed id or coordinate.
- `choose` + `as` tie a label to a form field (its `data-testid` and its caption): the label asks "Choose as …"
  while that field is the next one to fill and is confirmed with ✓ once filled. Clicking it calls the field's own
  handler; the step still completes only through its ordinary `done` check.
- `pickLabels(points, names)` in `lessons/kit.ts` labels points to click ("Corner 1", "Corner 2").
- `frame: 'keep'` glides the camera, keeping its direction, so that everything labelled is in the part of the view
  the card leaves free. Requires `labels`.
- Steps with labels leave the drawing undimmed.

Full description: [VIEWPORT_LABELS.md](VIEWPORT_LABELS.md).

## Touch points outside `src/tutorial/`

| Where | What |
| --- | --- |
| `src/ui/App.tsx` | Help menu, the Tutorial Practice label, mounts `<TutorialRoot/>`; tool buttons take their tooltip from `help.ts`. |
| `src/main.tsx` | Shows the welcome window on launch unless dismissed, a recovery copy is waiting, or `?fresh` is in the address. |
| `src/state/store.ts`, `src/state/files.ts` | The `practice` flag; autosave and recovery are left alone while it is set. |
| `src/render/viewport.ts` | Read-only helpers: an outline for highlighted pieces (its own line object — no material or visibility on any piece is changed), screen position of a piece or point, a frame callback, smooth camera move. |
| Panels and tool forms | `data-testid` names added where a lesson needed to point at something that had none. |
| `src/styles.css` | The `.tut-*` block. |
| `src/assist/` | The notes, buttons and rules the card's recovery help is made of (`src/tutorial/needs.ts` decides what to say). |

## Progress storage

`localStorage`, key `timberwright.tutorial.v1`: per lesson the step reached, whether it was completed, and a
result per exercise; plus whether the welcome window was dismissed. If storage is unavailable (some browsers
restrict it for files opened from disk) progress is kept for the session only. **Help → Reset tutorial progress**
clears it.

## Limits

- Not yet tried by a first-time user, on Windows, on a real touchpad or at Windows display scaling above 100%.
  Layout is tested at 1366×768 and 1920×1080 in headless Chromium only.
- The welcome window appears at each launch until "Don't show this introduction again" is ticked or a lesson has
  been started (after which it offers Resume).
- Lesson 10's **Save** exercise has no "Show Me": it needs the computer's own file window, which the tutorial
  cannot and should not operate. **Open** is explained but not practised, for the same reason.
- Lesson 7: a single straight line cannot be offset (only closed shapes can); the lesson says so and has the
  learner type the second line's ends.
- Lesson 8: Timberwright does not bend boards or work out kerfed/laminated curves, and a trim is only recorded on
  boards the boundary crosses — after enlarging the pool the lesson has the learner trim again.
- Lesson 4 teaches feet, inches and fractions. Metric entry exists in the application but is not taught.
- Screen readers: the card is a labelled dialog and steps are announced through a live region, but this has not
  been tested with a screen reader.
- The 3D view itself still needs a pointer for picking pieces; lessons offer the Parts list as the keyboard route
  where one exists.
- English only.
