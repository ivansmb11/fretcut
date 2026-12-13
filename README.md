<p align="center"><img src="icon.svg" width="78" alt="Fretcut"></p>

# Fretcut

[![License MIT](https://img.shields.io/badge/license-MIT-ff966d)](LICENSE)
[![macOS 14+](https://img.shields.io/badge/macOS-14%2B-22232b)](https://github.com/ivansmb11/fretcut/releases/latest)
![Apple Silicon and Intel](https://img.shields.io/badge/Apple%20Silicon%20%2B%20Intel-universal-b9a5ff)

Turn guitar and bass riffs into vertical videos. Fretcut animates a fretboard in perspective, lights the strings on each attack and synchronizes the tablature with the sound. The editor is in Spanish. Editing and rendering run locally.

**[Download for Mac](https://github.com/ivansmb11/fretcut/releases/latest/download/Fretcut.dmg)** · [Portable HTML](https://github.com/ivansmb11/fretcut/releases/latest/download/Fretcut.html) · [All releases](https://github.com/ivansmb11/fretcut/releases)

## Open the studio

On macOS 14 or later, open the disk image, drag Fretcut to Applications and open the app. This community build has an ad hoc signature and has not been notarized by Apple. macOS may block the downloaded app. You can build it locally from source or use the portable editor in a current desktop browser.

**Mis proyectos** opens when you start Fretcut. Choose **Nuevo proyecto** to set the instrument, tempo and length, **Abrir** to import a local project, or **Crear con IA** in the desktop app. Click a recent project to resume editing. Search by title or artist.

In the editor, **Proyectos** takes you back to the library. The Mac **Archivo** menu includes these shortcuts.

| Shortcut | Action |
| --- | --- |
| ⌘W or ⌘L | Close the song and return to the library |
| ⌘N | Create a new project |
| ⌘O | Open a project file |
| ⌘S | Save a separate project file |
| ⌘I | Create with an assistant |

**Inspiración** includes original starter tracks. Try **Luz de cobre**, the eight-bar guitar demo. Press Space to play it, drag the playhead to a bend and try switching between **Seguir notas** and **General**.

| Panel | What you can do |
| --- | --- |
| Instrumentos | Pick a cherry or seafoam electric guitar, or one of three four-string basses. |
| Video | Set credits, background, camera movement, opening shot and tablature. |
| Audio | Adjust tempo and accompaniment or align your own audio file with the timeline. |
| Notas | Edit string, fret, sustain, bend, release and vibrato. Import text tablature or a MIDI track. |
| Pedales | Blend drive, chorus, delay and reverb into the synthesized instrument. |

The local library automatically saves edits and attached recordings in IndexedDB. Local copies are specific to the app or browser profile. Clearing its site data can erase them. **Guardar** exports a separate editable JSON file. Keep the audio alongside that file when transferring it to a different computer. Reattach it after importing the JSON. Removing a library item leaves your exported files untouched. MIDI import quantizes notes to sixteenth notes. Automatic pitch detection works best with isolated, single-note lines.

Choose **Exportar video → Crear video** for a vertical 9∶16 clip in 1080 × 1920 or 720 × 1280 at a target of 30 fps. Preview the result and save it. The preferred encoder produces H.264 and AAC in MP4. If unavailable, the editor records in real time in a format supported by the browser, which may be WebM. Keep the window visible during real-time recording. Select **Sin sonido** to add a soundtrack in the social app.

## Optional assistants on Mac

### ChatGPT

Install a recent [Codex CLI](https://developers.openai.com/codex/cli/) with support for [non-interactive execution](https://developers.openai.com/codex/noninteractive/). The integration was developed with Codex 0.177.3. Fretcut checks standard Homebrew and user binary directories and the Codex desktop package.

1. Click **Crear con IA → ChatGPT**. Fretcut checks the current Codex login. **ChatGPT conectado con Codex** means Codex reports an active ChatGPT sign-in.
2. If signed out, use **Conectar ChatGPT** to complete the official [browser sign-in](https://developers.openai.com/codex/auth/). Codex manages its own credentials and refreshes the session. Fretcut does not ask you to paste a token.
3. Describe a riff and choose **Generar arreglo**. Codex runs in the background from an isolated temporary directory, with the prompt on standard input and a JSON schema for the response. No Terminal window opens. You can cancel the request.
4. Review the result and choose **Abrir como proyecto nuevo**. The original song stays in your library.

### Claude Code

Sign in to [Claude Code](https://code.claude.com/docs/en/overview). Choose **Crear con IA → Claude Code** and enter a description. Review the request and tool permissions in Terminal. Claude can return a draft through the local MCP tool `create_riff`. Close the Terminal session when done.

Both integrations send your description to the selected CLI. Fretcut does not attach your current song or audio. Provider terms, account limits and usage charges apply. The browser edition is offline and has no CLI integration.

## Build and test

Use Node.js 20+ with no dependency installation. Open `index.html` directly or use `npm start` to serve the editor on localhost.

```sh
npm test
npm run build
```

The build writes a self-contained `Fretcut.html`. To package a custom project, run `node build.js my.riff.json my-video.html`.

For the universal macOS application, install Xcode Command Line Tools and run the following on a Mac.

```sh
npm run dmg
node mac/test.js
```

The build creates `dist/Fretcut.app` and `dist/Fretcut.dmg`. The MCP smoke test sends local JSON-RPC messages without contacting a provider.

## License

The [MIT License](LICENSE) covers Fretcut's original code and demo. [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) retains its [MIT notice](vendor/mp4-muxer-LICENSE.txt). [Inter](https://github.com/rsms/inter) retains its [SIL Open Font License](vendor/inter-LICENSE.txt). Use music, tabs and recordings you have permission to publish.
