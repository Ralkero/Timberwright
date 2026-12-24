# Known limitations

## It is not an engineering tool

No load, span, deflection, footing, connection, fastener, guard, stair-geometry, pool-barrier or code checks. The
"Checks" panel finds drawing problems (bad sizes, cuts that remove nothing or everything, lost layout lines, pieces
running through each other, floating pieces by a simple test). A clean check list says nothing about whether a
structure is sound or legal.

## Not verified on the target machine

- Never run on Windows or on Intel graphics. All frame rates are from software rendering (PERFORMANCE.md).
- The `.cmd` launcher, PowerShell build script, Tauri desktop shell and the Windows build workflow are untested.
- Touchpad gestures, touch screens and Windows display scaling are untested.

## Modelling

- Flat ground only. No terrain, no slope. Post lengths in the deck example assume level grade, which the site is not.
- Cuts are ideal planes: no kerf, no blade limits. Circles are cut with facets within 0.005".
- Stock is rectangular or round. No I-joists, steel shapes, sheet goods with grain rules, or hardware (hangers,
  bolts, screws) — generic objects can stand in visually but nothing is counted or checked.
- No curved or bent members.
- Notches are rectangular and square to the piece. No birdsmouth tool as such (a notch plus a bevel can draw one).
- The "unsupported piece" check is a simple touching test, not a load path.

## Patterns and relationships

- Applying a *fit cut* (cut to line, trim to boundary) to a pattern original together with its copies breaks the
  pattern apart, with a warning: each board is then cut where it lies and no longer follows the original.
- Decking rows do not add or remove boards when the framing grows; counts are edited by hand.
- In the deck example the walkway decking does not re-lay itself when the pool diameter changes (the framing, layout
  lines and trims do follow).
- Relationships are evaluated in a fixed order, not by a general constraint solver. Supported: between two layout
  points, pinned to a point, pattern copy, cut following a line or outline, measurement driving a size or position.
- Groups are one level of named assembly; no nested sub-assemblies in the interface.

## Interface

- No box (drag-rectangle) selection. Click, Shift-click, Ctrl+A, select by layer or from the parts list.
- Dragging works only inside the Move tool (grab a selected piece; it snaps and slides level). There are no
  on-screen handles for stretching or rotating; those are typed.
- Measuring tools: straight / level / rise distance between two snapped points, and angle from three points, with
  pinning. There are no dedicated radius, diameter, centre-to-centre or face-to-face tools — snap to centres and
  corners with the distance tool instead. Length, width and thickness are read in the Details panel.
- Naming a saved view or layer and confirming "discard changes" use the browser's plain prompt boxes.
- The section cut slices the display only; it does not produce a 2D section drawing.
- No printing layout, no dimensioned shop drawings, no PDF. Export is the materials CSV and a PNG of the view.
- The 2D plan fallback (when 3D is unavailable) shows and selects pieces; editing is through the panels, and there
  is no snapping in it.
- English and imperial-first. Millimetre entry and display work; there is no metric lumber table.

## Tutorial

- Tested by automation only. No first-time user, no Windows machine, no real touchpad, no display scaling above
  100% has been tried.
- The welcome window appears at every launch until it is dismissed with the tick box.
- Lesson 10 cannot demonstrate **Save** or practise **Open**: both need the computer's own file window.
- A single straight layout line cannot be offset (closed shapes only). Lesson 7 states this.
- Trim to boundary records a cut only on boards the boundary crosses. If the boundary later grows to reach other
  boards they are not trimmed automatically. Lesson 8 shows this and has the learner trim again.
- No bending, kerfing or laminating of curved members. Lesson 8 states this.
- Repeating an earlier exercise undoes the later steps of that lesson in the practice project (the card asks
  first). There is no way to redo one early step and keep later work built on it.
- An abandoned attempt that the learner leaves in the practice layout stays there until Reset Step, Undo or a
  manual delete. The lesson ignores it and says so; it is not removed automatically.
- Steps that only ask for a selection, a tab or a camera move are judged on the current state, not on what was made
  during the step; only steps that create layout lines or patterns use the stricter "made in this step" rule.
  Lesson 5 (pieces) and the decking board of Lesson 8 accept any piece that matches, wherever it came from.
- Resuming a lesson part-way after closing the program replays the earlier steps' demonstrations to rebuild the
  practice project; work done by hand in the earlier sitting is not kept.
- Metric entry is not taught. Not tested with a screen reader. English only.
- Progress is kept in the browser's storage for the address the program was opened from; the portable file and
  the installed program keep separate progress. If storage is blocked, progress lasts for the session only.

## Help while you work

- Closing a tool forgets what was typed in it. Deselecting, or picking another piece, does not.
- A piece hidden **behind** another piece is not detected; only hidden, isolated, on a hidden layer, left out by the
  Framing view, or outside the view.
- When the *Layout lines* layer is hidden, a form that needs a line offers it in its list but does not say that the
  drawing is not showing it.
- Sizes are checked one box at a time and against the board for crosscut, rip and split. Two boxes that only
  disagree with each other (a notch wider than the board from its offset) are still refused when the button is pressed.
- The boxes for naming a view or a layer, and for discarding changes, are the browser's own and carry no guidance.
- "Need a hand?" counts only blocked buttons pressed again. Someone who is stuck without pressing anything gets the
  ordinary notes, not an offer.
- Written for screen readers (reasons are attached to the controls) but not tried with one, nor on a real touchpad.

## Labels in the drawing

- A native drop-down list cannot tell the application which option the pointer is over, so options are not
  highlighted one by one. Instead every choice is labelled in the drawing while the field is active, and can be
  clicked there.
- Labels that cannot be placed without overlapping another label, the tutorial card or the view's buttons are
  left out, lowest priority first. In a small window with many labelled things some notes will be missing; the
  thing being asked for is always tried first, and falls back to a short form (heading and name, no note).
- At very small sizes (for example 1366×768 at 125% scaling with a lesson card open) the short label may sit
  partly over its own circle.
- Only geometry that can be seen can be pointed at. A label does not appear for something behind the camera,
  outside the view or wholly under the tutorial card; outside a lesson the camera is never moved to find it.
- The offset "Distance" arrow is drawn for offsets of circles and arcs only. "Kept / Removed" marks for Trim to
  boundary are drawn for circular and regular-polygon boundaries only; other outlines show the boundary and the
  boards without the two marks.
- "Add a piece" forms show no placement preview, so they have nothing to label before the piece exists.
- A group of more than 40 pieces is outlined by its 40 pieces nearest the middle, with one label for the group.
  Individual labels are never drawn for hundreds of pieces.
- Notch and Drill label the board and its start end; the notch or hole itself is shown by the existing waste
  preview, not by a separate outline.
- Label positions are recalculated on every redraw and favour staying put, but a label can still jump to another
  side of its geometry when the camera moves a long way.
- The label mode is a per-computer preference; it is not stored in the project file.
- Tested with mouse and keyboard in Chromium only. Touch and screen readers were not tested; labels have button
  roles and text, but no claim is made about screen-reader usability.

## Updates

- Timberwright cannot update itself. It can only tell the user a newer file exists and offer it as a download;
  swapping the file is done by hand.
- The check needs the repository to be public and GitHub to be reachable. Behind a firewall that blocks
  api.github.com it silently finds nothing.
- The 0.1.0 copy has no check. The 0.1.1 and 0.1.2 copies call themselves 0.2.0, so they see no update until a release
  numbered above 0.2.0; replace them by hand once.
- The release workflow that attaches the file has never been run.
- The check was exercised against the live GitHub address once from a headless browser on Linux (file:// page,
  answer "this is the latest"). The "newer version" path is tested only with a supplied answer.

## Files

- Opened as a plain file (portable copy), Save downloads to the Downloads folder each time rather than writing back
  to the same file. Served by `npm start` in Edge or Chrome, Save writes in place.
- Autosave lives in the browser's storage for that address; clearing browser data removes it.
- Undo history is not saved in the file.

## Materials list

It lists modelled pieces: finished length, the stock length entered, and cuts. It rounds nothing up to store lengths,
does not nest offcuts, and does not count fasteners, concrete or hardware. It is not a purchase list.

## Performance

Regeneration runs on the main thread: very large edits freeze the window until done (8 s to build the 5,000-piece
benchmark scene). Culling is per batch, not per piece.

## Kristen's Deck example

See SOURCE_RECONCILIATION.md. In short: the pool diameter is unknown (24 ft is a placeholder), several heights and
widths conflict between sources, the new deck's projection is unresolved, the junction between the ring walkway
framing and the main deck framing is drawn but not designed, and **no guard is shown on the pool edge or the outer
edge of the walkway — recorded as an unresolved safety item, not a decision.**
