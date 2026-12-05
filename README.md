# Stagehand

A Windows desktop app for making window-animation videos. Your footage pops onto a fake desktop in animated windows, one cursor moves and drags them around, the camera pushes in and out, and the result renders to MP4.

Built with Electron, React and TypeScript.

> **Status: Phase 4 of 6.** Animated windows, one cursor that moves and drags them, camera keyframes, a multi-track timeline, camera effects, a dressed desktop (taskbar, icons, image or video wallpaper, timed setting changes), blade/slip/retime tools with in/out flags, and MP4 render all work. See the roadmap below.

## Install

Download `Stagehand-Setup-x.y.z.exe` from the [latest release](../../releases/latest) (or from the newest run under **Actions → Build Windows installer → Artifacts**) and run it. It adds **Stagehand** to the Start menu and the desktop, with its own icon. `.stagehand` project files open in Stagehand when double-clicked.

Windows may show a SmartScreen warning because the installer isn't code-signed: click **More info → Run anyway**.

## Develop

Needs Node.js 20 or newer.

```
npm install
npm run dev        # live-reloading app
npm test           # unit tests
npm run dist       # build release/Stagehand-Setup-x.y.z.exe (on Windows)
```

To publish a release, bump `version` in `package.json`, then push a tag: `git tag v0.2.0 && git push --tags`. GitHub Actions builds the installer and attaches it to a GitHub Release.

`npm run icon` redraws the icon in `build/` (needs Python with Pillow).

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
5. Audio and text: voice over, text-to-speech, subtitles
6. Polish: guided tour, shortcuts panel, auto-update
