# Usability audit: what stops a person, and does Timberwright say so?

Carried out 2026-12-23. Prompted by a real session: Lesson 8, step 14 ("A row of boards"). The board was deselected
by accident; the row-pattern controls stopped working and nothing said why.

**How it was done.** (1) Every tool form, ribbon button, shortcut and Details field was read in the source and tried
in the running application. (2) A script went through all ten lessons and, in every exercise, made each likely slip:
deselect, wrong piece, extra piece, Details closed, project panel closed, other ribbon tab, Escape, layer hidden,
piece hidden, piece locked, piece deleted, Undo. It recorded whether the card said anything: 1,118 situations.

Severity: **CRITICAL** trapped, work lost, cannot recover · **HIGH** cannot go on, not told enough · **MEDIUM** has to
guess or search · **LOW** a convenience. No CRITICAL problem was found: Reset Step and Undo always gave a way out,
but nothing told the user that this was the moment to use them.

## The reported case

| | |
| --- | --- |
| Severity | HIGH |
| Cause | A step arranged its selection **once**, on opening, and tested only the finished result. Nothing looked at whether the board was still selected in between. The tool panel's only words were the same for every tool: "Select the piece(s) in the view first." The form itself was taken away, with anything typed in it. |
| Extent | The same in every exercise that works on a selected piece. After a slip of any kind the card said something in 173 of 1,111 cases, usually only that a control was "not on screen just now". |
| Now | Each exercise's requirements are watched while it is open. The same script gets an explanation in 440 cases. The rest are exercises that do not depend on what was changed (selecting nothing does not matter to "click Overhead"), or where choosing the piece *is* the exercise and the instruction already says so. |

## Inventory

"Needs" is what must be true before the operation can go ahead. All rows are corrected unless the last column says
otherwise.

### Modify

| Operation | Needs | Before | Severity |
| --- | --- | --- | --- |
| Move | 1+ pieces, none locked; a distance other than zero | generic hint; zero move did nothing | HIGH |
| Move along a line | as Move, and a layout line | button grey, no reason | HIGH |
| Rotate | 1+ pieces, none locked | generic hint | HIGH |
| Duplicate | 1+ pieces | generic hint; Ctrl+D with nothing selected did nothing | MEDIUM |
| Align | 2+ pieces; all but the last unlocked | "select first", not how many, nor that the last stays put until chosen | HIGH |
| Space on centre | 2+ pieces, none locked | grey, no reason | HIGH |
| Spread evenly | 3+ pieces, none locked | grey with two selected, no mention of three | HIGH |
| Fit between | exactly 1 piece, not locked; two picked points | with several selected the form vanished | HIGH |
| Row pattern | 1+ pieces; whole count of 2+; spacing not all zero | the reported case; zero spacing refused only after pressing | HIGH |
| Radial pattern | 1+ pieces; a centre | as above | HIGH |
| Group | 1+ pieces | grey, no reason | MEDIUM |
| Ungroup | a selected piece that is in a group | grey with pieces selected; only the first selected piece was looked at | HIGH |
| Lock, Hide, Isolate | 1+ pieces | grey, no reason; H did nothing | MEDIUM |
| Delete | 1+ pieces, none locked | grey, no reason; a locked piece gave an error after the fact | MEDIUM |

### Cut

| Operation | Needs | Before | Severity |
| --- | --- | --- | --- |
| Crosscut, rip, notch, drill | 1+ boards, none locked | generic hint; a cut that misses the board was added to it all the same and only then remarked on | HIGH |
| Cut in two | exactly 1 board; a place on the board | form vanished with several selected | HIGH |
| Cut to line | 1+ boards; a line, plane, or straight-sided outline | grey, no reason, no way to make a line from here | HIGH |
| Trim to boundary | 1+ boards; a circle or closed outline | as above; locked boards silently passed over; patterns silently taken apart | HIGH |

### Layout and measure

| Operation | Needs | Before | Severity |
| --- | --- | --- | --- |
| Offset | a circle or closed outline | empty list, grey button; lines and arcs were offered though they cannot be offset | HIGH |
| Radial lines | an inner circle | empty list, grey button | HIGH |
| Regular polygon, circle, others | usable sizes | error only after pressing | MEDIUM |
| Pin a measurement | two or three picked points | grey, no reason | MEDIUM |

### Details and finding things

| Situation | Before | Severity |
| --- | --- | --- |
| Locked piece: every box in Details | boxes that did nothing when clicked, most not even looking grey; no explanation possible, because the browser ignores disabled boxes | HIGH |
| Problems with a cut | the text read "[object Object]" | HIGH |
| Piece on a hidden layer, hidden, isolated away, or left out by the Framing view | nothing | HIGH |
| Selected piece outside the view | nothing | MEDIUM |
| Editing a pattern copy | flagged only after the change | MEDIUM |
| Details closed with a tool open | the tool seemed to do nothing | HIGH |
| M, R, T with Details closed | the same | HIGH |
| Undo / Redo with nothing to do | grey, no reason | LOW |
| Lumber size on a round piece; order of cuts; count taken from a layout | grey, no reason | LOW |
| A name label lying over a board | took the click; the board behind could not be selected | MEDIUM |

### Typing sizes

| Situation | Before | Severity |
| --- | --- | --- |
| Not a whole number, zero, negative, out of range, unreadable | a short general message; now names the problem and an entry that works. What was typed stays. | MEDIUM |
| Typed, not yet entered | no sign; now a ↵ mark | MEDIUM |
| Apply pressed while a box holds something unusable | used the last good figure without saying so (2.5 typed: four boards made) | HIGH |

### Lessons

| Situation | Before | Severity |
| --- | --- | --- |
| Needed piece deselected / wrong / one too many / too few | silent | HIGH |
| Needed piece deleted, hidden, or locked | silent | HIGH |
| Undo went back past the start of the exercise | silent; the exercise could no longer be finished | HIGH |
| Details, project panel or tool closed; other ribbon tab | "not on screen just now", or silent | MEDIUM |

## Not resolved

See "Help while you work" in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
