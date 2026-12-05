# Stagehand

A Windows desktop app for making window-animation videos. Your footage pops onto a fake desktop in animated windows, one cursor moves and drags them around, the camera pushes in and out, and the result renders to MP4.

Built with Electron, React and TypeScript.

> **Status: all six planned phases are built (v0.9.0).** It hasn't had much real-world use on Windows yet, so expect rough edges. Press `?` in the app for shortcuts and to replay the tour.

## Install

Download `Stagehand-Setup-x.y.z.exe` from the [latest release](../../releases/latest) (or from the newest run under **Actions → Build Windows installer → Artifacts**) and run it. It adds **Stagehand** to the Start menu and the desktop, with its own icon. `.stagehand` project files open in Stagehand when double-clicked.

Windows may show a SmartScreen warning because the installer isn't code-signed: click **More info → Run anyway**.

## On iPhone (web app)

The same editor runs in Safari as a web app with a phone layout: the stage on top, a compact timeline below, and **Media** and **Edit** panels that slide up. Videos render to MP4 on the phone itself, and **Save video** puts them in Photos or Files. Voice over and subtitles work; **Speak** is desktop-only (it uses Windows' voices).

To get it on your phone, host the `dist-web` folder on any HTTPS host. For example, with Cloudflare Pages (free):

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**, pick this repo.
2. Build command: `npm run build:web` · Output directory: `dist-web` · add the environment variable `ELECTRON_SKIP_BINARY_DOWNLOAD` = `1`.
3. Open the site in Safari, tap **Share → Add to Home Screen**.

Every push to `main` then updates the phone app. Media you import on the phone stays in that browser's storage; a `.stagehand` project opened on another device needs its media imported again.

## Develop

Needs Node.js 20 or newer.

```
npm install
npm run dev        # live-reloading app
npm test           # unit tests
npm run dist       # build release/Stagehand-Setup-x.y.z.exe (on Windows)
npm run build:web  # build the phone/web version into dist-web/
npx vite           # then open /tests/web/selftest.html to test in-browser MP4 export
```

To publish a release, bump `version` in `package.json`, then push a tag: `git tag v0.2.0 && git push --tags`. GitHub Actions builds the installer and attaches it to a GitHub Release.

`npm run icon` redraws the icon in `build/` (needs Python with Pillow).

## Voice over, speech and subtitles

- **Voice over** records from your microphone, starting at the playhead while the video plays (muted, so it stays out of the recording). Recordings are saved in `Documents\Stagehand\Recordings`.
- **Speak** turns typed text into speech with the voices built into Windows (offline) and can add matching subtitles. Files go to `Documents\Stagehand\Speech`.
- **Subtitles** can be typed in, imported from or exported to `.srt`, and are burned into the render.

## Keys

| Key | Action |
| --- | --- |
| `Ctrl+N` / `Ctrl+O` | New / open project |
| `Ctrl+S` / `Ctrl+Shift+S` | Save / save as |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+I` | Import media |
| `Space` | Play / pause |
| `←` `→` (Shift: 1 s) | Step a frame |
| `Home` / `End` | Jump to start / end |
| `V` `B` `Y` `R` | Select, blade, slip, retime tools |
| `I` / `O` / `Alt+X` | Set in flag / out flag / clear flags |
| `Delete` | Delete the selection |
| `?` | Shortcuts and tour |
| Alt while dragging | Don't snap |
| Ctrl+scroll on the timeline | Zoom the timeline |

## Where things are

| Path | What's in it |
| --- | --- |
| `electron/main.ts` | The app window, file dialogs, autosave file |
| `electron/preload.ts` | The safe bridge the UI uses to reach files |
| `src/App.tsx` | Editor shell: project state, undo, save/open/autosave, shortcuts |
| `src/state/project.ts` | The project file format and defaults |
| `src/state/history.ts` | Undo/redo |
| `src/components/` | Top bar, media pool, stage, inspector, timeline |
| `tools/make_icon.py` | Draws the app icon |
| `.github/workflows/build.yml` | Tests, builds the Windows installer, publishes releases on tags |

## Roadmap

0. Installable skeleton ✔
1. MVP: media pool, animated windows, cursor moves and drags, camera keyframes, timeline editing, MP4 render ✔
2. Camera effects: depth of field, shake, lens, motion blur ✔
3. Desktop dressing: taskbar, desktop icons, video wallpaper, setting changes ✔
4. Pro timeline tools: blade, slip, retime, in/out flags ✔
5. Audio and text: voice over, text-to-speech, subtitles ✔
6. Polish: guided tour, shortcuts panel, resizable timeline ✔ (auto-update is left out while the repo is private: the app couldn't reach private releases without a token)
