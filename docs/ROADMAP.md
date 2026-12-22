# Roadmap

Ordered by what would help the builder most. Nothing here is promised.

## Next (0.2)

1. **Run it on the real laptop.** Record graphics name, frame rates and load times; adjust default presets.
2. **Windows packaging.** Run the PowerShell script and the Tauri build on Windows; produce an installer with a
   `.timberwright` file association and Save-in-place.
3. **Field measurements into the deck.** Replace the placeholders in the register (pool diameter first) and resolve the
   conflicts listed in SOURCE_RECONCILIATION.md with the owner.
4. Box selection, on-screen handles for stretching and rotating.
5. Dedicated radius / diameter / centre-to-centre / face-to-face measuring tools; permanent dimension lines.
6. Decking and joist runs that add or drop members automatically when the framing changes.
7. Printable sheets: plan, elevations, a cut list per piece with long/short points.

## Later

- Sloped ground and per-footing grade; post lengths from grade.
- Stock-length purchasing list (round up to store lengths, offcut reuse), kerf allowance.
- Hardware and fasteners as counted items.
- Stair layout tool (rise/run from total rise), railing run tool.
- Regeneration in a worker thread with progress; per-piece culling; simplified far-away meshes.
- Nested assemblies; a library of reusable assemblies.
- Metric lumber table.
- Optional span-table *look-up* with cited sources — only as reference information, never as approval.
