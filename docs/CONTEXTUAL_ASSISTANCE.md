# Contextual assistance

*Whenever Timberwright knows why something cannot go ahead, it says so in ordinary words and offers a way on.*

Everything is local and deterministic: rules over the application's own state. No network, no telemetry, no AI.

## Shape

```
application state ──► rule (pure) ──► Guidance (data) ──► a note, a tooltip, a lesson card
                                          └─ fixes ──► runFix() ──► the ordinary store actions
```

| File (`src/assist/`) | What |
| --- | --- |
| `ops.ts` | `OPS`: one row per operation — how many pieces, whether locked ones are refused, the words. **The only place a requirement is written.** |
| `rules.ts` | Pure functions: `blocker(op, world)`, `cautions(op, world)`, `notDrawn`, `patternCopy`, `refNeeded`, and the checks on figures. No React, no viewport. |
| `types.ts` | `World` (the state a rule may look at), `Guidance` (id, severity, title, text, fixes, pieces), `Fix`. |
| `store.ts` | Preference, the note now on show, repeated tries, `pointOut`, and `watchAssist` (the one subscription). |
| `actions.ts` | `runFix`: what each button does. |
| `places.ts` | Which ribbon tab, tool form or panel a control is in. |
| `ui.tsx` | `Notice`, `Go`, `FormGuide`, `AssistBar`, `WhyTip`, `whyProps`, the hooks. |
| `src/tutorial/needs.ts` | The same thing for lessons. |

`Guidance.severity`: `block` (cannot go ahead), `warn` (it can, but something will happen that should be known first;
shown at every level), `info` (Guided only).

## Adding a tool

1. Add a row to `OPS` and, if it has its own tool, to the tool → operation table below it.
2. In the form, use `useBoard(sel)` so the form stays open, with its values, while nothing is selected.
3. Make the button a `Go`:

   ```tsx
   <Go id="thing-apply" op="thing" primary also={refNeeded(p, refId, NEED_LINE)} onClick={…}>Do it</Go>
   ```

   `op` supplies the selection and lock checks; `also` is any other `Guidance | null`. The button greys itself, keeps
   its focus, gives its reason on hover and focus, and shows a note when pressed.
4. Add the operation to `REAL` in `tests/assist.test.ts`. The test runs the real command and fails if the table
   allows something the command refuses, or the other way round.

`ToolPanel` puts the "what to select" note at the top of the form by itself.

A layout reference: declare a `RefNeed` (which kinds will do, why, what to offer to draw). Leaving for the circle tool
and coming back is handled.

A box that cannot be changed: pass `why="…"` to the input, never `disabled`. Native disabled controls get no pointer or
keyboard events, so nothing can be explained on them.

## A lesson step

Three things are kept apart:

| | When | Purpose |
| --- | --- | --- |
| `require` | once, on opening | arrange the starting state |
| `needs` | on every change while the step is open | is what the exercise relies on still there? |
| `done` | on every change | has it been carried out? |

Most steps need no `needs`. If the step opens with a piece selected and points at a form or property that works on
one, that selection is watched automatically. If choosing the piece is the exercise (`target` has `P(...)`), nothing
is said until the tool is open or a different piece has been chosen.

Write `needs` to say it in the lesson's words:

```ts
needs: {
  pieces: (c) => [board(c).id],
  title: 'Select the decking board first.',
  what: 'the decking board you placed in the previous exercise', // "This step needs …"
  why: 'The row pattern needs a board to copy.',
  then: 'Click the highlighted decking board, then choose Modify and Row pattern.',
  noun: 'Board',            // Highlight Board, Select Board
  extra: 'The row pattern would repeat all of them, not just the deck board.',
}
```

`when: (c) => boolean` holds it back until a certain point; `needs: null` turns the automatic one off.

`recovery()` returns the **first** thing that applies: undone too far → earlier work spoilt (`relies`) → deleted → out of sight → not / wrongly selected
→ locked → panel, tool or tab closed. It never affects `done`, and putting something right completes nothing.

Doing an exercise correctly must never raise a note. `e2e/assist.spec.ts` ("nothing is said while …") goes through every
demonstration with the check running.

## Recovery actions

| Changes only what is on screen | Changes the project (always a deliberate click, never the emphasised button, and undoable) |
| --- | --- |
| select, clear, highlight, open Details / project panel / ribbon tab / tool, focus, fit, show all (isolation), shaded view, go to a box, stop picking | unlock, undo, redo, Reset Step, an ordinary command named on the button (`{ do: 'command', cmd }`, e.g. Fit It Again) |

Showing a hidden layer or piece goes through the ordinary command, so it is in the Undo list too.
Nothing is unlocked, moved, deleted or taken out of a pattern by itself.

## Levels (Settings → Guide → Help)

| | Guided (default) | Standard | Minimal |
| --- | --- | --- | --- |
| Why something cannot go ahead | yes | yes | yes, no buttons |
| What is about to happen (`warn`) | yes | yes | yes |
| Good to know (`info`) | yes | — | — |
| "Need a hand?" after the same failed try | 2nd | 3rd | never |

Lessons explain fully at every level. Key: `timberwright.assist.v1` in `localStorage`; no other setting is touched.

## Not being a nuisance

- Pressing something blocked shows one note. Pressing again only acknowledges it.
- A note goes away by itself as soon as it is no longer true, or the tool changes.
- Only pressing something that is blocked counts as a try. Being idle, or looking around, does not.
- The memory of tries is 12 entries and a minute and a half.
- While a lesson asks for another piece, the open tool's own labels are held back so the drawing does not contradict it.

## Cost

One store subscription that compares a few references per change; rules look only at the selected pieces. No timers at
rest, no geometry, no extra frames (tested). Measured on the 648-piece deck, software-rendered Chromium: selecting a
piece takes 26 ms with or without it (difference within the noise). The script grew by 45 kB (3.6 %).
