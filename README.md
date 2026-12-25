# Timberwright

The version number is in `package.json`; what changed is in the [changelog](CHANGELOG.md).

Timberwright is a 3D drawing tool for carpentry and construction. You build with lumber the way you would on a job:
add a post, a beam, a joist; cut it to length; miter it, notch it, trim it to a line; copy it along a run or around a
circle. Every piece keeps its real dimensions and the list of cuts made to it.

It runs on an ordinary laptop, offline. It does not need a graphics card, an account or an internet connection.
If the computer happens to be online it asks GitHub once whether a newer version exists (Settings → Updates
switches that off); nothing else ever uses the network. Publishing a version: [docs/RELEASING.md](docs/RELEASING.md).

> **Timberwright is a planning and drawing aid.** It does not check strength, spans, footings, connections, guards,
> pool barriers or building-code compliance, and nothing it shows is a certified measurement. The included deck drawing
> is preliminary and every dimension in it needs to be verified on site.

![A deck with a walkway round a pool, drawn in Timberwright](docs/screenshots/preview/1-deck.png)

| | |
| --- | --- |
| ![The same deck with the boards hidden, showing posts, beams and joists](docs/screenshots/preview/2-framing.png)<br>**Framing** — hide the boards to see posts, beams and joists | ![A 2×4 with a 30° miter marked and the waste in red](docs/screenshots/preview/3-cutting-a-board.png)<br>**Cutting** — the cut line, long and short points, and the waste in red |
| ![A lesson card beside a labelled layout of circles](docs/screenshots/preview/4-lesson.png)<br>**Lessons** — ten of them, on the real program, with names in the drawing | ![The lesson card explaining that a board has to be selected first](docs/screenshots/preview/5-help-when-stuck.png)<br>**Help when stuck** — it says what is missing and offers a way on |
| ![The deck with its list of pieces underneath](docs/screenshots/preview/6-materials-list.png)<br>**Materials list** — every piece with its sizes, to export as CSV | |

More pictures: [docs/screenshots](docs/screenshots/README.md).

## Start it

**Simplest (no installation):** build the portable copy once, then double-click it.

```
npm ci
npm run package        # writes release/Timberwright-v<version>.html (about 2.9 MB, fully self-contained)
```

Copy that file to any computer and open it in Microsoft Edge or Google Chrome.

**From this folder (developer copy):**

```
npm ci                 # once
npm start              # builds if needed, serves on this computer only, opens the browser
```

On Windows, `Start-Timberwright.cmd` does the same by double-click.

| Command | What it does |
| --- | --- |
| `npm ci` | install |
| `npm run dev` | development server with live reload (http://localhost:5173) |
| `npm test` | unit tests (measurement, geometry, parametric, file format, samples) |
| `npm run test:e2e` | browser tests of the real interface, including the portable copy |
| `npm run bench` | benchmark scenes of 100 / 500 / 2,000 / 5,000 pieces |
| `npm run build` | type-check and build `dist/` |
| `npm run package` | build the single-file portable copy in `release/` |
| `npm run screenshots:preview` | retake the pictures on this page from the portable copy |
| `npm run screenshots` | regenerate `docs/screenshots/` from the running application |

Needs Node.js 20 or newer (developed on Node 22).

## Learning it

The first time Timberwright starts it offers a guided tutorial: ten short lessons that run on the real program
with a practice project, so nothing of your own is touched. Come back to them any time from **Help** in the top
bar. **Help → What's this?** explains any button you click.

## What is in it

- Lumber, posts, beams, joists, decking, footings and generic objects with nominal and actual sizes (editable lumber table).
- Feet-inches-fractions entry (`12' 6-3/8"`, `150 3/8`, `10ft 2in`, `305mm`) with display to the nearest 1/2" … 1/64" or decimal.
- Real cuts: crosscut, miter, bevel, compound, rip, notch, drilled hole, cut to a layout line, trim to a circle or outline,
  cut in two. Each cut stays in the piece's history and can be edited, switched off or removed. Waste is previewed in red.
- Layout lines: points, lines, rectangles, circles, arcs, polygons, offsets, section lines, heights; snapping to them.
- Patterns: copies along a run or around a circle that follow their original, and measurements that drive the layout.
- Materials list (CSV export), measurement register with source and status, model checks.
- Save / open `.timberwright` files, autosave and recovery, undo / redo.
- Three examples built entirely with the ordinary tools: basic cuts, a circular walkway, and Kristen's Deck.

## Documentation

| | |
| --- | --- |
| [User guide](docs/USER_GUIDE.md) | how to use it, written for a builder |
| [Implementation status](docs/IMPLEMENTATION_STATUS.md) | what works, what is partial, what is missing |
| [Known limitations](docs/KNOWN_LIMITATIONS.md) | honest list |
| [Source reconciliation](docs/SOURCE_RECONCILIATION.md) | where every deck dimension came from and what is unresolved |
| [Performance](docs/PERFORMANCE.md) | measurements and what still has to be measured on the real laptop |
| [Testing](docs/TESTING.md) | what the tests cover and the latest results |
| [Architecture](docs/ARCHITECTURE.md) · [Geometry engine](docs/GEOMETRY_ENGINE.md) · [Measurement system](docs/MEASUREMENT_SYSTEM.md) · [Project format](docs/PROJECT_FORMAT.md) | how it is built |
| [Development](docs/DEVELOPMENT.md) · [Roadmap](docs/ROADMAP.md) · [Changelog](CHANGELOG.md) | working on it |
| [Contextual assistance](docs/CONTEXTUAL_ASSISTANCE.md) · [Usability audit](docs/USABILITY_AUDIT.md) | how the application explains what is missing, and what the audit found |
| [Tutorials](docs/TUTORIALS.md) | the built-in lessons: how they work and how to add one |

## Privacy

The application sends nothing anywhere: no telemetry, no remote fonts, no CDN. Private photographs, the original source
archive and family documents are **not** part of this repository and must stay out of it (see `.gitignore`).
