# Publishing a new version

Copies of Timberwright already in use check GitHub for a newer release when the computer is online (see
"Updates" in the [User Guide](USER_GUIDE.md)). For a copy to notice a new version, three things must be true:

1. the release's **tag** is a higher version number than the copy's own (`v0.3.0` beats `0.2.0`);
2. the release is **published** — not a draft, not marked "pre-release" — and is the repository's *latest* release;
3. the release has an **`.html` file attached** (the program itself).

## Steps

1. Raise `"version"` in `package.json` (and run `npm install --package-lock-only` so `package-lock.json` agrees).
   This is the only place the number lives; the build reads it from there.
2. Add the changes to `CHANGELOG.md`. Commit and push to the branch you release from.
3. On GitHub: **Releases → Draft a new release**.
   - **Choose a tag**: type `v` + the version, e.g. `v0.3.0`, and pick "Create new tag on publish".
   - **Target**: the branch you pushed in step 2.
   - Title and notes as you like. Leave "pre-release" unticked; leave "Set as the latest release" ticked.
4. **Publish release.**
5. The workflow *Attach portable copy to release* builds the file from that tag and attaches it as
   `Launch-Timberwright.html` (Actions tab, about three minutes). **This workflow has not been run yet.** If it
   fails or you would rather not rely on it: run `npm run package` yourself and drag `release/Timberwright.html`
   onto the release's Assets box, named `Launch-Timberwright.html`.
6. Check: `https://github.com/Ralkero/Timberwright/releases/latest` shows the new tag with the `.html` under Assets.

Until step 5 is complete nobody is told about the release (a release with no program file is ignored).

## What the person using it sees

Within an hour of opening Timberwright online: a notice under the top bar — "A newer Timberwright is ready —
version 0.3.0" — with **Download version 0.3.0**, **What changed** and **Not now**. The download is an ordinary
browser download into the Downloads folder. They then swap the old file for the new one by hand. Timberwright
cannot replace its own file: a page opened from disk is not allowed to write to the disk.

## Limits

- The check asks at most once an hour and uses GitHub's public address without signing in (60 requests an hour
  per internet connection). If GitHub refuses or the computer is offline, nothing is shown.
- The repository must stay **public**. A private repository answers "not found" and no update is ever seen.
- A copy older than 0.2.0 has no update check and must be replaced by hand once.
- If the new file is saved under a different name or folder, the browser may treat it as a different page and
  start the tutorial progress and settings afresh. Saved drawings are separate files and are not affected.
