# Labels in the drawing

Timberwright names things **in the drawing itself** while you work: which circle a box in a form means, which
line is about to be cut, which end of a board lengths are measured from, which side is kept. The labels are
drawn over the 3D view, joined to the geometry by a thin leader line with a marker on the exact spot.

This page describes what is there, how it is built, and how to add to it. For the user-facing description see
section 2a of the [User Guide](USER_GUIDE.md).

## What you see

A label has up to three lines:

| Line | What it is | Example |
|---|---|---|
| small heading | the form field it fills, or what is being asked | `INNER CIRCLE ✓`, `CHOOSE AS BOUNDARY`, `PREVIEW` |
| **name** | exactly the name the form's list, the Layout list or the Parts list shows | **Circle 1** |
| note | what it is for, in trade terms | Pool wall — section lines start here |

Every role differs by **line pattern, marker and icon as well as colour**, so nothing depends on colour alone:

| Role | Colour | Line | Icon | Used for |
|---|---|---|---|---|
| primary | blue | solid, heavy | ● / ✓ | the first reference a tool works from (Inner circle, Boundary, Offset from, Stays put) |
| secondary | orange | long dashes | ◆ / ✓ | the second reference (Outer circle, Second point) |
| guide | purple | dash-dot | ✛ | centres, axes, section lines, start end, alignment face |
| subject | near-black | thin solid | ■ | the piece(s) being worked on |
| preview ("fresh") | amber | evenly dashed | ✦ | what the pending operation will add (New circle, First copy, Destination) |
| candidate | slate | thin solid | ○ | something that can be chosen, but is not the one being asked for |
| requested | amber | very heavy, pulsing* | ➤ | the one to choose now; cut lines |
| keep | green | solid | ✓ | what stays |
| waste | red | dotted | ✕ | what is removed; something that cannot be used |
| measure | magenta | thin solid, arrow where it has a direction | ↔ | a dimension (Diameter, Distance, Span, Spacing) |

\* no pulsing when the system asks for reduced motion.

White casing under every stroke and a solid label background keep them readable over grass-green ground, wood,
shaded, see-through and dark pieces.

## How controls and geometry are linked

- **A field that needs a layout line** (Offset from, Around circle, Inner circle, Outer circle, Cut along,
  Boundary, Around, Count from, Line) is a *slot*. While it is empty every line that may be chosen is labelled in
  the drawing with the same name the field's list shows, and a banner at the bottom of the view says what is being
  asked. Click the **label**, the **line itself**, or use the **list** — all three go through the same code.
- A filled slot keeps its label, headed by the field's name and a ✓.
- **Hovering or focusing a control** (mouse or Tab key) emphasises its geometry and label and fades the rest.
  The field's own caption counts as the field. Native drop-down lists cannot report which option is under the
  pointer, so the candidates are labelled in the drawing instead while the list's field is active.
- **Hovering geometry** that has a label outlines the control it belongs to and its row in the Layout or Parts
  list, and raises its label. Something that cannot be used for the field being filled says so
  ("Cannot be used as Inner circle") and a click on it changes nothing.
- **Points** that a lesson asks you to click (corner 1, corner 2…) carry numbered labels. Clicking the label picks
  the point through the ordinary snapping, exactly as a click on the point does.
- Dimension boxes (Diameter, Radius, Distance, Stock length, Width, Thickness, Start corner…) show the dimension
  they control in the drawing while the box is hovered or focused.

Clicking a label never completes a tutorial step by itself. A step is complete only when the application state
it asks for exists (the offset has really been added, the boards have really been trimmed).

## Which tools label what

| Tool | Labels |
|---|---|
| Layout: circle, arc, line, rectangle, polygon… | preview of the new line, centre, radius / diameter (while that box is active) |
| Layout: offset | Offset from (original), new offset, distance with an arrow outward or inward |
| Layout: regular polygon | Around circle, preview, centre |
| Layout: radial lines | Inner circle, Outer circle, common centre, preview of the lines |
| Move | piece(s) moving, arrow with the distance, destination, start point of a from→to move, line to move along |
| Rotate | piece(s), pivot, turn axis |
| Duplicate | original, offset arrow, where the copy goes |
| Align / space | the piece that stays put, the piece(s) that move, alignment face or centerline |
| Fit between | piece, first point, second point, span |
| Row pattern | original, spacing arrow, first copy, last copy |
| Radial pattern | original, Around, centre of the pattern, first copy, Count from |
| Crosscut / miter / bevel | board, start end, far end, cut line, kept, waste, long point, short point |
| Rip | board, rip line, kept side |
| Notch, Drill | board, start end, notch / hole centre |
| Cut in two | board, start end, cut line, first piece, second piece |
| Cut to line | board(s), Cut along (the one line in use when the layout has several), first / second end of that line while "Keep" is active |
| Trim to boundary | board(s), Boundary, which side is kept and which is removed |
| Measure distance / angle | first and second point; one arm, corner, other arm |
| Details (one piece) | stock length, width, thickness, start corner, start end — while the box is active |
| Details (layout line) | the same labels as its Layout tool, while the box is active |
| Selection | a selected layout line names itself |

Only what the open tool needs is labelled. No tool gained a measuring ability it did not already have.

## Visibility

**Settings → Labels in the drawing**:

- **Automatic** (default) — labels for the open tool, form or lesson, and for a selected layout line.
- **Tutorial only** — the same, but only while a lesson is open.
- **Selected objects** — only what is selected (up to four pieces by name, otherwise one label for the group).
- **Off** — none. Every form still works from its lists.

The **Labels** button at the top left of the drawing (or the **L** key) hides and shows them for the moment
without changing the setting. The setting is remembered on this computer (`localStorage`,
`timberwright.labels.v1`); it is not stored in project files.

## Placement

Labels are placed in screen space every time the view actually redraws (`src/annotate/layout.ts`, pure and
unit-tested):

- a leader may end on up to ten places on its own geometry — spread round a circle, mid-side on a polygon, along
  a line — so concentric circles are labelled at different places round the circumference;
- twelve directions and three distances are tried from each; a label must be wholly inside the view, clear of
  every other label, the tutorial card, the view buttons, the planning banner and the compass;
- a place hidden under the tutorial card is never pointed at;
- crossing another leader, covering other emphasised lines, or covering a point the lesson wants clicked costs;
  staying where it was last frame is favoured, so labels do not jitter while orbiting;
- the label being asked for, then higher priority, are placed first. What cannot be placed cleanly is dropped
  (lowest priority first) rather than drawn overlapping. A point keeps its marker even if its label is dropped.

In a lesson, a step may ask for everything it names to be brought into the part of the view the card does not
cover (`frame`). The camera glides there once when the step opens, and again only if something newly labelled
would otherwise be off-screen or under the card. The learner can move the camera freely afterwards.

## How it is built

```
src/annotate/
  types.ts     Annot (one labelled thing), Slot (a form field that takes a layout line), StepLabel (lessons), roles, modes
  store.ts     registry of sources (plain module state — not React), remembered label mode
  geometry.ts  world-space shape + leader anchors for a ref / ref centre / piece / end of a piece / point / segment / path / preview
  layout.ts    screen-space placement (pure)
  layer.ts     LabelLayer: composes, projects, draws SVG strokes + HTML labels, hover / click / focus linking
  hooks.ts     useAnnots, useSlots — for tool forms
```

- **Screen-space HTML/SVG**, projected from 3D anchors with the viewport's own camera. No text meshes, no extra
  WebGL draw calls, no cloned materials, no post-processing.
- **Not React state.** Forms publish plain lists into the registry; the layer is the only thing that reacts.
  No component re-renders when the camera moves.
- **On demand.** The list is composed only when a source, the selection or the project changes. Projection and
  placement run only in the viewport's frame callback, which fires only when the 3D view has drawn. An idle
  screen does nothing (tested: 0 frames, 0 label redraws in one second).
- **Asleep when not needed.** With no labels and no linked fields the layer holds no page listeners and no frame
  callback.
- **Never touches the project.** Emphasis is drawn on top. The only viewport state it changes is the opacity of
  the ordinary layout lines while a lesson's labels are up (one uniform), restored when they go.
- Geometry is found by **stable ids resolved at draw time**. If a reference or piece is deleted its label simply
  is not produced; after undo, regeneration or a resize the next compose reads the new geometry.
- The Viewport gained five small public hooks: `projectPoint`, `host` / `canvas`, `setRefDim`, `frameInto`,
  `pickAtClient` (the one path every point pick takes) and `labelClick`.

## Adding labels

### To a tool form

```tsx
// a field that takes a layout line
<RefSelect id="bound-ref" value={refId} onChange={setRefId} types={['circle', 'offset']}
  slot={{ label: 'Boundary', role: 'primary', auto: true, note: 'Cutting boundary' }} />

// anything else the form wants to point at
useAnnots(() => [
  { key: 'cut-line', geo: { path: cutPath(c, xs), closed: true }, label: 'Cut line', role: 'requested', field: ['cut-at', 'cut-apply'] },
  { key: 'radius', geo: { segment: [centre, edge] }, label: `Radius ${fmt(r)}`, role: 'measure', when: 'active', field: 'ref-radius' },
], [c, xs]);
```

`field` is the `data-testid` of the control(s) the label belongs to; `when: 'active'` shows it only while one of
them is hovered or focused. The label's text should be the words the form itself uses.

### To a tutorial step

```ts
{ id: 'radial', …,
  labels: (c) => [
    { geo: { ref: circle(c).id }, choose: 'ref-source', note: 'Pool wall — section lines start here' },
    { geo: { ref: ring(c).id },   choose: 'ref-outer',  note: '12-sided ring — section lines end at its corners' },
    { geo: { ref: edge(c).id },   role: 'candidate',    note: 'Round walkway edge — not used in this step' },
  ],
  frame: 'keep' }
```

- `geo` names geometry by id **looked up from the practice project** (by type, name or relationship). The engine
  and the label layer contain no lesson ids, world coordinates or screen positions (a unit test checks this).
- `choose` is the `data-testid` of the field the thing should be chosen for. The label becomes the amber
  "Choose as …" request while that field is the next one to fill, "Then: …" while an earlier one is still open,
  and merges into the tool's own confirmed label once chosen.
- `pick: true` on a point makes its label clickable during a "click a point" request.
- Labels are merged with whatever the open tool already shows for the same geometry: one label, the tool's name,
  the lesson's note.
- The default name is the reference's or piece's own name.

Lessons that carry labels: 4 (the corners to measure between), 7 (the Hub point and the Spoke), 8 (every stage).
Lessons 5, 6, 9 and 10 get their labels from the tools they open (Align, Crosscut, Details…).

## Limits

See "Labels in the drawing" in [Known limitations](KNOWN_LIMITATIONS.md).
