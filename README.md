# Snapshot

A [LearnHarness](https://github.com/amosblomqvist/learnharness) plugin that copies a picture of the visible window to the clipboard in one click.

- Click the camera in a session's top bar, or press ⌘⇧S / Ctrl+Shift+S on any page. While the plan or a dialog covers the page, LearnHarness blocks the shortcut.
- The picture is framed: the session title, date and time above, the LearnHarness logo below, rounded corners and a soft shadow.
- Titles work in any language, including right-to-left ones. Very long titles are shortened.
- A tiny tick plays as it is taken.
- **Download** in the message saves the same picture as a PNG.
- Interactive demos cannot be read by the page, so they appear as a box with their title.
- Nothing is uploaded. The picture goes to your clipboard, or to a file if you download it.

Needs LearnHarness 0.9.3 or later. Tested in Chrome; Safari and Firefox are untested.

## Install

1. Download the ZIP from the [latest release](https://github.com/duncanzar/learnharness-snapshot/releases/latest).
2. In LearnHarness, open **Settings → Community plugins** and use the folder button next to **Installed plugins** to open the plugins folder. If you run LearnHarness in a browser, it is `plugins/` in your LearnHarness data folder.
3. Unzip the file there. You should get `plugins/snapshot/dist/`.
4. Refresh the list and enable **Snapshot**.

To update, replace the `dist/` folder and restart LearnHarness. Your settings are kept.

## Settings

Open **Settings → Snapshot**. They are saved with your LearnHarness data, so they are the same on every device.

| Setting | Choices | Default |
| --- | --- | --- |
| Session title | On, Off | On |
| Date | Date and time, Date only, Off | Date and time |
| Clock | 24-hour, 12-hour | 24-hour |
| LearnHarness logo | On, Off | On |
| Shadow | On, Off | On |
| Sound | On, Off | On |

Parts you turn off leave no gap. With the title, date and logo off, you get just the window with rounded corners.

## Screenshots

Taken with the plugin in LearnHarness 0.9.3, using made-up lessons.

![A LearnHarness lesson in a rounded frame, with the title, date and time above and the LearnHarness logo below](docs/snapshot-dark.png)

![The same lesson in the Ivory theme](docs/snapshot-light.png)

![A snapshot with the lesson plan open](docs/snapshot-plan.png)

## Build from source

In LearnHarness, open **Settings → Community plugins → Download authoring skill**. Copy its `types/` folder into this project as `.sdk/`, then:

```sh
npm ci
npm run typecheck && npm test && npm run build
```

Copy the built `dist/` folder to `plugins/snapshot/dist/`.

## Browser test

`npm run test:browser` compares snapshots with Chrome's own screenshots. It is set up for Chrome on macOS and needs LearnHarness's compiled `chunks/*.css`, `media/` and `fonts/` in `.reference/app-static/`.

## License

AGPL-3.0-only. The CSS URL reader in `src/css.ts` is adapted from LearnHarness Drawing Pad, under the same license.
