# playit

A PWA media player for audio and video files shared from Google Drive.

## Playing a file

1. In Drive, set the file's sharing to **Anyone with the link**.
2. Copy the share link.
3. Paste it on the home screen, or build the link by hand:

```
https://<user>.github.io/playit/#/play?src=<url-encoded drive link>
```

Add `&t=90` to start 90 seconds in.

## Playing a folder

Pass a Drive **folder** link (shared "anyone with the link") instead of a file:

```
https://<user>.github.io/playit/#/play?src=<url-encoded drive folder link>
```

The folder's files and subfolders are listed full width. Playable audio/video
files play; when one finishes the next playable file in that folder plays
automatically, and the control bar gains **previous**/**next** buttons to move
through that queue by hand (greyed out at either end). Subfolders are subplaylists — open one to see and play its
contents. Every file has a **download** action (even non-playable ones); Google
Docs/Sheets/Slides link out to Drive instead. While a track plays, the list
becomes a collapsible sidebar; the single-file player also has a download button.

## The proxy is required

Playback needs the companion Cloudflare Worker in [`worker/`](worker/), and the
app must be built with `VITE_DRIVE_PROXY` pointing at it.

**Why:** Google serves the anonymous Drive download endpoint with
`Cross-Origin-Resource-Policy: same-site`. Browsers enforce CORP and refuse the
file to any cross-site page, so a `<video>`/`<audio>` element on GitHub Pages
cannot load it directly — it fails with a "format" error even for a small,
correctly shared file. Fetching server-side is not subject to CORP, so the Worker
refetches the file and re-emits it with embeddable headers (and, as a bonus, the
real filename). See [`worker/README.md`](worker/README.md) to deploy it, then set
`VITE_DRIVE_PROXY` (a repository variable for CI, or a local `.env`).

Without the proxy configured, the app loads and recognises links but reports that
playback is not configured.

## Limitations

- **Files larger than roughly 100 MB will not play.** Google shows a virus-scan
  warning page instead of the file, and the proxy cannot get past it without an
  authenticated request; it returns a clear error in that case.
- Audio and video are told apart by inspecting the decoded stream, not by file
  extension.

## Adding a source

Implement `SourceAdapter` from `src/sources/types.ts` and register it in
`src/sources/registry.ts`. Adapters are tried in order; the first to claim an
input wins. Nothing else in the app needs to change. A keyed Drive API adapter or
a signed-in adapter would slot in the same way.

## Adding a source

Implement `SourceAdapter` from `src/sources/types.ts` and register it in
`src/sources/registry.ts`. Adapters are tried in order; the first to claim an
input wins. Nothing else in the app needs to change.

## Updates

The service worker runs in `prompt` mode: when a new build is deployed, returning
visitors see a small "A new version is available" toast with a **Reload** button
that activates the update and refreshes the page — no manual hard refresh or cache
clearing. The wiring is in `src/pwa/` (`PwaUpdater` bridges vite-plugin-pwa's
`useRegisterSW` to the presentational `UpdatePrompt`).

## Lock screen and headphone controls

Playback is published to the OS via the Media Session API, so the lock screen,
notification shade, headphone buttons and the macOS Now Playing widget can play,
pause, seek and skip tracks. Drive exposes no tags, so the file name is all the
metadata there is: `04 - Nils Frahm - Says.mp3` shows as **Says** by *Nils Frahm*
(see `src/media/trackInfo.ts`), with the app icon standing in for cover art.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` / `k` | Play or pause |
| `←` / `→` | Seek 5 seconds |
| `↑` / `↓` | Volume |
| `m` | Mute |
| `f` | Fullscreen |
| `0`–`9` | Seek to 0%–90% |

## Development

```bash
npm ci             # use the Node version in .node-version
npm run check      # same verification as CI
npm run dev        # dev server
npm test           # unit tests
npm run typecheck
npm run lint
npm run build      # production build into dist/
```

### Before committing

Install Gitleaks 8.30.1 and run `npm ci` after switching to the Node release in
`.node-version`. The lockfile pins the JS tools. The pre-commit hook runs Oxlint
on a temporary copy of the entire Git index and scans the staged diff with
Gitleaks. It leaves local edits alone. Run `npm run check:staged` to reproduce
the hook after staging your changes.

If you already use custom hooks or a hook manager, keep them and add
`npm run check:staged` to the existing pre-commit chain. Otherwise, to opt in
for one commit without changing any checkout settings, use
`git -c core.hooksPath=.githooks commit`. For persistent setup in a single
worktree, **only if** `git config --bool --get extensions.worktreeConfig`
prints `true`, run `git config --worktree core.hooksPath .githooks`.
Without this extension the setting is shared. Hooks can be bypassed.
The staged secret scan runs locally only.

### Before opening a PR

Run `npm run check`. It lints the tree, runs Vitest, type-checks and builds the
app, then reads the generated Workbox precache list in `dist/sw.js`. It checks
that the HTML shell, linked scripts and styles, manifest and icons are both
present and cached. After a Workbox upgrade, inspect any change to the emitted
`precacheAndRoute` format. This static check cannot prove activation or offline
reload in a browser. Drive playback still needs the network.

The queue tests mock the listing, proxy and media element, including automatic
advance without replacing the element on iOS. The Worker uses standard Web
Worker types so browser-only globals fail compilation without a new dependency.
Check vendor-specific types separately if adding Cloudflare bindings.

The public Linux PR job runs the same command without deployment. A failing
run only blocks merging when configured as a required check in GitHub.

## Deployment

Pushing to `main` runs `.github/workflows/ci.yml`, which verifies and then
deploys `dist/` to GitHub Pages. Enable Pages with **Source: GitHub Actions**
in the repository settings once, before the first push.

The build sets Vite's `base` from the repository name automatically. For a
custom domain at the root, set `VITE_BASE=/`.
