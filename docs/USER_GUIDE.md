# Timberwright — user guide

Written for someone who knows building and has not used drawing software.

**What this is:** a place to lay a job out in three dimensions with real lumber sizes, make the cuts on screen, and get
a list of pieces. **What it is not:** an engineer or an inspector. It will let you draw anything, sound or not. Spans,
footings, connections, guards and code are still yours to work out.

## 1. Starting

Double-click the Timberwright file; its name ends in the version number, for example **Timberwright-v0.1.3.html**. It opens in the web browser (Edge or Chrome). Nothing is installed and it does not
use the internet.

To see a finished example first: top bar → **Examples ▾** → *Kristen's Deck*, *Woodworking cuts* or *Circular walkway*.

## 1a. The lessons

The first time you start, a window offers **Start Guided Tutorial**, **Browse Lessons** or **Explore Timberwright**.
None of it is compulsory. Tick **Don't show this introduction again** to stop it appearing.

- Lessons run on the real program. The part to use is outlined, the rest is dimmed, and a card tells you one
  thing to do. Do it, and the lesson moves on by itself.
- Every lesson uses a **practice project**. Your own drawing — saved or not — is set aside and comes back exactly
  as you left it, with its Undo history. The blue **Tutorial Practice** label in the top bar shows when you are
  practising.
- The buttons on every card:
  - **Back** — return to the step before. Nothing in the practice project changes; a finished step shows as
    finished.
  - **Show Me** — the program carries out the step on the real controls while you watch. It always starts from
    how the step began, so anything a failed attempt left behind is cleared first. When it has finished it waits
    for you: **Try It Myself** (puts the exercise back and lets you do it), **Replay Demonstration**, or
    **Continue to Next Step**.
  - **Try Again** (after a mistake) — takes away what the attempt added and keeps what you typed, so you can
    correct the one setting that was wrong.
  - **Reset Step** — puts the practice project back to exactly how it was before this exercise: layout, lumber,
    selection, tool, the boxes in the form, the view and Undo. Earlier steps are kept. On a finished step the same
    button reads **Do It Again**.
  - **Skip Step** — goes on without doing it. The step is set up for you so later steps still work, and it is
    recorded as skipped.
  - **Next** — on a step you have finished, or one that is only to read.
- Each exercise shows where it stands: *In progress*, *Completed independently*, *Completed with demonstration*
  or *Skipped*. Doing a demonstrated step yourself changes it to *Completed independently*.
- You can go Back to an exercise and repeat it. If you had already gone further, the card says that repeating it
  undoes the steps after it (in the practice project only) and asks before doing so.
- If you do something else by mistake the card says which setting was wrong and what it should be. A correct
  second attempt counts at once, even if the first one is still in the drawing. You cannot get stuck: Reset Step,
  Skip and Exit always work.
- In a lesson, a **✓** beside a name in the drawing means "this is what the form holds, and it is the one the step
  asks for". A **✗** means the form holds a different one. Neither means anything has been added yet — the card
  says "Your settings are correct. Click Add to layout…" when only the button is left.
- Under **More**: restart the lesson, open the lesson list, save the practice project.
- **Help** in the top bar: start, resume, replay any lesson, reset progress, and **Save practice project as…** if
  you want to keep what you built in a lesson.
- **Help → What's this?** then click any button or box to read what it does. **Esc** to finish. Holding the mouse
  still over a tool button shows a one-line reminder.

| | Lesson | About |
| --- | --- | --- |
| 1 | Getting to know Timberwright | 3–5 min |
| 2 | Moving around your project | 3–5 min |
| 3 | Inspecting the deck | 4–6 min |
| 4 | Measuring and typing sizes | 5–7 min |
| 5 | Building your first assembly | 6–8 min |
| 6 | Cutting and shaping lumber | 7–9 min |
| 7 | Layout, spacing and patterns | 7–9 min |
| 8 | A walkway around a round pool | 10–12 min |
| 9 | Changing Kristen's Deck | 6–8 min |
| 10 | Saving and managing your work | 4–6 min |

## 2. The screen

```
 New  Open  Save | Undo  Redo | Build  Layout  Modify  Cut  Measure  View  Export  Settings | Examples
 ───────────────────────────── buttons for the chosen tab ──────────────────────────────────────────
 Layers            |                                              | Details
 Parts             |              the drawing                     |  sizes, position, cuts of
 Layout            |                                              |  whatever is selected
 ────────────────────────────────────────────────────────────────────────────────────────────────────
 status line: what is selected · display precision · Snap on/off · Lists · saved or not
```

The **«** and **»** marks fold the side panels away to give the drawing more room. *Settings → Reset workspace* puts
the screen back the way it started.

The round dial at the bottom right of the drawing shows which way is **Up**, **Right** and **Back**.

## 2a. Labels in the drawing

While a tool is open, Timberwright writes names **on the drawing** so you never have to guess which line a box
in a form means.

- When a form asks for a layout line — *Inner circle*, *Offset from*, *Boundary*, *Cut along* — every line you
  may choose is named in the drawing with the same name the form's list shows. A dark strip at the bottom of the
  drawing says what is being asked for. **Click the label, click the line itself, or pick from the list** — they
  all do the same thing.
- Once chosen, the label is headed with the box it filled and a check mark: `INNER CIRCLE ✓  Circle 1`.
- Point at a box in a form (or Tab to it) and the thing it controls stands out in the drawing; the rest fades a
  little. Point at a labelled line and its box in the form, and its row in the Layout list, are outlined.
- Something that cannot be used says so — "Cannot be used as Inner circle" — and clicking it changes nothing.
- Cutting tools mark the **cut line**, the **start end** that distances are measured from, what is **Kept** (green,
  ✓) and what is **Waste** or **Removed** (red, dotted, ✕). An angled cut also marks the long point and short point.
- Each kind of label has its own line style and symbol as well as its own colour:
  solid blue ● first reference · dashed orange ◆ second reference · dash-dot purple ✛ centres, axes, guide lines ·
  heavy amber ➤ the one to choose now, or the cut line · green ✓ kept · dotted red ✕ removed ·
  magenta ↔ a dimension · amber ✦ a preview of what will be added.
- In a lesson, the one thing to choose is amber and says **Choose as …**; anything else on screen says what it is
  and that it is not the one.

**Turning them down or off.** *Settings → Guide → Labels*: **Automatic** (the default), **Tutorial only**,
**Selected objects**, **Off**. The **Labels** button at the top left of the drawing, or the **L** key, hides them
for the moment and brings them back. The choice is remembered on this computer. With labels off every form still
works from its lists.

If there is no room for a label without covering another, the less important one is left out.

## 2b. When something will not work

If a button is grey, it will tell you why. **Point at it, or press it.** A note says what is missing and, where it can,
offers a button that puts it right.

| You see | What to do |
| --- | --- |
| *Select a board to repeat.* | Click the board, or press **Select “…” again** to get back the one you had. What you typed in the form is still there. |
| *“…” is locked.* | **Unlock it**, or **Leave it out** if you had several selected. |
| *“…” is on the hidden Decking layer.* | **Show the Decking layer**. The piece was never gone. |
| *This piece is outside the current view.* | **Zoom to it**. |
| *Create a circle first.* | **Create a circle**, then **Go back to the other tool** to return to the tool you were using. |
| *The Details panel is closed.* | **Open Details**. |
| A red box with a message | The size could not be used. The message shows one that can. What you typed stays until you change it. |
| A small ↵ in a box | Typed but not entered yet. Press **Enter** or click elsewhere. |

A yellow note that begins "This will…" is a warning, not a refusal: for example, cutting a whole pattern where it lies
turns the copies into separate boards.

Nothing is unlocked, moved or deleted unless you press the button for it, and **Undo** takes it back.

In a lesson the card does the same. If the board it needs is no longer selected — or was deleted, hidden, or undone —
it says so and offers **Highlight Board**, **Select Board**, **Show Me** or **Reset Step**.

**Less help.** *Settings → Guide → Help*: **Guided** (the default) explains and offers buttons; **Standard** leaves out
the "good to know" notes; **Minimal** gives a short reason only.

## 3. Looking around

| To | Do this |
| --- | --- |
| Turn the view | hold the left mouse button on empty space and drag |
| Slide the view | hold the right (or middle) button and drag |
| Move in and out | roll the wheel |
| Zoom to one piece | double-click it, or select it and press **F** |
| See everything | **View → Fit all** |

**View** has ready-made directions — Overall, Overhead, Front, Rear, Left, Right, Underneath, Isometric, Framing — and
ways of showing the work: Shaded, Edges, Framing (decking and rails hidden), X-ray, By type, By status.
*Perspective* switches between a natural view and a flat, true-scale one (best with Overhead or Front).

## 4. Typing sizes

Type sizes the way you would say them. All of these work:

`12'` · `12' 6"` · `12' 6-3/8"` · `150 3/8` · `150.375` · `3/16` · `10ft 2in` · `305mm`

A plain number means inches. Press **Enter** to accept. If it cannot be read, the box turns red and nothing changes.

Sizes are shown to the nearest 1/16" unless you change it in **Settings → Show to nearest**. That only changes what is
*shown*; the size itself is kept exactly as typed.

## 5. Adding lumber

**Build** → pick what it is (Post, Beam, Joist, Decking, Footing, Lumber…). In the form on the right:

1. choose the size (2×8, 6×6, 5/4×6…) — the true size is filled in (a 2×8 is 1-1/2" × 7-1/4");
2. type the length;
3. under **Set**, choose how it lies: flat, on edge, or standing; **Turned** is the direction it runs;
4. type the **Start corner** and click **Place …**, or click **Place by clicking…** and click in the drawing
   (keep clicking to place more; Esc to stop).

Select a piece by clicking it. Its sizes, position and cuts appear under **Details**, and can be changed there.
Hold **Shift** and click to select more than one.

## 6. Moving and lining up — the **Modify** tab

| Button | What it does |
| --- | --- |
| **Move** | type a distance Right / Back / Up, or drag the piece (it catches corners, ends and layout lines), or pick two points: *from here → to there* |
| **Rotate** | turn by a typed angle about a chosen direction |
| **Duplicate** | one copy at a typed offset |
| **Align / space** | make faces flush, centre one piece on another, set a gap, space evenly, or set on-centre spacing (16" o.c.) |
| **Fit between** | stretch a piece between two layout points |
| **Row pattern** | copies along a line at a spacing — joists, balusters, deck boards |
| **Radial pattern** | copies around a centre — sections around a pool |
| **Group / Hide / Delete** | as named. A **lock** in Details stops a piece being moved or cut by accident |

A small label by the pointer tells you what it has caught: *corner*, *end*, *midpoint*, *centre*, *layout point*, *grid*.
Hold **Shift** to place freely, or turn **Snap** off in the status line.

Copies made by a pattern follow their original: change the original and they all change. If you alter one copy by hand
it is left alone from then on, and Timberwright tells you when the pattern and your hand-altered piece disagree
instead of overwriting your work.

## 7. Cutting — the **Cut** tab

Select the piece first.

| Button | Use |
| --- | --- |
| **Crosscut / miter / bevel** | cut to length, square or at an angle, or both angles for a compound cut |
| **Rip** | cut along the length to a width |
| **Cut in two** | one board becomes two pieces, both kept |
| **Notch** | a rectangular notch: where along, how long, how deep, from which face |
| **Drill** | a round hole |
| **Cut to line** | cut the end to a layout line — the cut follows if the line moves |
| **Trim to boundary** | cut one or many boards to a circle or outline, keeping the inside or the outside |

While you set a cut up, **the waste shows in red**. Nothing is cut until you press **Make the cut**.

**Angles are saw settings.** 0° is square, 45° is a standard miter. The form also shows the angle left at the tip so
there is no doubt which is meant. It shows where the **long point** and **short point** fall, and you choose which one
your measurement is to.

Every cut is listed under **Details → Cuts**. Any of them can be changed, switched off, or removed later, in any
order — the piece is recut from its original stock each time.

![Cut preview](screenshots/31-cut-preview-waste-in-red.png)

## 8. Layout lines — the **Layout** tab

Chalk lines and string lines for the drawing: Point, Line, Centerline, Rectangle, Circle, Arc, Polygon, Elevation.
Pieces catch on them, can be fitted between them, and can be cut to them.

Three build on others and keep following them:

- **Offset** — a line or circle a set distance from another (the outside edge of a 3 ft walkway is the pool circle
  offset 36");
- **Regular polygon** — straight sides around a circle (a 12-sided perimeter);
- **Radial lines** — section lines from a centre, like spokes.

### Framing around a circle, start to finish

1. *Layout → Circle*: centre and diameter of the pool.
2. *Offset*: 36" outside it.
3. *Regular polygon* on the offset circle: number of sections.
4. *Radial lines*: same number — these are the section joints. (*Inner circle* = the pool circle, *Outer circle* =
   the polygon. Each is named in the drawing; click its label.)
5. *Build → Beam*, then *Modify → Fit between* two neighbouring corners of the polygon.
6. *Cut → Cut to line* at each end against the radial lines — this makes the miters.
7. *Modify → Radial pattern* around the circle's centre.
8. Lay deck boards across, then *Cut → Trim to boundary*: keep **outside** the pool circle, then keep **inside** the
   polygon.

Change the circle's diameter afterwards and the offset, polygon, section lines, beams and miters all follow.
The *Circular walkway* example is exactly these steps.

## 9. Measuring — the **Measure** tab

**Distance**: click two points. You get the straight distance, the level distance and the rise. **Angle**: click
three points; the middle one is the corner. **Pin** keeps a measurement on the drawing.

**Section cut** (under Measure → Look) slices the drawing open so you can see inside.

## 10. Lists — bottom of the screen (**Lists** in the status line)

- **Materials** — every piece: size, finished length, cuts. Click a row to light the piece up, or a piece to find its
  row. *Export → Materials list (CSV)* opens in Excel. It lists what is drawn; it is **not** a shopping list rounded
  to store lengths.
- **Measurements** — the register: each key dimension, where it came from, and how far to trust it
  (*field-verified*, *owner-specified*, *proposed*, *estimated*, *conflicting*, *unknown*). Changing a value here moves
  whatever depends on it. If that would disturb a locked or hand-altered piece, you are shown what would change and
  asked first.
- **Checks** — looks for drawing mistakes: impossible sizes, cuts that do nothing, lost layout lines, pieces running
  through each other. Passing these checks is not an approval of the structure.
- **Performance** — frame rate and such, for troubleshooting on a slow computer.

## 11. Layers

Left panel → **Layers**. Each layer (Posts, Beams, Joists, Decking, Railings…) has a button that steps through
*Shown → See-through → Hidden*. **Only** shows that layer by itself. **Show everything** brings it all back.

## 12. Saving

**Save** writes a `.timberwright` file. **Open** reads one. Timberwright also keeps a safety copy as you work; if the
computer shuts down, it offers the copy back next time. Still — save often, and keep copies of files that matter.

**Undo** (Ctrl+Z) steps back through anything, as far as you like in the current sitting.

## 12a. Updates

When the computer is online, Timberwright asks once whether a newer version has been published. If there is one,
a notice appears under the top bar:

1. Click **Download version …**. The new file goes to your **Downloads** folder.
2. Save your work and close Timberwright.
3. Delete the old Timberwright file and put the new one in its place. Its name has the new version number in it.
4. Open the new one.

**Not now** hides the notice until the next version. *Settings → Updates* has **Check now**, shows which version
you have, and **Tell me about new versions** switches the check off. Timberwright cannot swap the file for you.

Only the question "what is the latest version?" is sent, to GitHub. Nothing about you or your drawings leaves the
computer. Without the internet everything works as before and nothing is shown.

## 13. Keys

| Key | |
| --- | --- |
| Ctrl+S / Ctrl+O | save / open |
| Ctrl+Z / Ctrl+Y | undo / redo |
| Esc | leave the current tool, or clear the selection |
| Delete | delete the selection |
| F | zoom to the selection (or everything) |
| M / R / T | move / rotate / tape measure |
| H | hide the selection |
| L | hide / show the labels in the drawing |
| Ctrl+A / Ctrl+D | select everything / duplicate |

## 14. If it is slow

*Settings → Graphics → Performance*. It changes only how the drawing looks. If the 3D view will not start at all,
Timberwright shows a flat plan view instead so the drawing can still be read.

## 15. About Kristen's Deck

That drawing is a **first sketch for discussion**. The pool size in it is a placeholder, several heights disagree
between the notes, and there is no guard drawn around the pool edge or the outside of the walkway — that question is
open, not decided. Open **Lists → Measurements** to see every figure that still needs a tape put on it.
