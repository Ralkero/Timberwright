# Source reconciliation: Kristen's deck

Status: documentation review only. Nothing in this file is a structural design, a code-compliance check or a certification of adequacy. Every number below is a record of what a source says, not a verified site measurement. The builder has said repeatedly that he will field-measure before drawing for construction.

Scope: the planning archive for the first demo project (a wooden deck extension between an existing elevated deck and an above-ground pool). All 53 files in the archive were read or viewed. The 52 entries in `Manifest.csv` all match their recorded size and SHA-256.

Privacy: no photographs are embedded here. Street addresses, phone numbers, e-mail addresses, chat links and surnames are deliberately left out. "The owner" below means the builder who designed the deck (Kristen's father).

Two points the reader should know before using this file:

1. **The best single layout source is the owner's scaled hand plan, but the archive only holds a partial, angled photograph of it** (`files/01-WIN_20261201_22_05_55_Pro.webp`). The tidy version in `Plans/Hand-Drawn Deck and Pool Plan.png` is an AI redraw that changed several of his numbers (section 3, C-14). Use the photograph, not the redraw.
2. **The archive does not contain a statement by the owner that uses the words "360 degrees" or "complete".** His own words for a full surround are from 22 Nov ("all the way around the pool"). Every later owner drawing shows the deck on the house side of the pool only, with the pool cut off by the edge of the sheet. See section 4, S-1, for the exact quotes and for what is and is not established.

---

## 1. Inventory of sources reviewed

Authority scale used here:

- **A, primary**: owner's own words, owner's own sketches, original site photographs. These take precedence for existing property geometry.
- **B, secondary**: AI-written text that restates or interprets the owner. Useful as an index. Not a measurement source where it adds numbers of its own.
- **C, illustrative only**: AI-generated images and AI-drafted detail sheets. Never an authoritative measurement source. Detail sheets are reliable only for the numbers the owner dictated to them (cross-checked against the transcripts).

### 1.1 Top-level files

| File | What it is | Author | Authority |
|---|---|---|---|
| `START HERE.html` | Review guide: summary, open issues table, materials summary, reading order | AI-compiled summary | B. Good index. Its "20 ft parallel to the house by about 14 ft outward" footprint predates or ignores the scaled hand plan |
| `Build plan.md` | "Deck Layout and Build Plan" page: elevation table, framing notes, TBD materials list, field checklist | AI-generated text (27 Nov) | B. Explicitly says the pool outline is cropped and its perimeter not established |
| `Register.html` | Register of chats, drawings and photos, with thumbnails | AI-compiled index | B. Index only. Its external links were not followed |
| `Manifest.csv` | File list with byte counts and SHA-256 | Tool-generated | Integrity record. Shows files 16 = 22, 19 = 24, and `Plans/Kristens_Pool_Deck_Concept.pdf` = file 23 |
| `Diagram prompt.txt` | Brief for an AI illustration sheet "A-01" | AI-generated text | B/C. Restates latest railing numbers. Says "Use 20 × 14 ft as a provisional concept only" and "Do not invent dimensions" |

### 1.2 History (chat transcripts; images were not included in the transcripts)

In every transcript the **Owner** turns are owner-authored (dictated speech, with transcription errors) and the **Assistant** turns are AI-generated text. Order below is chronological.

| File | Date (UTC) | Content | Notes on authority |
|---|---|---|---|
| `History/Save pool photo.txt` | 21 Nov | Owner files the pool photo | A (owner) |
| `History/Create Pool Deck Drawing.txt` | 22 Nov | First brief: 13 × 20, one step down from the 4 ft deck, 3 ft around the pool, 6×6 posts | A (owner) / B. Early, largely superseded |
| `History/Deck Layout Proposal.txt` | 22 Nov | 8 ft landing, 14 ft to pool, 20 ft wide, 45-degree corners, "all the way around the pool" | A / B. Orientation attempts abandoned by the owner at the end |
| `History/Deck Layout Revision.txt` | 22 Nov | Owner scraps a rendering | A / B. No dimensions kept |
| `History/Align Deck With Pool.txt` | 22 Nov | Datum: first landing = elevation 0, about 4 ft above ground; 20 ft parallel to house, 13 ft to pool | A / B |
| `History/Deck Pool Layout Clarification.txt` | 23 Nov | Owner's first overhead sketch explained: existing deck 12 by 10, 8 ft up; 16 ft + 4 ft stairs; new deck 20 by 14; "three foot down each side"; pool "twelve by twenty", then "let's just do a round pool" | A / B. Key owner statements for existing geometry |
| `History/Match Deck Railings.txt` | 23-24 Nov | Work from "their drawing" (22 ft green-outline sketch); landing moves; "Leave out the rail going around the pool. Just put the two little returns on the ends"; 45-degree decking; upper deck "right at eight foot", lower "just about four foot" | A / B |
| `History/Save Deck Photo.txt` | 24 Nov | Owner files the front photo as main reference | A |
| `History/Correct House Geometry.txt` | 27 Nov | Cantilever 2 ft at 8 ft, window became door, man door, 3 ft extension, garage doors; "can you show me the whole pool?"; "On the backside of the pool it's 30 inches" | A / B |
| `History/Pool Deck Sketch.txt` | 27 Nov | Paint overhead "exactly what's there and exactly what needs to go on"; back rail, two returns with kick block; rounded step; stairs back toward the house/garage; joist proposal; two estimates | A / B. The joist layout is an AI proposal the owner invited in order to correct it |
| `History/Create Pool Deck Plan.txt` | 27 Nov, 2 Dec | Scaled hand plan (3/8 in = 1 ft); existing deck has full-length posts; front beam only, 10 ft 9 from rear support; two 45s around the pool; full posts on the road side only; 3/4 round black balusters mandatory | A / B. Latest owner statements on framing |
| `History/Deck Post Detail Drawing.txt` | 6 Dec | Detail sheets F-01, F-02, G-01 to G-04; return height and length revisions | A (dictated dimensions) / C (drafted sheets) |
| `History/Deck Railing Layout.txt` | 12 Dec | 20 ft rail run; 3 1/4 in spacing; 42 in + 4 in + 10 in posts; returns 1 ft 6 by 2 ft 4 | A / C. Latest owner statements on railing |

### 1.3 Plans

| File | What it is | Author | Authority |
|---|---|---|---|
| `Plans/Hand-Drawn Deck and Pool Plan.png` | Clean inked "hand-drawn" overhead with dimensions. File has a `.png` extension in this archive and is a PNG (1448 × 1086) | **AI-generated image** (redraw of the owner's hand plan) | C. Looks authoritative but is not. Several labels differ from the photographed original: see C-14 |
| `Plans/overhead deck 2.paint` | Paint project file. `file` reports ISO Media/HEIF; it holds three uncompressed, deflate-packed RGBA layers at 1797 × 802. Decoded layer by layer for this review | **Owner's sketch** (Paint), with the owner's own blue annotation layer | A. Same drawing as `files/11-overhead deck.jpg` plus blue notes: "W" and "DR" circled on the house wall, "cantilever" at "OH", and "3 ft exsintion" (extension) pointing at the road-side edge beside the lower stair deck |
| `Plans/Overhead.svg` | "Simplified overhead, schematic", traced from the Paint overhead and rotated 90 degrees clockwise | AI-generated vector | C. Labelled "Not to scale" and "Post symbols are reference only". Labels: "Step down, rise TBD", "Outline continues beyond sketch" |
| `Plans/Pool_Deck_Joist_Layout.png` | "Lower pool deck joist layout, overhead framing concept, not to scale" | AI-generated diagram | C. AI proposal: joists toward pool at 12 in o.c., back beam and pool-side beam, three illustrative posts per beam. The owner later removed the back beam |
| `Plans/Pool_Deck_Materials_Estimate.pdf` | One-page estimate, 27 Nov 2026, $3,210 | AI-generated, at owner's direction | B. Quantities are allowances for "a roughly 20 × 14 ft deck" |
| `Plans/Kristens_Pool_Deck_Concept.pdf` (= `files/23-...`) | Concept 02: plan with octagonal pool, 13 ft × 20 ft sun deck, full 3 ft walk-around, step detail (7 1/4 in drop) | AI-generated drawing, embeds the pool photo | C. Octagon rejected by owner. Pool footprint "Illustrative 21 ft × 15 ft" |
| `Plans/Kristens_Pool_Deck_Concept-1.pdf` | Three pages: revised plan with round pool and full 3 ft walk-around ring; two perspectives | AI-generated drawing | C. Pool "Width to be measured". Shows a perimeter rail around the whole walk-around |
| `Plans/Kristens_Deck_Print_Set.pdf` | Seven pages: F-01, F-02 rev 1, G-01 rev 1, G-02 rev 1, G-03 rev 3, G-04 rev 1 (through-bolted post), and an appearance rendering | AI-drafted detail sheets; page 7 is an **AI-generated image** | C. All sheets marked NTS and "requires design" |
| `Plans/Kristens_Pool_Deck_20ft_Railing_G04.pdf` | "Detail G-04, rev 0", 20 ft guardrail | AI-drafted | C. Superseded by G-05 (renumbered; same numbers) |
| `Plans/Kristens_Deck_G05_20ft_Guard_Railing.pdf` | G-05 rev 1, 20 ft straight guard railing, 11 Dec 2026 | AI-drafted from owner's dictated numbers | C for drafting; the dictated numbers are A |
| `Plans/Kristens_Deck_G06_Poolside_Returns.pdf` | G-06 rev 1, short poolside returns, 11 Dec 2026 | AI-drafted from owner's dictated numbers | Same. Sheet itself says "DECORATIVE RETURN ONLY - NOT A CODE-HEIGHT GUARD OR POOL BARRIER" |

### 1.4 files

| File | What it is | Author | Authority |
|---|---|---|---|
| `files/01-WIN_20261201_22_05_55_Pro.webp` | Webcam photograph of the owner's scaled pencil plan (3/8 in = 1 ft), taken at an angle, cropped on all sides | **Owner's hand sketch** (photographed) | **A. The latest and best layout source.** Read written dimensions only; the photo is skewed |
| `files/10-deck 1.jpg` | Front photo of the existing deck with the owner's Paint markup: "30ft", "12", "8", "4", circled "18\"", "rear deck line", "offset" | Photo + owner markup | A |
| `files/11-overhead deck.jpg` | Owner's Paint overhead (flattened, without the blue annotation layer) | Owner's sketch | A for arrangement. Not to scale, no dimensions |
| `files/12-image-markup-preview-...png` | Construction-stage photo with owner's red markup (window to door, window beside post, man door, lower-landing extension, arrow to garage doors) | Photo + owner markup | A |
| `files/13-IMG_1176.jpeg` | Same construction-stage photo, unmarked | Photo | A |
| `files/14-B20E58B6-...png` | 3D rendering of a 22 ft deck with dimension call-outs, with red and yellow blobs added by the owner | **AI-generated image** + owner markup | C. Its call-outs misread the sketch it was made from (C-13) |
| `files/15-8EFB613F-...jpeg` | Pencil sketch on paper with green highlighter outline: 22 ft, 19 ft, 129 in, 3 ft, 1 ft 6 in, "Deck Height" notes, "Current Deck" | Hand sketch. The owner calls it "their drawing" (the household's own measured sketch), so authorship is the homeowner side, not the builder | A-minus. The only source with ground-to-rim heights. Some figures are hard to read |
| `files/16-IMG_6982(1).jpeg` (= 22) | Front photo of the finished existing deck, landing and stairs. Owner dates it 14 July 2025 | Photo | **A. Main reference for existing structure** |
| `files/17-IMG_D3EAC66D-...jpeg` | Photo of the owner's first pencil overhead (23 Nov), upside down in the file | **Owner's hand sketch** | A for intent on 23 Nov. Partly superseded by the 1 Dec scaled plan |
| `files/18-IMG_1177.jpeg` | View from poolside toward the house during deck framing. Owner: "this is their old pool. But the perspective is in line with what we want" | Photo | A for house and direction. The pool in it is the **old** pool; do not model it |
| `files/19-IMG_0628(1).jpeg` (= 24) | The current pool, covered, photographed from the existing deck at dusk | Photo | **A. Only photo of the current pool** |
| `files/20-IMG_1175.jpeg` | Earlier framing photo from a truck bed, with pink markup of intended direction | Photo + owner markup | A for house appearance. The markup belonged to a rendering the owner scrapped |
| `files/21-file_...png` | Infographic: 3D view, plan, "Key Design Specifications" table, underside view | **AI-generated image** | C. Layout later abandoned. Its spec table is not from the owner |
| `files/02`, `03`, `04-Kristens_Deck_Poolside_Returns.pdf` | G-03 at rev 2 (1 ft 10 in, 36 in), rev 1 (4 ft, 36 in) and rev 0 (4 ft, 42 in) | AI-drafted | C. All superseded by G-06 |
| `files/05`, `06-Kristens_Deck_Guard_Railing.pdf` | G-02 rev 1 and rev 0: eight-foot bay, 20 balusters | AI-drafted | C. Baluster spacing superseded by G-05 |
| `files/07-Kristens_Deck_Built_Up_Beam.pdf` | F-02 rev 1: two 2×10 with 1/2 in plywood spacer on a 6×6 | AI-drafted from owner's description | C |
| `files/08-Kristens_Deck_Post_to_Concrete.pdf` | F-01: full-length 6×6 on a standoff base | AI-drafted | C |
| `files/09-Kristens_Deck_Corner_Post.pdf` | G-01 rev 0: notched outside corner guard post | AI-drafted from owner's description | C |

---

## 2. Measurement table

Classifications: Owner confirmed / Recorded in sketch / Approximate / Proposed / Conflicting / Inferred for visualization / Missing - needs field verification / Superseded.

"Owner confirmed" means the owner stated it. It does not mean it was measured for this project; he said "I can get all the right measurements when I'm on site".

### 2.1 House

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Width of the wall the deck is on (gable end) | "30ft" | `files/10-deck 1.jpg`: black arrow across the gable. `Build plan.md`: "30 ft marked across gable ... Verify endpoints" | Recorded in sketch |
| House cantilever | 2 ft, at about 8 ft above ground | `Correct House Geometry.txt` turn 2: "cantilevers out two foot and then the garage doors are below it". `Pool Deck Sketch.txt` turn 9: "two foot overhang at eight foot, right at the bottom of the framing" | Owner confirmed |
| Garage doors | Two, "eight foot high", on the front of the house, below the cantilever, around the corner from the deck | `Pool Deck Sketch.txt` turns 9-10 | Owner confirmed (count and height); position Approximate |
| Upper door | Single door replacing a former window, "with a light on the left-hand side looking at it" | `Pool Deck Sketch.txt` turn 8; `Correct House Geometry.txt` turns 1, 5; "DR" on the Paint overhead | Owner confirmed |
| Remaining window | "right on the side of the left-hand post against the house", outside the deck | `Pool Deck Sketch.txt` turn 10; "W" on the Paint overhead | Owner confirmed (no dimension) |
| Man door in foundation wall | Exists at ground level behind the stair area | `Correct House Geometry.txt` turn 5: "man door in foundation"; visible in photos 13, 16, 18 | Owner confirmed (no dimension) |
| Door, window and man-door sizes and offsets | Not given | - | Missing - needs field verification |

### 2.2 Existing upper deck

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Width along the house | 12 ft | `Deck Pool Layout Clarification.txt` turn 2: "The existing deck is 12 by 10 out". Hand plan photo (file 01): "12'" three times. Photo markup (file 10): "12" | Owner confirmed |
| Projection from the house | 10 ft | Same turn: "12 by 10 out". Sketch 17: "10" beside the house wall | Owner confirmed, but see next row |
| Projection, as written on the scaled hand plan | "12'" on the outer dimension line, and "12?" above "10'" on the inner one | File 01, left of the upper deck | Conflicting (C-4) |
| Projection, AI's first reading | "Approximately 8 feet deep" | `Deck Pool Layout Clarification.txt` turn 1 (assistant) | Superseded (owner: "Eight is the elevation") |
| Deck surface height above ground | "Eight is the elevation of that top deck off the ground"; "ELV 8' +/-" on sketch 17; "right at eight foot somewhere close" | `Deck Pool Layout Clarification.txt` turn 2; file 17; `Match Deck Railings.txt` turn 22 | Approximate |
| Height, alternative remark | "nine feet in the air" | `Create Pool Deck Plan.txt` turn 15 (owner, describing building it off ladders) | Conflicting (C-5) |
| Overall width, deck plus first stair section | 16 ft | `Deck Pool Layout Clarification.txt` turns 2-3: "It's 12 foot in the front, 16 in the back with the stairs coming down"; "sixteen foot to the end of the first ... stair coming down" | Owner confirmed |
| Overall width including the second stair section | 16 ft + "another four foot for the other, for the turn and going down" = 20 ft | Same file, turn 3; sketch 17 shows "20" across deck and lower stair deck | Owner confirmed |
| Support posts | Full-length (continuous) posts, not post-and-beam | `Create Pool Deck Plan.txt` turns 8-9: "There is no post and beam on the other deck"; "Existing framing continuous uses full length posts" | Owner confirmed |
| Post size | 6×6 | Owner refers to "the existing full-length 6×6 posts" via `Create Pool Deck Plan.txt` turn 11 ("connected to the six by six post") | Owner confirmed |
| Post count | Three along the front edge visible in photo 16; Paint overhead also marks one mid-way along the yard-side edge and one at the house wall | Files 16, 11 | Approximate (photo and sketch count) |
| Diagonal braces | Present (see section 5.4) | Photo 16 | Approximate (photo) |
| Joist size, spacing, beam and ledger details | Not stated | - | Missing - needs field verification |
| Decorative post top | "a 45 in it and then two inches between it and then 45 off at the top" | `Deck Post Detail Drawing.txt` turn 7 | Owner confirmed (cut depths not given) |
| Existing railing | Wood rails with flat cap and black round balusters | Photo 16; owner: "It's gonna look just like the other deck" | Owner confirmed (style); sizes Approximate |
| Upper-level strip at the head of the stairs | "4'" and "4?" beside the house wall; "landing" on the Paint overhead | File 01 (top right), file 11 | Recorded in sketch (uncertain, owner wrote "?") |

### 2.3 Existing lower stair deck (landing) and stairs

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Landing width (parallel to house) | 8 ft | `Deck Layout Proposal.txt` turn 1: "that first landing, that's eight foot wide". File 01: "8'". File 10: "8". Sketch 17: "8" | Owner confirmed |
| Landing height above ground | "four foot"; "just about four foot to the top, top of the deck"; "STAIR ELV 4'" | `Create Pool Deck Drawing.txt` turn 1; `Match Deck Railings.txt` turn 22; sketch 17; file 10 yellow "4" | Approximate |
| Landing depth (perpendicular to house) | Not written. A faint vertical figure on the hand plan beside the landing reads "3'5" or "3'6" | File 01 | Missing - needs field verification |
| Landing front edge beyond the upper deck's front edge | 3 ft 3 in, derived: 10'9" minus 7'6" on the hand plan | File 01, two stacked dimensions left of the new deck | Inferred for visualization |
| Datum | "Elevation zero is the bottom of the first level of stairs. It's actually four foot off the ground" | `Align Deck With Pool.txt` turn 7 | Owner confirmed (working datum) |
| Stair arrangement | Flight 1: upper level down to the landing. Flight 2: from the landing "turns and goes out to the garage"; "Them stairs ... go back into the garage, back towards the house" | `Align Deck With Pool.txt` turn 4; `Pool Deck Sketch.txt` turn 5; arrows on files 01, 11, 17 | Owner confirmed |
| Width of each flight | About 4 ft each (16 ft minus 12 ft; then "another four foot") | `Deck Pool Layout Clarification.txt` turn 3 | Inferred for visualization |
| Tread and riser counts, rise and run | Not stated anywhere | Photos only (section 5.4) | Missing - needs field verification |
| Stair railing | Not dimensioned | Photo 16 | Missing - needs field verification |

### 2.4 Pool

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Shape | Round | Photo 19. `Deck Pool Layout Clarification.txt` turn 8: "It's round ... Let's just do a round pool". `START HERE.html`: "a round above-ground pool" | Owner confirmed |
| Shape, earlier descriptions | "not octagon ... pie shaped all the way around"; "It's not octagon. It ain't round" | `Create Pool Deck Drawing.txt` turn 4; `Deck Pool Layout Clarification.txt` turn 5 | Superseded (C-8) |
| Diameter | Not stated as a number. Owner: "Pool diameter, it's on that print" | `Create Pool Deck Plan.txt` turn 8 | Missing - needs field verification |
| Dimension drawn across the pool on the scaled plan | 24'2" | File 01, long horizontal dimension line through the pool, ending at the two outer deck edges. Note 12' + 8' + 4'2" = 24'2", so this is at least the overall deck width | Recorded in sketch (meaning ambiguous, C-7) |
| Size, owner's guess | "I believe it's twelve by twenty"; "12 x 20" on sketch 17; "I do not know the total width of the pool" | `Deck Pool Layout Clarification.txt` turn 5; file 17; `Create Pool Deck Drawing.txt` turn 4 | Conflicting (C-7) |
| Size, AI placeholder | "Illustrative 21' × 15' footprint"; "Width to be measured" | Concept PDFs | Inferred for visualization (by the AI; do not use) |
| Wall height | Not stated | - | Missing - needs field verification |
| Coping / top-rail width and height | Not stated. `START HERE.html`: "measure coping and grade" | - | Missing - needs field verification |
| Ground to pool rim | "Deck Height 27\" ground to pool rim" at the yard-side end of the deck | File 15, top right | Recorded in sketch |
| "Deck Height" notes around the pool | 30" at the nearest point of the pool; a circled figure that reads 48" (possibly 45") at the road-side end; 34" beside the current deck | File 15 | Recorded in sketch (one figure uncertain) |
| Height on the far side | "On the backside of the pool it's 30 inches" | `Correct House Geometry.txt` turn 2 (owner; unclear whether wall height or grade drop) | Approximate |
| Distance from the existing upper deck's front edge to the nearest point of the pool | 129" (= 10'9") | File 15, vertical dimension from the stepped house-side edge to the pool. File 01 shows 10'9" from the upper deck's front line to the line where the pool arc touches | Recorded in sketch (two sketches agree) |
| Distance from the landing to the pool, earlier statements | "13 foot to the pool"; "it's 13, let's say 14 foot from there to the pool"; "Let's say yes until I get in the field" | `Create Pool Deck Drawing.txt` turn 1; `Deck Layout Proposal.txt` turn 1; `Align Deck With Pool.txt` turn 9 | Superseded as numbers (C-2) |
| Position along the house | Centred on the new deck's width in both the Paint overhead and the hand plan | Files 01, 11 | Inferred for visualization |
| Pump / filter location | "Don't worry about the pump" | `Deck Layout Proposal.txt` turn 8 | Missing - needs field verification |

### 2.5 New main deck

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Length parallel to the house | 20 ft | `Align Deck With Pool.txt` turn 6: "20 foot running parallel with the house". `Deck Pool Layout Clarification.txt` turn 4: "Twenty will encompass the whole deck and the stair deck. That's twenty foot end to end at four foot elevation" | Owner confirmed on 22-23 Nov; Conflicting with later drawings (C-1) |
| Overall width on the scaled plan | 24'2" (12' + 8' + 4'2") | File 01 | Recorded in sketch (latest) |
| Overall width on the homeowner sketch | 22' | File 15 | Recorded in sketch |
| Projection toward the pool | 13 ft, then 14 ft | `Create Pool Deck Drawing.txt` turn 1 ("13 by 20"); `Deck Pool Layout Clarification.txt` turn 4 ("twenty by fourteen") | Conflicting (C-2) |
| Rear support line to the front (pool-side) beam | "The first to the beam will be 10 foot 9"; "10'9\"" on file 01; 129" on file 15 | `Create Pool Deck Plan.txt` turn 11; files 01, 15 | Owner confirmed |
| Landing front edge to the same beam line | 7'6" | File 01 | Recorded in sketch |
| Extension past the lower stair deck on the road side | "two foot past that last post"; then "three-foot extension past the lower stair deck"; "3'" on file 15; "3 ft exsintion" on the Paint layer; "4'2" on the scaled plan | `Pool Deck Sketch.txt` turn 9; `Correct House Geometry.txt` turns 5-6; files 15, 01, `.paint` | Conflicting (C-3) |
| Small dimension at the road-side outer edge | "6\"" | File 01, right edge at the beam line | Recorded in sketch (meaning not stated) |
| Side length, yard side | 19' | File 15 | Recorded in sketch |
| Side length, road side | Reads 17'9" on the sketch; the AI rendering made from it says 18'6", and the owner then referred to "the eighteen six measurement" | Files 15, 14; `Match Deck Railings.txt` turn 5 | Conflicting (C-13) |
| Deck surface relative to the landing | "one step down" | `Create Pool Deck Drawing.txt` turn 1; `Pool Deck Sketch.txt` turn 4; Paint overhead "1 step down"; hand plan step outline | Owner confirmed (count of steps); rise is not |
| Step rise | 7 1/4 in (AI); circled "18\"" (owner markup); "approximately 30 inches below it?" (AI question, never answered); 14 in or 18 in implied by file 15 | See C-6 | Conflicting |
| Deck surface relative to the pool | "level with the top of the pool"; "level with the pool railing on top" | `Deck Layout Proposal.txt` turns 1-2; `Create Pool Deck Drawing.txt` turn 3 | Owner confirmed (intent) |
| Deck surface above ground | "four foot elevation" (23 Nov); 3'-4 3/4" (AI concept); 34", 30", 48", 27" (file 15) | See C-6 | Conflicting |
| Step shape | "make that step rounded on the ends"; "ROUND OR SQ..." on the hand plan | `Pool Deck Sketch.txt` turn 6; file 01 | Owner confirmed (rounded); final choice open on the plan |
| Kick-out at 45 degrees | "45 degree corners going off the stairs"; "we'll kick out there on whatever the degree will be to get to the pool" | `Deck Layout Proposal.txt` turn 1; `Deck Pool Layout Clarification.txt` turn 6; diagonal line on sketch 17 | Superseded as plan outline (not on the 1 Dec plan; 45 degrees survives as beam and decking angle) |
| Add-on stairs to the yard | "that other set of stairs will be off the new deck going down to the yard ... that'll be an add-on" | `Deck Pool Layout Clarification.txt` turn 6; "STAIRS / Down" on sketch 17 | Proposed (not on the 1 Dec plan; `Diagram prompt.txt` says omit "extra stairs") |

### 2.6 Pool walkway

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Width | 3 ft | `Create Pool Deck Drawing.txt` turn 3: "And then three foot around from there". Sketch 17: "3'" on both sides of the pool | Owner confirmed |
| Extent: full surround | "And then around the pool"; "And then all the way around the pool" | `Create Pool Deck Drawing.txt` turn 1; `Deck Layout Proposal.txt` turn 6 (22 Nov) | Owner confirmed on 22 Nov |
| Extent: sides | "And then three foot down each side" | `Deck Pool Layout Clarification.txt` turn 5 (23 Nov) | Conflicting (C-9) |
| Extent as drawn later | Deck on the house side only, side edges ending at short returns against the pool; pool cut off by the sheet edge | Files 15, 11/`.paint`, 01 | Conflicting (C-9) |
| Height | Same as the main deck ("The sun deck and walk-around share the pool rail elevation") | `Kristens_Pool_Deck_Concept-1.pdf` p. 3 (AI) | Proposed |

### 2.7 Framing, posts and footings (new deck)

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Joist size | 2×10 pressure-treated | `Pool Deck Sketch.txt` turn 18: "make it two by tens, definitely want two by tens" | Owner confirmed |
| Joist size in the first quick quote | 2×8×14 ft | `Pool Deck Sketch.txt` turn 15 (assistant) | Superseded |
| Joist direction | Perpendicular to the house, running toward the pool | Lines on file 01. `Create Pool Deck Plan.txt` turn 11 reply: "2×10 joists: running in the direction shown on your drawing". `START HERE.html`: "The sketch shows joists toward the pool" | Recorded in sketch |
| Joist spacing | "12-inch-on-center" as a starting layout for diagonal decking | `Pool Deck Sketch.txt` turn 13 and `Create Pool Deck Plan.txt` turn 10 (assistant); `Pool_Deck_Joist_Layout.png` | Proposed (AI) |
| Joist spacing on the AI infographic | "2 × 10 joists @ 16\" O.C." | File 21 | Proposed (AI image; not authoritative) |
| Joist spacing drawn on the scaled plan | Not labelled. Lines scale to roughly 16-18 in apart on the skewed photo | File 01 | Missing - needs field verification |
| Short "filler" joists at the pool curve | Lengths pencilled near the yard-side curve read about 2'6", 3'1", 3'4" (faint) | File 01; owner: "And then the fillers into the pool. We'll go over that later" | Recorded in sketch (faint; do not rely on) |
| Beam makeup, first | Built-up 2×8: "two by eights for the, for the post and beam" | `Pool Deck Sketch.txt` turn 16; estimate "Treated 2×8×12 ft beam stock" | Superseded by the next row (C-10) |
| Beam makeup, latest | "Two 2x10s with a half inch [plywood] in"; "like a header ... nail it every 16 inches and then you would diagonally put nails in between" | `Deck Post Detail Drawing.txt` turns 4-5; F-02 rev 1: 3 1/2" wide × 9 1/4" deep | Owner confirmed (latest); structurally unverified |
| Beam count and position | One main beam toward the pool, 10'9" from the rear support | `Create Pool Deck Plan.txt` turn 11: "I think I've only got to need the front one" | Owner confirmed |
| Rear support | "The back one's going to be connected to the, to the six by six post" (the existing posts) | Same turn | Owner confirmed; structurally unverified (U-4) |
| Rear beam on its own posts | "Back beam ... on its own posts and footings ... freestanding" | `Pool Deck Sketch.txt` turn 13 (assistant); `Pool_Deck_Joist_Layout.png` | Superseded by the owner (S-6) |
| Angled beams at the pool | "a couple 45s coming around the pool to catch the ends"; "10'4\"" written along both diagonals | `Create Pool Deck Plan.txt` turn 11; file 01 | Owner confirmed (arrangement); Recorded in sketch (10'4") |
| Beam-to-post connection | Beam centred on a square-cut 6×6 with a steel column cap; Simpson CC46 named as a candidate; 1" shoulder each side | F-02 rev 1 | Proposed (AI) |
| "On a rake" braces | Diagonal braces from post to beam | `Deck Post Detail Drawing.txt` turn 4 (assistant reading), corrected in turn 5 to mean the nail pattern | Superseded |
| Support post size | 6×6 | `Create Pool Deck Drawing.txt` turn 2: "use the same six by six on all the posts" | Owner confirmed |
| Continuous posts | Only "in the front, in the long side, closest to the stairs and the road, where the 45 degree boards are drawn"; "full length six by six is just on the front" | `Create Pool Deck Plan.txt` turns 12, 20 | Owner confirmed |
| Other posts | "cut through and I'll block them really good"; post notched 1 1/2" over the rim, stopping at the bottom of the 2×10, with a second 2×10 block and "lags or through bolts all the way through it" | `Create Pool Deck Plan.txt` turn 20; `Deck Post Detail Drawing.txt` turns 12, 14; G-04 rev 1 (bolt path 1 1/2" + 4" + 1 1/2" = 7") | Owner confirmed (intent); structurally unverified (U-5) |
| Corner post | "cutout inch and a half each way", leaving a 4" × 4" leg | `Deck Post Detail Drawing.txt` turn 1; G-01 | Owner confirmed (intent); structurally unverified |
| Support post count | 6 | `Pool Deck Sketch.txt` turn 15 ("the six support posts shown in our sketch"); estimate | Proposed (AI allowance) |
| Post symbols on the Paint overhead | About 11 or 12 around the new deck: three along the back line beside the existing front posts, one at each landing step corner, one mid-way down each side, and a corner post plus a return post at each pool end | File 11 | Recorded in sketch (not to scale; count approximate) |
| Post spacing | Not stated for supports | - | Missing - needs field verification |
| Post base | Simpson ABA66Z "or a specified equivalent", 5/8" anchor, wood 1" above concrete | F-01 | Proposed (AI) |
| Footing size and depth | "Footing size and depth by site design" | F-01 | Missing - needs field verification |
| Extra supports | "I could put extra four footers underneath" | `Create Pool Deck Drawing.txt` turn 2 (owner; meaning unclear) | Proposed |
| Decking | 5/4 pressure-treated ("five quarter deck board"); estimate uses 5/4×6×14 ft | `Deck Layout Proposal.txt` turn 1; estimate PDF | Owner confirmed (5/4); board width Approximate |
| Decking direction | Undecided: "this one here is for them to decide ... if they want 45 boards, straight boards". Hand plan labels a "0° Deck Boards" zone (yard side) and a "45° DECK" zone (road side) | `Create Pool Deck Plan.txt` turn 7; file 01 | Conflicting (C-11) |
| Fascia | "I'll do something around the beam coming across to cover it" | `Create Pool Deck Plan.txt` turn 12 | Owner confirmed (intent) |

### 2.8 Railing

| Item | Value | Source and where it appears | Class |
|---|---|---|---|
| Main rail height | 42" from finished deck to top of the 5/4 cap | `Deck Post Detail Drawing.txt` turns 1, 6; `Deck Railing Layout.txt` turn 4; G-05 | Owner confirmed |
| Rail makeup | 5/4 cap ("5/4 × 6 cap" on G-02), 2×4 on edge under it, 2×4 bottom rail | `Deck Post Detail Drawing.txt` turn 6; G-02 | Owner confirmed (members); cap width "match existing" |
| Bottom rail gap above decking | 3" | G-02, G-05 ("shown as 3\" for layout only") | Inferred for visualization |
| Baluster type | 3/4" round black aluminum: "the round the three-quarter round black balusters are a go. That's the only way it's gonna happen" | `Create Pool Deck Plan.txt` turn 19 | Owner confirmed |
| Baluster type, earlier | "Balusters two by fours" | `Create Pool Deck Drawing.txt` turn 2; concept PDFs; `Build plan.md` | Superseded (S-3) |
| Baluster spacing | 3 1/4" centre to centre, equal end drops: "three and a quarter is the spindle center to center" | `Deck Railing Layout.txt` turn 3; G-05: clear between balusters 2 1/2" | Owner confirmed |
| Baluster spacing limit | "can only be no more than four inches center to center" | `Deck Railing Layout.txt` turn 2 | Owner confirmed |
| Baluster spacing, earlier | 4 5/8" o.c. (15 per bay); 3 7/8" o.c. (18 per bay); about 3.60" gaps (20 in an 8 ft bay) | `Deck Railing Layout.txt` turns 1-2; G-02 | Superseded |
| 20 ft run | 20'-0" outside to outside, four 6×6 posts, three bays | `Deck Railing Layout.txt` turn 1: "I got the one span is 20 feet ... 20 foot out to out"; G-05 | Owner confirmed |
| Which edge the 20 ft run is on | Not stated | - | Missing - needs field verification (C-12) |
| Bay clear lengths | 72 5/8", 72 3/4", 72 5/8" | G-05 | Proposed (computed by AI from the 20 ft figure) |
| Post leading edges from outside of post 1 | 0", 6'-6 1/8", 13'-0 3/8", 19'-6 1/2" | G-05 | Proposed (computed) |
| Post spacing on centre | 78 1/8" to 78 1/4" | G-05 note; flagged against a 72" prescriptive maximum | Proposed; structurally unverified (U-6) |
| First / last baluster centre from post face | 2 3/16" (outer bays), 2 1/4" (middle) | G-05 | Proposed (computed) |
| Balusters per bay / run | 22 / 66 | G-05 | Proposed (computed) |
| Post top above cap | 4" decorative top | `Deck Railing Layout.txt` turn 4: "then four inches for the cutout for the decorative top cap" | Owner confirmed |
| Post below decking | 10" ("And then 10 inches down") | Same turn; G-05 note "10\" below finished decking assumed; confirm before cutting" | Approximate |
| Guard post stock | "we'll just make them all eight foot. And then when I get to the other side, we might have to add a couple longer ones" | Same turn | Owner confirmed |
| Eight-foot sample bay | 8'-0" post centre to centre, 7'-6 1/2" clear, 20 balusters | G-02 | Superseded for spacing; kept as appearance sample |
| Pool returns, latest | 1'-6" outside to outside, 2'-4" to top of cap, 4" post top (2'-8" overall), 7" clear, 12 1/2" post centres, 2 balusters at 3 1/4" o.c., 1 7/8" end drops | `Deck Railing Layout.txt` turn 6: "the returns one put six out to out. So let's make them two foot four high off the deck"; G-06 | Owner confirmed (1'-6" is the AI's reading of garbled speech; file 15 also shows a 1'6" return) |
| Pool returns on the homeowner sketch | 1'6" at the yard-side end, 1' at the road-side end | File 15 (circled) | Recorded in sketch |
| Pool returns, earlier | 4'-0" at 42"; 4'-0" at 36"; 1'-10" at 36"; 1'-10" at 24"; 22" in a rendering; 12" on the AI rendering | Files 04, 03, 02; print set G-03 rev 3; `Deck Post Detail Drawing.txt` turns 9-19; file 14 | Superseded (S-4) |
| Kick block | "two on these two ends coming back into the pool to have a kit block" | `Pool Deck Sketch.txt` turn 3 | Owner confirmed (no size) |
| Rail locations | Back rail under the existing deck "but down lower"; both sides; two short returns; none around the pool | `Pool Deck Sketch.txt` turn 3; `Match Deck Railings.txt` turn 14; estimate line "Back, both sides, and two short pool returns" | Owner confirmed |

### 2.9 Budget figures

| Item | Value | Source | Class |
|---|---|---|---|
| Materials target | "we can keep it three thousand, thirty-five hundred budget" | `Create Pool Deck Plan.txt` turn 18 | Owner confirmed |
| Lower aspiration | "2000 for material" | Same file, turn 17 | Superseded by turn 18 as the working budget |

---

## 3. Conflicts and discrepancies

Nothing here is resolved. "Provisional" means a placeholder for visualization until the field measurements arrive.

**C-1. New deck width along the house: 20 ft, 22 ft or 24 ft 2 in.**
- 20 ft: owner, 22 and 23 Nov ("Twenty will encompass the whole deck and the stair deck. That's twenty foot end to end"). Repeated in `START HERE.html`, the estimate and `Diagram prompt.txt`.
- 22 ft: homeowner sketch (file 15) and the AI rendering made from it (file 14).
- 24'2": owner's scaled hand plan of 1 Dec (file 01), where 12' + 8' + 4'2" are written and add up exactly.
- Later owner source: the 1 Dec scaled plan. The owner called it "to scale" and "the master".
- **Provisional: 24 ft 2 in**, made of 12 ft (in front of the upper deck) + 8 ft (in front of the landing) + 4 ft 2 in (road-side extension).

**C-2. New deck projection toward the pool: 13 ft, 14 ft, 17 ft, 10 ft 9 in, 12 ft 9 in.**
- 13 ft: owner, 22 Nov ("13 by 20"), agreed "until I get in the field".
- 14 ft: owner, 22 and 23 Nov ("twenty by fourteen"); the estimate.
- 17 ft: AI reading of sketch 17, never confirmed.
- 10'9": owner, 2 Dec, as the distance from the rear support to the front beam; also on files 01 and 15 (129") as the distance from the upper deck's front edge to the pool.
- 12'9": AI rendering (file 14), a misreading of 129".
- `START HERE.html` and `Build plan.md` both list "13 ft and 14 ft both discussed; resolve".
- These may not all measure the same thing. 13 or 14 ft was "from the landing to the pool" before any sketch; 10'9" is from the upper deck's front edge.
- Later owner source: 10'9" (2 Dec and the scaled plan).
- **Provisional: pool nearest point 10 ft 9 in from the upper deck's front edge; main beam on that line; 7 ft 6 in from the landing's front edge.**

**C-3. Road-side extension past the lower stair deck: 2 ft, 3 ft or 4 ft 2 in.**
- 2 ft: owner, 27 Nov ("two foot past that last post on the left-hand side of the lower deck").
- 3 ft: owner, later on 27 Nov ("three-foot extension past the lower stair deck"), the Paint annotation, and file 15.
- 4'2": scaled hand plan, 1 Dec.
- **Provisional: 4 ft 2 in** (latest owner drawing).

**C-4. Existing upper deck projection: 10 ft or 12 ft.**
- 10 ft: owner, 23 Nov ("12 by 10 out"); "10" on sketch 17; `START HERE.html`.
- On the scaled plan he wrote "12'" on the outer line and "12?" over "10'" on the inner line. His own question mark.
- The AI redraw turned "12?" into "6'?".
- **Provisional: 10 ft.** Needs one tape measurement.

**C-5. Existing upper deck height: 8 ft or 9 ft.**
- "Eight is the elevation" (23 Nov), "ELV 8' +/-", "right at eight foot somewhere close" (24 Nov).
- "nine feet in the air" (2 Dec, in passing, possibly to the rail or to working height).
- **Provisional: 8 ft to the deck surface.**

**C-6. Level of the new deck and the size of the step down.**
- Owner: "one step down" from the landing (22 Nov, 27 Nov, Paint overhead, hand plan).
- Owner, same period: deck "level with the top of the pool"; working datum "first level ... zero and ... pool zero".
- Owner, 23 Nov: new deck "at four foot elevation" (same as the landing, so no step).
- AI concept: one 7 1/4" step, new deck at 3'-4 3/4".
- Owner's photo markup (file 10): a red circled "18\"" beside the landing. `Build plan.md`: "do not assume one 18 in riser".
- AI question, never answered: "new pool deck approximately 30 inches below it?"
- Homeowner sketch (file 15): deck height 34" beside the current deck, 30" at the pool, 27" "ground to pool rim", and a figure that reads 48" at the far road-side end. If the landing is 48" above grade and the new deck is 30 to 34" above grade at the same place, the drop is 14 to 18", which is two risers, not one. That is arithmetic on two unverified numbers.
- On file 10 the red "rear deck line" is drawn roughly one rim-board depth below the landing surface, which looks like a single step. That is a scaled reading of a marked-up photo.
- **Provisional: one step down, rise 7 1/4 in, new deck surface level with the pool top rail.** Make the rise a parameter. If the measured drop is 14 to 18 in, a single riser is not acceptable and the transition must be redesigned.

**C-7. Pool size.**
- "I believe it's twelve by twenty" and "12 x 20" on sketch 17 (owner's guess, 23 Nov, for a round pool, so the two numbers cannot both be a diameter).
- "I do not know the total width of the pool" (22 Nov).
- "Pool diameter, it's on that print" (2 Dec). The visible part of the print shows one dimension across the pool: 24'2". That number also equals the deck's overall width, and the line ends at the deck edges, so it cannot be taken as the pool diameter without asking.
- AI placeholder 21 ft × 15 ft.
- Scaling the pool arc on the skewed photograph gives a diameter of very roughly 24 to 25 ft. A 12 ft diameter does not fit the arc, the photo or a 22 to 24 ft wide deck wrapping it.
- **Provisional: round, 24 ft diameter, for visualization only.** This is the weakest number in the model.

**C-8. Pool shape.** Octagon (AI, rejected), "pie shaped all the way around" (owner describing wall panels), elongated oval (AI, rejected), "It's round ... Let's just do a round pool" (owner, 23 Nov). Photo 19 shows a round pool with flat wall panels between uprights. **Provisional: round**, optionally faceted for appearance.

**C-9. Extent of the pool walkway.** See S-1 for quotes.
- Full surround: owner, 22 Nov (twice). Both AI concept PDFs draw a complete 3 ft ring.
- "three foot down each side": owner, 23 Nov.
- House-side deck only, ending in two short returns, pool cropped: files 15, 11, 01 (23 Nov to 1 Dec). Owner, 24 Nov: "Leave out the rail going around the pool. Just put the two little returns on the ends."
- `Build plan.md`: "3 ft walk-around was discussed but verify extent and width."
- No later owner statement in the archive withdraws the full surround, and none restates it.
- **Provisional: model a complete 3 ft walkway around the pool as a separate, switchable component**, on the basis of the 22 Nov statements and the project brief, and label it "extent not drawn in any owner sketch; confirm with owner". It has no drawn structure, posts or rail in any owner source.

**C-10. Beam stock: 2×8 or 2×10.** 2×8 on 27 Nov and in the estimate; two 2×10 with 1/2 in plywood on 6 Dec. `START HERE.html` notes both. Later owner statement: 2×10. **Provisional: two 2×10 with a 1/2 in spacer (3 1/2 in × 9 1/4 in).** The estimate has not been repriced.

**C-11. Decking direction.** 45 degrees (owner, 24 Nov rendering request; estimate allows for it); "for them to decide" (owner, 2 Dec); the hand plan shows straight boards on the yard side and 45-degree boards on the road side. **Provisional: follow the hand plan (two zones).** Joist spacing depends on this choice.

**C-12. The 20 ft railing run.** `START HERE.html` and `Diagram prompt.txt` treat it as the main run of a 20 ft wide deck. The owner said only "I got the one span is 20 feet". On the scaled plan the deck is 24'2" wide, and the two side edges are about 19 to 20 ft long (file 15: 19 ft and about 17'9"). The run may therefore be a side, not the back. **Provisional: none.** Ask which edge.

**C-13. The AI rendering (file 14) against the sketch it was made from (file 15).**

| Quantity | Sketch (file 15) | AI rendering (file 14) |
|---|---|---|
| Deck edge to pool | 129" | 12'9" |
| Road-side length | reads 17'9" | 18'6" |
| Returns | 1'6" and 1' | 12" and 12" |
| End heights | 27" and a figure reading 48" | 31" and 31" |
| Rail at the pool edge | none drawn | continuous curved rail |

The owner later used "the eighteen six measurement" as a reference point in conversation, so 18'6" may be what he read on the rendering, or the correct reading of the sketch. **Provisional: 17 ft 9 in, low confidence.**

**C-14. The AI redraw of the hand plan (`Plans/Hand-Drawn Deck and Pool Plan.png`) against the photograph of the real one (file 01).**

| On the owner's plan (photo) | On the AI redraw |
|---|---|
| "0° Deck Boards" | "0\" DECK BEAMS" |
| "45° DECK ..." (leader, right) | "NEW DECK" |
| "4'2" beside the 8' | "1 1/2\"" |
| "6\"" at the right edge | "4'" |
| "12?" over "10'" | "6'?" over "10'" |
| "4" and "4?" at the stair head | "4'" and "1 1/2\"" |
| "ROUND OR SQ..." | "ROUND CORNER" |
| Faint filler-joist lengths | "12\"", "2'", "12'", "10'" |

Agreeing on both: 12' (×3), outer 12', 10'9", 7'6", 8', 10'4", 24'2". **Use the photograph.** A straight-on, complete photo of the real plan is the most valuable missing item.

**C-15. Sheet numbering.** "G-04" is both the early 20 ft railing sheet (rev 0) and the through-bolted post (rev 1 in the print set). The railing sheet was renumbered G-05. `START HERE.html` records this.

**C-16. Support post count.** Six in the estimate; about 11 or 12 symbols on the Paint overhead; 14 "reference only" symbols on the SVG; three per beam on the AI joist layout. **Provisional: none for structure.** For visualization, place posts where the Paint overhead shows them and mark them illustrative.

**C-17. Existing deck balusters.** Early text says "match existing railing with 2×4 balusters". Photo 16 shows the existing deck already has black round metal balusters. The "2×4" most likely described the rails. Treat every "2×4 balusters" in the AI documents as wrong.

**C-18. Which wall is "front" or "back".** The owner uses "back of the house", "front of the house" ("the front of the house is where the stairs are ... the driveway on that corner"), "south", "east and west" and "north" loosely and inconsistently. `START HERE.html`: "This orientation describes the drawing, not compass directions." Use the neutral axes in section 5.

---

## 4. Superseded instructions

**S-1. Pool walkway extent (the requested check).**

What the owner said, in order:
- 22 Nov, `Create Pool Deck Drawing.txt` turn 1: "Give me a 13 by 20 deck to there. And then around the pool."
- 22 Nov, same file, turn 3: "And then three foot around from there."
- 22 Nov, `Deck Layout Proposal.txt` turn 6: "Just put the pool at the end of your deck looking at us. That's exactly what we're looking for right there. And then all the way around the pool."
- 23 Nov, `Deck Pool Layout Clarification.txt` turn 5: "twenty by fourteen to the front of the deck. And then three foot down each side."
- 24 Nov, `Match Deck Railings.txt` turn 14: "Leave out the rail going around the pool. Just put the two little returns on the ends."
- 27 Nov, `Correct House Geometry.txt` turn 2: "And can you show me the whole pool? The whole pool, because the ground, it's a farm land so it sweeps away there."

What the documents say about cropping:
- `Create Pool Deck Plan.txt` turn 1 (assistant): "The pool's full outline is cropped in the original, so I left that unresolved."
- `Build plan.md`: "The original pool outline is cropped in the source; its full perimeter is not established."
- `Plans/Overhead.svg`: "Outline continues beyond sketch."

What is established: the owner asked for a 3 ft walkway all the way around on 22 Nov; the partial surround in the overhead and its derivatives coincides with the pool being cut off by the edge of the drawing; the AI documents themselves say the perimeter was left unresolved because of that crop.

What is not established by the archive: an owner sentence after 22 Nov that says the walkway is a complete circuit. There is none. The owner's own later sketches (files 15, 11, 01) draw the deck meeting the pool on the house side with short returns, and none draws decking on the far side. If the complete 360-degree walkway has been confirmed by the owner outside this archive, that confirmation is the later statement and governs; this file cannot cite it.

**S-2. Rail around the pool edge.** Early renderings put a guard around the perimeter including the pool side. Later: "Leave out the rail going around the pool. Just put the two little returns on the ends" (24 Nov) and "two on these two ends coming back into the pool" (27 Nov). See U-1.

**S-3. Baluster material.** "Balusters two by fours" (22 Nov) and "Metal balusters: optional upgrade" (assistant, 2 Dec) were replaced by: "No, the round the three-quarter round black balusters are a go. That's the only way it's gonna happen. It's gonna look just like the other deck" (2 Dec).

**S-4. Pool return size.** 4 ft at 42 in, then "cut those down to ... three foot to the top of the 5/4 board", then "one foot ten ... post to post", then "take them down to two foot", then on 12 Dec: "the returns one put six out to out. So let's make them two foot four high off the deck". Current: 1'-6" by 2'-4" (G-06 rev 1).

**S-5. Baluster spacing.** 4 5/8" o.c., then "the spindles cannot be over four inches ... no more than four inches center to center", then: "So, three and a quarter is the spindle center to center, even at the last one on the other side. If not, we need to make them off each post exactly the same" (12 Dec).

**S-6. Rear beam.** The AI proposed a freestanding deck with a back beam on its own posts. Owner, 2 Dec: "I think I've only got to need the front one. The back one's going to be connected to the, to the six by six post. So I don't think I'm going to need that back one."

**S-7. Beam makeup.** "two by eights for the, for the post and beam" (27 Nov) replaced by "Two 2x10s with a half inch in" and "like a header that you would put on top of a door" (6 Dec).

**S-8. "On a rake" bracing.** The AI drew diagonal braces. Owner: "let me rephrase that ... you would nail it every 16 inches and then you would diagonally put nails in between it." The braces were removed from the detail.

**S-9. Existing framing.** The AI recorded "continuous, full-length beams". Owner: "Existing framing continuous uses full length posts, that means."

**S-10. Continuous posts everywhere.** "6×6 posts throughout" and full-length posts generally were narrowed to: "full length six by six is just on the front. The rest of them ... we'll just cut, cut through and I'll block them really good."

**S-11. Elevation datum.** Assistant set the upper deck as elevation 0. Owner: "Elevation zero is the bottom of the first level of stairs. It's actually four foot off the ground."

**S-12. What the 20 ft includes.** Assistant took 20 ft as total including existing stairs. Owner: "twenty foot is the new deck, twenty by fourteen to the front of the deck."

**S-13. Garage stair direction.** A rendering sent the lower flight away from the house. Owner: "Them stairs don't go that way. They go back into the garage, back towards the house."

**S-14. Pool shape and placement.** Octagon and elongated oval replaced by "Let's just do a round pool". Pool drawn far out in the yard replaced by: "that pool is not out in the yard way out there ... She's standing on the deck taking a picture of the pool."

**S-15. Pump enclosure.** Added by the AI, then: "No, no, the pump ain't back there. Don't worry about the pump."

**S-16. Wet bar and roof.** Explored on 27 Nov, then: "No wet bar, that was just a add-on ... just what we got there, the basics."

**S-17. Landing "level with the deck", double stair, bump-out (23 Nov).** Ended with "Get rid of the stairs altogether. Get rid of that whole bump out" (24 Nov), and the later sketches return to one step down from the existing landing.

**S-18. 45-degree corners and kick-out.** The 22 Nov plan shape with chamfered corners, and the diagonal kick-out on sketch 17, do not appear on the 1 Dec scaled plan.

**S-19. AI illustrations as deliverables.** Owner, 2 Dec: "We don't need ... AI drawing. We know what it looks like. We just need drawings to submit."

**S-20. Materials budget.** "$2,000 for material" replaced within the same conversation by "we can keep it three thousand, thirty-five hundred budget."

---

## 5. Layout description for modeling

### 5.1 Axes

Plan view. Units are feet unless marked. This frame is for modeling only and has no compass meaning.

- **Y = 0** is the house wall that carries the existing deck (the gable-end wall). **+Y** points away from the house toward the pool.
- **X = 0** is the yard-side edge of the existing upper deck. **+X** runs along the wall toward the stairs, the driveway and the road.
- **Z = 0** is grade at the existing deck. Grade is not flat (section 5.5).
- Viewed from the pool looking at the house, the upper deck is on the left and the stairs and landing on the right. That matches photo 16 and the hand plan with the house at the top.

Confidence tags: [O] owner statement, [S] written on an owner sketch, [P] estimated by this review from a photograph, [I] inferred or provisional.

### 5.2 Existing structure

**House wall.** Plane Y = 0. About 30 ft wide [S]. From photo 16 the wall runs from roughly X = -10 to X = +20 [P, within a few feet]: the yard-side corner is about 10 ft beyond the deck, and the driveway-side corner is about where the stairs end. The upper storey overhangs the foundation by 2 ft on the front (driveway-side) wall at about Z = 8, with two 8 ft garage doors under it [O]. That wall is around the corner at about X = 20 and runs in -Y.

**Upper deck.** Rectangle X 0 to 12, Y 0 to 10 [O], surface at Z of about 8 [O]. Full-length 6×6 posts [O]. Front posts at about X = 0, about X = 5 to 6 and X = 12 on the line Y = 10 [P]. Door on the wall in the driveway-side half of the deck; window just outside X = 0 [O].

**Stairs.** A strip about 8 ft wide, X 12 to 20, between the house wall and the landing [S, O].
- A short upper-level strip at the wall, about 4 ft deep (Y 0 to 4) [S, owner marked "4?"].
- Flight 1 in the lane X 12 to 16: descends in +Y from Z of about 8 to the landing [O, S].
- Flight 2 in the lane X 16 to 20: starts at the landing and descends in -Y, back toward the house, to grade near the driveway-side corner of the house and the garage [O, S]. This is the access route to the garage and yard and must stay clear.

**Lower stair deck (landing).** X 12 to 20 [O], front edge at about Y = 13.25 (3'3" beyond the upper deck's front edge) [I, from 10'9" minus 7'6"], back edge at about Y = 8.7 [P, scaled from the skewed plan], surface at Z of about 4 [O]. Four posts at its corners [P].

### 5.3 New work (all provisional)

**Main deck outline**, from the 1 Dec hand plan [S]:
- Back edge on the yard side: Y = 10, X 0 to 12, directly in front of and below the upper deck, tied to the existing front posts [O].
- Jog out along X = 12 from Y = 10 to Y = 13.25.
- Back edge on the road side: Y = 13.25, X 12 to 24.17. The stretch X 12 to 20 is the landing's front edge and carries the single step down, with rounded ends [O]. The stretch X 20 to 24.17 is the 4'2" extension past the stairs [S].
- Road-side edge: X = 24.17, running in +Y.
- Yard-side edge: X = 0, running in +Y.
- Main beam line: Y = 20.75 (10'9" from Y = 10) [O], straight across.
- Beyond the beam line the deck continues as two wings either side of the pool, with a concave edge following the pool. Two angled beams, each marked 10'4", run at 45 degrees from the main beam line outward and toward the pool ends [S, O].
- Wing ends at about Y = 29 on the yard side (19 ft from Y = 10) [S, file 15] and a similar Y on the road side [I]. At each end a short return rail turns in along X toward the pool [O].

**Pool.** Round [O]. Centre at about X = 12.1, Y = 32.8 with a 24 ft diameter [I, weak]. Nearest point at about Y = 20.75 to 21 [S]. The pool is directly out from the existing deck, close to it, not off to one side [O].

**Walkway.** 3 ft wide [O]. For a complete circuit, an annulus from the pool's outer edge to 3 ft beyond it, joining the two wings [I; see C-9 and S-1]. No owner drawing gives its structure.

**Three levels.**
1. Upper deck, about 8 ft above grade [O].
2. Lower stair deck, about 4 ft above grade. Working datum "zero" [O].
3. New pool deck and walkway, one step below level 2 and level with the pool's top rail [O]. Provisional rise 7 1/4 in [I]. Height above grade under the new deck varies from about 27 in to about 48 in on the one sketch that records it [S].

**Rails and open edges.**
- Back edge (Y = 10, X 0 to 12): rail, "down lower", beneath the upper deck's front [O].
- Yard-side edge (X = 0): rail [O].
- Road-side edge (X = 24.17): rail on continuous full-height 6×6 posts running from footing to post top; fascia over the beam on this face [O].
- Back edge X 20 to 24.17 beside the stairs: rail implied; not stated [I].
- Landing front (X 12 to 20): open, for the step [O].
- Pool edge: open. Only the two short returns, 1'-6" long and 2'-4" high, each with a kick block at the base [O].
- Outer edge of any full walkway: nothing specified by the owner. The AI concept shows a full perimeter rail.

**Framing for display.** 2×10 joists parallel to Y [O, S]. Spacing unset: use 16 in for straight boards or 12 in for diagonal boards and label it provisional. One built-up beam of two 2×10 with a 1/2 in spacer at Y = 20.75 [O]. Decking 5/4×6; straight boards on the yard side, 45-degree boards on the road side per the hand plan [S].

### 5.4 What the photographs show

All counts and sizes in this subsection are estimates from photographs.

**Photo 16 (finished existing deck, from the yard, facing the house wall).**
- House: white horizontal lap siding on the upper storey; white painted masonry or concrete foundation wall below; gable end with an octagonal louvred vent; white gutters and downspouts at both eaves.
- Upper deck: natural, fairly new pressure-treated pine. Three full-height square posts on the front edge, running from grade past the deck to rail height with decorative grooved tops. They look like 6×6. The front railing is in two bays.
- Diagonal braces: one from the yard-side corner post up toward the front beam, one at the same post running back along the side, and one near the driveway-side front corner sloping up toward the centre. About four visible in total. They are 45-degree knee braces in what looks like 4×4 or 4×6 stock.
- Under the upper deck, joists run perpendicular to the house, ending on a deep front band.
- Railing: flat cap board over a rail on edge, bottom rail on edge, slim black round balusters. Roughly 10 to 12 balusters per upper bay.
- Upper door: a white glazed single door in the driveway-side bay. A window is visible near the yard-side end.
- Landing: in front of and to the driveway side of the upper deck, about half its height. Four square posts. Black-baluster rail on the pool-facing front and the driveway side. Deep rim with visible bolt or lag heads at the corners.
- Flight 1 is visible behind the landing rail, rising toward the house. Flight 2 is visible under the landing: open-riser treads between stringers, descending toward the house and driveway side.
- A dark ground-level door in the foundation wall, behind the landing's yard-side post.
- Ground: bare graded soil in front, garden beds and a timber-edged raised bed on the yard side, gravel drive with parked vehicles on the driveway side. The ground looks close to level here, falling slightly toward the camera.

**Photos 13 and 12 (construction stage, from the yard-side front, looking along the wall).**
- Cut stringers for both flights are visible. Flight 1 shows about 7 or 8 tread notches. Flight 2 shows about 6 or 7. Treat as 7 ± 1 each.
- A white garage door is visible on the adjoining front wall, with the upper storey overhanging it.
- Red markup (file 12): outline around the upper window (became the door), arrow to the second window, outline of the man door behind the stairs, outline at the landing edge toward the house (the "3 feet on lower level deck"), circled arrow to the garage doors.

**Photo 18 (from poolside toward the house, framing stage).** The upper deck framing is on the gable wall with the stairs and landing at its driveway-side end, next to the house corner, with the gravel drive and road beyond. The pool in the foreground is the old pool (blue liner, dark woven-pattern soft wall). Do not model it.

**Photo 20 (from a truck bed, early framing).** Confirms white siding over a white foundation wall, two upper windows before the door conversion, the dark man door, and garden beds along the wall on the yard side.

**Photo 19 (the current pool, from the existing deck, dusk).**
- Round above-ground pool with a dark navy or black winter cover.
- Light grey or white flat wall panels separated by dark uprights and a dark bottom track. About 7 panels are visible across the near half. The panels are about as wide as they are tall.
- Wall height: about 4 ft by eye. No scale object beside it.
- A patch of pavers at the edge on one side. Leaf-covered ground with no decking yet.
- The ground falls away beyond the pool toward a small barn and outbuildings, with rising pasture behind.
- A weathered rail cap of the existing deck is in the foreground, so the pool is straight out from the deck and close: a few yards, consistent with the 10'9" figure.

### 5.5 Terrain

Owner: "it's a farm land so it sweeps away there. On the backside of the pool it's 30 inches." Photo 19 agrees: grade falls away on the far side of the pool. File 15 records rim-level heights above ground of 27 in, 30 in, 34 in and a figure reading 48 in at four points, which implies about 1.5 to 2 ft of fall across the deck area. For visualization, model grade as a plane falling gently in +Y and toward the road-side pool end, and mark it as an estimate. No survey exists in the archive.

---

## 6. Missing measurements requiring field verification

Existing structure
1. Upper deck: exact width, projection (10 ft or 12 ft), surface height at each corner.
2. Upper deck: post positions and sizes, brace sizes and positions, beam, joist size and spacing, ledger and attachment.
3. Landing: width, depth, surface height, post positions, how far its front edge sits beyond the upper deck's front edge.
4. Stairs: width of each flight, tread and riser counts, rise and run, stringer positions, stair rails, depth of the upper strip at the wall.
5. Position of the deck along the house wall; wall length; both house corners.
6. Door, window and man-door sizes and positions; cantilever depth and height; garage door positions; clearance for the route from flight 2 to the garage.

Pool
7. Outside diameter at the top rail and at the wall; confirmation that it is round.
8. Wall height, top-rail (coping) width, rim height above grade at several points around the circumference.
9. Position: distance from the upper deck's front edge and from the landing, and offset along X.
10. Pump, filter, skimmer, return and ladder positions; manufacturer's clearance and service access.
11. What the "24'2\"" line on the hand plan measures.

New deck
12. Overall width (20, 22 or 24'2") and the extension past the stair deck (2, 3 or 4'2").
13. Side lengths, the point where each side meets the pool, return lengths at each end.
14. Finished deck level relative to the landing and to the pool rim; the meaning and endpoints of the circled 18 in.
15. Grade at every footing; the slope across the site.
16. Walkway: whether it is a full circuit, its outer outline, its structure and its railing.
17. Which edge the 20 ft railing run is on; lengths of all other rail runs.
18. Decking direction (owner says the homeowners decide), then joist spacing.
19. Beam spans, post count and positions, footing size and depth, frost depth.
20. Existing post tops: cut depths and height above the cap, cap board width, baluster length and embedment.
21. The "10 inches down" figure for guard posts and the 3 in bottom gap.
22. Whether the add-on yard stairs are in scope, and where.
23. A complete, square-on photograph of the scaled hand plan.

Site and approvals (listed in `Build plan.md` and `START HERE.html`)
24. Property limits and setbacks, underground utilities, drainage, soil.
25. Permit, guard, stair and pool-barrier requirements for the jurisdiction.

---

## 7. Unresolved design and safety considerations

This section lists open questions. It does not judge whether any element is adequate.

**U-1. Open pool edge with no perimeter guard or barrier.** The owner's current direction is no rail along the pool edge, only two returns. The Paint overhead, the hand plan, file 15 and the SVG all show the pool side open. The deck surface is recorded at 27 to 48 in above grade. No source shows a pool barrier, a gate, or self-closing and self-latching hardware at the landing step or at any stair. `START HERE.html` lists "pool barrier and gates" under items to resolve; `Build plan.md` says to verify "pool barrier/gate requirements". A deck that is level with the pool rim and reached from the house by an open step gives direct, unbarred access to the water.

**U-2. Returns are below guard height.** G-06: "28\" is below the typical 36\" minimum for a required residential deck guard", "DECORATIVE RETURN ONLY - NOT A CODE-HEIGHT GUARD OR POOL BARRIER". Any gap between the wing end, the return and the pool wall is an edge with a drop of up to about 4 ft to grade.

**U-3. A full walkway has no design.** If the walkway goes all the way around, its far side is where grade is lowest. Its outer edge would need a guard, and none is specified by the owner. There are no posts, beams, footings or bracing drawn for it. The $3,210 estimate does not include it.

**U-4. Rear support on the existing posts.** The owner plans to carry the back of the new deck on the existing full-length 6×6 posts. No source checks those posts, their footings or the connection for the added load. `Build plan.md` says to prefer independent framing "where attachment or cantilever capacity is uncertain".

**U-5. Notched guard posts.** G-01 (two faces cut back 1 1/2 in, leaving a 4 in × 4 in leg) and G-04 (1 1/2 in shoulder, through-bolted with a 2×10 block) record requested geometry only. Each sheet says the standard reference detail uses an unnotched post and that the connection "requires design". Bolt size, count and spacing are not specified.

**U-6. Guard post spacing.** G-05: posts at 78 1/8 to 78 1/4 in on centre against a 72 in prescriptive maximum in the reference the sheet cites; "use an approved alternative or add a fifth post if required". The eight-foot bay (G-02) exceeds it by more.

**U-7. Built-up beam.** Two 2×10 with a 1/2 in plywood core: span, nailing, plywood exposure rating and the fit of the suggested column cap are all marked unverified on F-02. No span was calculated anywhere. The beam size came from the owner's preference, not from a table.

**U-8. Angled beams and filler joists.** The two 10'4" 45-degree beams and the cantilevered or filler joists into the pool curve have no supports, connections or overhang limits drawn. The owner: "We'll go over that later."

**U-9. Step height.** If the drop from landing to deck is 14 to 18 in, "one step" is not workable. `Build plan.md`: "design compliant multiple risers rather than one oversized step." Rounded step ends are specified without dimensions.

**U-10. Deck loads on the pool.** `Build plan.md`: "do not transfer deck loads to the pool wall or coping. Maintain manufacturer clearance and service access." No clearance figure is given, and the hand plan draws the deck edge on the pool line.

**U-11. Lateral bracing.** The new deck is 2.5 to 4 ft above grade on posts, with a beam on one line only. No bracing is drawn. The existing deck uses knee braces.

**U-12. Footings.** No size, depth or count. F-01 leaves all of it to "site design". Concrete is outside the estimate.

**U-13. Continuous road-side posts as guard posts.** F-01 notes that a full-length post that continues into the guard "needs lateral restraint where it passes through the deck framing". Not detailed.

**U-14. Joist spacing against decking direction.** Diagonal 5/4 boards span farther between joists than straight boards. Spacing is unset and the decking choice is pending.

**U-15. Stairs and access.** The existing flight 2 lands near the garage and must stay usable. The 4'2" extension sits right beside it. Stair rails on the existing flights and on any add-on yard stair are not addressed.

**U-16. Permit and engineering.** `START HERE.html`: "No permit approval, final structural design or complete cut list is documented here." The owner intends to submit drawings for a permit and to supply codes "as needed". No jurisdiction's code is cited by the owner.

**U-17. AI imagery shows things that are not in the design.** File 21 shows chamfered corners, post bases at about 8 ft on centre and doubled 6×6 beams. File 14 shows post-cap lights and a curved rail. Print set page 7 shows extra balusters, as its own caption admits. None of it should be modeled.

---

## 8. Material estimates found in the sources

**8.1 Current estimate.** `Plans/Pool_Deck_Materials_Estimate.pdf`, "Lower pool deck for Kristen, November 27, 2026". The same table is in `History/Pool Deck Sketch.txt` turn 16 and `START HERE.html`.

| Material | Quantity or allowance | Budget |
|---|---|---|
| Treated 2×10×14 ft joists | 23 boards, including 2 spares | $730 |
| Treated 2×8×12 ft beam stock | 12 boards, including 2 spares | $240 |
| Treated 5/4×6×14 ft decking | 46 boards, including diagonal and curve cuts | $875 |
| Treated 6×6×8 ft support posts | 6 posts | $215 |
| Rail lumber and guard posts | Back, both sides, and two short pool returns | $250 |
| Black metal balusters and connectors | About 150 balusters | $500 |
| Rim, blocking, rounded step, fasteners | Material allowance | $400 |
| Estimated materials subtotal | Before tax and delivery | $3,210 |
| Remaining in the $3,500 budget | Tax, delivery, or price changes | $290 |

Footnotes on the sheet: "Budget estimate for a roughly 20 × 14 ft deck. Final quantities, beam ply count, and post spacing depend on field measurements." "Concrete footings and labor are outside this estimate."

Known gaps against later decisions: priced for 20 × 14 ft, not 24'2"; beams priced as 2×8, later changed to 2×10; no full-length road-side posts; no walkway; no hardware schedule. `START HERE.html`: "Reprice full-length front posts, beam revisions and hardware after field checks."

**8.2 First quick quote (superseded).** `History/Pool Deck Sketch.txt` turn 15: "About $1,150 before tax".

| Wood | Allowance | Cost |
|---|---|---|
| Treated 2×8×14 ft joists | 21 at about $23 | $483 |
| Treated 5/4×6×14 ft deck boards | 24 at about $19 | $456 |
| Treated 6×6×8 ft support posts | 6 at about $36 | $216 |
| Estimated total | | $1,155 |

**8.3 20 ft railing run.** G-05 rev 1, "MATERIALS - THIS RUN":
- "4 | 6x6 x 8 ft posts (5 1/2\" actual)"
- "6 | 2x4 x 8 ft rails"
- "3 | 5/4 x 8 ft cap boards (match existing width)"
- "66 | 3/4\" round black aluminum balusters"

Earlier counts for the same run, superseded: 45 balusters (4 5/8" o.c.), then 54 (3 7/8" o.c.).

**8.4 Two pool returns.** G-06 rev 1, "MATERIALS - TWO RETURNS": "4 | 7\" 2x4 rail pieces", "2 | 7\" 5/4 cap pieces", "4 | 3/4\" round black aluminum balusters", "6x6 x 8 ft stock: 2 new end posts if main posts are shared; 4 if both returns stand alone."

**8.5 Unquantified list.** `Build plan.md`, "Preliminary materials list", every quantity "TBD": PT 2×10; PT 2×8; PT 6×6; 5/4 PT decking; "PT railing stock and 2×4 balusters" (baluster type superseded); stair stringer stock, treads and risers; concrete, forms, post bases and caps; joist hangers, structural screws and bolts, deck screws, flashing.

**8.6 Owner's own list.** `History/Create Pool Deck Plan.txt` turn 18: "the metal balusters and they get pretty pricey. But besides that, just two by fours and five quarter board, two by tens, joist hangers, concrete."

**8.7 Hardware named on detail sheets (not quantified).** Simpson Strong-Tie ABA66Z post base with "(8) 0.162\" × 3 1/2\" connector nails" and a 5/8" anchor (F-01). Simpson CC46 column cap as a "candidate" (F-02).

**8.8 Budget statements.** "We can go up to 3,500 around there" (27 Nov). "2000 for material" (2 Dec). "we can keep it three thousand, thirty-five hundred budget" (2 Dec, later the same day). `Build plan.md`: "approximately $3,500, not a verified quote".

---

## 9. Governing instruction recorded after this review

After the archive was reviewed, the project owner's representative (the person who commissioned Timberwright) gave
this explicit instruction: **the deck includes a complete 360-degree walkway, about 3 ft wide, around the pool.**

This governs over the ambiguity noted above, where later sketches in the archive crop the pool and show the walkway
only on the house side. The demonstration model therefore frames and decks the full ring. The instruction settles
*intent* only. It does not supply the pool diameter, the walkway's height above grade on the far side, its support
layout, or whether a guard is required on its edges — those remain open in sections 6 and 7.
