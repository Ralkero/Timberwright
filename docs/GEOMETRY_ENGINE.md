# Geometry engine

Source: `src/core/geometry/`. Tests: `tests/geometry.test.ts` (expected values computed independently by hand formulas).

## Two kinds of geometry

1. **Precise model** — 64-bit: stock dimensions, placement, and a list of machining operations in the piece's own
   frame (X along the length, Y across the width, Z through the thickness). This is what is saved, measured and listed.
2. **Display geometry** — 32-bit triangle meshes derived from the model. Uncut rectangular and round pieces are drawn
   as instances of one shared box or cylinder. Cut pieces get a mesh from the solid kernel, cached by shape so that
   identical pieces (for example 15 copies around the pool) are computed once.

## Solid kernel

Cuts are evaluated with **Manifold** (`manifold-3d` 4.0.0, WebAssembly, Apache-2.0). It was chosen because it
guarantees watertight results, is fast enough to recut hundreds of boards interactively, and ships as a 600 kB file
with no server. Alternatives considered: OpenCascade.js (true curved surfaces, but tens of MB and slow to start on the
target laptop) and hand-written convex clipping (cannot do notches or inside-curve trims).

Each operation removes a solid from the stock:

| Operation | Removed solid |
| --- | --- |
| crosscut / miter / bevel / compound | half-space beyond a plane through the cut point |
| rip | half-space along the length |
| notch | box (open notches are extended past the faces so no skin is left) |
| hole | cylinder |
| cut to reference | half-space of a vertical plane through a layout line, expressed in the piece's frame |
| trim to boundary | extruded circle or polygon (kept inside or outside) |

Volumes after each cut are compared with analytic values in the tests.

## Angle conventions

Angles are **saw settings**: 0° is a square cut, 45° a standard miter. The cut form also shows the *included angle at
the tip* (90° − setting) so the two are never confused. A positive miter leaves the long point on the front edge; a
positive bevel leaves it on the bottom face. Cut distance can be measured to the long point, short point or centre;
the form shows both points.

## Curves

Layout circles and arcs are true curves in the model: a radius and a centre. Distances, offsets and snapping use the
exact circle.

When a board is **cut** against a circle, the kernel uses straight facets with the facet count chosen so the gap to
the true circle is at most **0.005"** (about 290 facets for a 12 ft radius). That is finer than a saw kerf but it is an
approximation, and it is the documented tolerance. A walkway "around a circle" is framed on a **polygon** (straight
chords) — that is how it is built — and the polygon is a separate, explicit layout object with its own side count.

## Invalid operations

- A cut that would remove the whole piece is rejected and reported; the piece is left as it was.
- A cut that removes nothing is reported as having no effect.
- A cut whose reference line was deleted is reported as a lost reference and skipped.
- If a cut leaves two separate pieces, the piece is flagged; *Cut in two* (split) makes two pieces with their own
  identity, each remembering the original (`splitFrom`).

## Not modelled

Saw kerf, blade tilt limits, tear-out, wane, crown, moisture movement, and fasteners. Cuts are ideal planes.
