# Snapshot

A [LearnHarness](https://github.com/amosblomqvist/learnharness) plugin that copies a picture of the visible window to the clipboard in one click.

- Click the camera in a session's top bar, or press ⌘⇧S / Ctrl+Shift+S on any page.
- The picture is framed: the session title, date and time above, the LearnHarness logo below, and rounded corners.
- A tiny tick plays as it is taken.
- **Download** in the message saves the same picture as a PNG.
- Interactive demos cannot be read by the page, so they appear as a box with their title.
- Nothing is uploaded. The picture goes to your clipboard, or to a file if you download it.

Needs LearnHarness 0.9.3 or later. Tested in Chrome; Safari and Firefox are untested.

## Build

In LearnHarness, open **Settings → Community plugins → Download authoring skill**. Copy its `types/` folder into this project as `.sdk/`, then:

```sh
npm ci
npm run typecheck && npm test && npm run build
```

## Install

Copy the built `dist/` folder to `plugins/snapshot/dist/` in your LearnHarness data folder. Refresh **Settings → Community plugins** and enable Snapshot. After an update, restart LearnHarness.

## Browser test

`npm run test:browser` compares snapshots with Chrome's own screenshots. It is set up for Chrome on macOS and needs LearnHarness's compiled `chunks/*.css`, `media/` and `fonts/` in `.reference/app-static/`.

## License

AGPL-3.0-only. The CSS URL reader in `src/css.ts` is adapted from LearnHarness Drawing Pad, under the same license.
