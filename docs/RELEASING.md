# Publishing a new version

Copies of Timberwright already in use check GitHub for a newer release when the computer is online (see
"Updates" in the [User Guide](USER_GUIDE.md)). For a copy to notice a new version, three things must be true:

1. the release's **tag** is a higher version number than the copy's own (`v0.1.4` beats `0.1.3`);
2. the release is **published** — not a draft, not marked "pre-release" — and is the repository's *latest* release;
3. the release has an **`.html` file attached** (the program itself).

## Steps

1. Raise the number: `npm version 0.1.4 --no-git-tag-version` (changes `package.json` and `package-lock.json`).
   This is the only place it lives; the build reads it from there, puts it in the file's name and shows it in
   Settings → Updates. **It must equal the release's tag**, or copies in use will not notice later releases.
2. Add the changes to `CHANGELOG.md`. Commit and push to the branch you release from.
3. On GitHub: **Releases → Draft a new release**.
   - **Choose a tag**: type `v` + the version, e.g. `v0.1.4`, and pick "Create new tag on publish".
   - **Target**: the branch you pushed in step 2.
   - Title and notes as you like. Leave "pre-release" unticked; leave "Set as the latest release" ticked.
4. Run `npm run package` and drag `release/Timberwright-v0.1.4.html` onto the release's Assets box. Then **Publish release.**
5. If no `.html` was attached, the workflow *Attach portable copy to release* builds the file from the tag and attaches
   it. It only runs when the tag contains `.github/workflows/release.yml`, and **has not been run yet**.
6. Check: `https://github.com/Ralkero/Timberwright/releases/latest` shows the new tag with the `.html` under Assets.

Until an `.html` file is attached nobody is told about the release (a release with no program file is ignored).

## What the person using it sees

Within an hour of opening Timberwright online: a notice under the top bar — "A newer Timberwright is ready —
version 0.1.4" — with **Download version 0.1.4**, **What changed** and **Not now**. The download is an ordinary
browser download into the Downloads folder. They then swap the old file for the new one by hand. Timberwright
cannot replace its own file: a page opened from disk is not allowed to write to the disk.

## Limits

- The check asks at most once an hour and uses GitHub's public address without signing in (60 requests an hour
  per internet connection). If GitHub refuses or the computer is offline, nothing is shown.
- The repository must stay **public**. A private repository answers "not found" and no update is ever seen.
- The v0.1.0 copy has no update check. The v0.1.1 and v0.1.2 copies call themselves 0.2.0 and stay silent until a
  release above that. All three must be replaced by hand once.
- Every version has its own file name. In Chromium (the engine of Edge and Chrome) lesson progress and settings carry
  over to the new file; this is tested. Other browsers may start them afresh. Saved drawings are separate files.
