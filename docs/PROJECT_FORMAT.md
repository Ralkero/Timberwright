# Project file format (`.timberwright`)

Source: `src/core/io/format.ts`. A project file is UTF-8 JSON.

```json
{ "format": "timberwright", "version": 1, "app": "0.1.0", "savedAt": "…", "project": { … } }
```

The file stores the **construction model only**: for each piece its stock, placement and list of cuts; layout
references; patterns; measurements; layers; assemblies; saved views; settings and the lumber table. Display meshes are
never saved. They are rebuilt when the file is opened, so a file cannot hold geometry that the tools could not produce.

## Main records

- `components[id]` — `name`, `kind`, `material`, `nominal`, `stock {shape, length, width, thickness | diameter}`,
  `placement {position, rotation (quaternion)}`, `ops[]` (machining history), `layer`, `assemblyId`, `notes`, `locked`,
  `hidden`, `verification`, `source`, `origin` (`manual` | `array`), `generatedBy`, `manualOverride`, `patternBase`
  (fingerprint of what the pattern supplied when a copy was hand-edited), `conflict`, `between`, `anchor`, `splitFrom`,
  `rev`.
- `ops[]` — `crosscut`, `rip`, `notch`, `hole`, `plane` (cut to a reference), `boundary` (trim to circle / outline);
  each with `id`, `enabled`, its dimensions, and for reference-following cuts the reference id.
- `references[id]` — `point`, `line`, `rect`, `circle`, `arc`, `polygon`, `ngon`, `offset`, `radial`, `elevation`.
- `arrays[id]` — `linear` or `radial` pattern: sources, count, step or centre/sweep, `excluded` copies.
- `measurements[id]` — register entry: `name`, `value` (may be null = missing), `unit`, `source`, `status`, `notes`,
  `bindings[]` to the geometry it drives.

Ids are persistent and never reused within a project.

## Validation and safety

- Opening: the JSON is parsed, the header checked, every record validated (numbers finite, references resolvable,
  no reference cycles). A damaged file is refused with a list of problems; the open project is left untouched.
- Saving: the project is serialized, parsed back and validated **before** anything is written. If that fails, nothing
  is written and the existing file is not replaced.
- Newer file versions are refused with a message to update. Older versions run through `MIGRATIONS` in order
  (none are needed yet — version 1 is the first).
- Autosave goes to the browser's local storage area (IndexedDB) every 15 seconds while there are unsaved changes and is offered for
  recovery at the next start. It is a safety net, not a substitute for Save.

## Where files go

With Edge or Chrome served from `npm start`, Save writes directly to the chosen file. When the page is opened as a
plain file (portable copy) or in a browser without that feature, Save downloads the file to the Downloads folder.
