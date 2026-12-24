# Development

## Set-up

```
npm ci
npm run dev          # http://localhost:5173
```

Node.js 20+ (developed on 22). All dependency versions are pinned exactly; `package-lock.json` is committed.
Browser tests use Playwright's Chromium (`npx playwright install chromium` on a fresh machine).

## Commands

| | |
| --- | --- |
| `npm run typecheck` | TypeScript, strict |
| `npm test` | Vitest unit tests (Node, no browser) |
| `npm run test:e2e` | packages the portable copy, then Playwright against the built app |
| `npm run test:all` | all of the above |
| `npm run bench` | benchmark; writes `docs/benchmarks/latest.json`. `-- --gpu` uses the real GPU, `-- --headed` shows the window |
| `npm run screenshots` | rewrites `docs/screenshots/` |
| `npm run screenshots:tutorial` / `npm run bench:tutorial` | tutorial screenshots; tutorial on/off measurement (`docs/benchmarks/tutorial.json`). Adding a lesson: [TUTORIALS.md](TUTORIALS.md) |
| `npm run build` / `npm run package` | `dist/` / `release/Timberwright-v<version>.html` |
| `npm start` | build if needed, serve on 127.0.0.1:4173, open the browser |

## Conventions

- Model changes go through a command in `src/core/commands/commands.ts`. If the interface needs something new, add a
  command and a unit test; do not mutate the project from the UI.
- Examples in `src/core/samples/` may only call `Script.add/ref/run`, which call `execute`. No sample may construct
  geometry directly.
- Interface text uses trade words: piece, board, cut, layout line, pattern. Not mesh, vertex, instance, node.
- Test expectations are computed independently (hand formulas, counts from the script) — not copied from output.
- `window.__timberwright` exposes the store and core functions for browser tests. `?fresh` skips the recovery prompt;
  `?plan` forces the 2D plan view.

## What must stay out of the repository

Private photographs, the original source archive, family documents, credentials. `.gitignore` excludes common
locations; keep such material outside the project folder entirely. `docs/SOURCE_RECONCILIATION.md` describes the
sources in words and contains no images.

## Windows distribution

| Route | State |
| --- | --- |
| Portable `release/Timberwright-v<version>.html` | built and tested here in headless Chromium from `file://` with the network blocked. **Not yet opened on a real Windows laptop.** |
| `Start-Timberwright.cmd` → `scripts/start.mjs` | launcher logic run on Linux; the `.cmd` wrapper is untested on Windows |
| `scripts/windows/Build-Timberwright.ps1` (PowerShell 7, progress bar, log file) | written, **not run** — no Windows machine was available |
| Tauri 2 desktop installer (`src-tauri/`, `npm run tauri -- build`) | skeleton only. `cargo metadata` resolves; the shell was **not compiled** here (Linux WebKit libraries absent) and never on Windows |
| `.github/workflows/windows-build.yml` | manual workflow that would test and build on a Windows runner. **Never run** — the project has not been published anywhere |

Recommended first step on the real laptop: copy the portable file, open it in Edge, open Settings → Performance,
and note the graphics name and frame rate with the deck loaded.
