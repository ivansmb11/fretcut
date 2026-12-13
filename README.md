<p align="center"><img src="icon.svg" width="78" alt="Fretcut"></p>

# Fretcut

[![License MIT](https://img.shields.io/badge/license-MIT-ff966d)](LICENSE)
[![macOS 14+](https://img.shields.io/badge/macOS-14%2B-22232b)](https://github.com/ivansmb11/fretcut/releases/latest)
![Apple Silicon and Intel](https://img.shields.io/badge/Apple%20Silicon%20%2B%20Intel-universal-b9a5ff)

Turn guitar and bass riffs into vertical videos. Fretcut animates a fretboard in perspective, lights the strings on each attack and synchronizes the tablature with the sound. The editor is in Spanish. Editing and rendering run locally.

**[Download for Mac](https://github.com/ivansmb11/fretcut/releases/latest/download/Fretcut.dmg)** · [Portable HTML](https://github.com/ivansmb11/fretcut/releases/latest/download/Fretcut.html) · [All releases](https://github.com/ivansmb11/fretcut/releases)

## Open the studio

On macOS 14 or later, open the disk image, drag Fretcut to Applications and open the app. This community build has an ad hoc signature and has not been notarized by Apple. macOS may block the downloaded app. You can build it locally from source or use the portable editor in a current desktop browser.

Try **Luz de cobre**, the original eight-bar demo. Press Space to play it, drag the playhead to a bend and try switching between **Seguir notas** and **General**.

| Panel | What you can do |
| --- | --- |
| Instrumentos | Pick a cherry or seafoam electric guitar, or one of three four-string basses. |
| Video | Set credits, background, camera movement, opening shot and tablature. |
| Audio | Adjust tempo and accompaniment or align your own audio file with the timeline. |
| Notas | Edit string, fret, sustain, bend, release and vibrato. Import text tablature or a MIDI track. |
| Pedales | Blend drive, chorus, delay and reverb into the synthesized instrument. |

Use **Guardar** to save an editable project. Reattach external audio when you reopen a project. The JSON stores timing and the file name, not a copy of the recording. MIDI import quantizes notes to sixteenth notes. Automatic pitch detection works best with isolated, single-note lines.

Choose **Exportar video → Crear video** for a vertical 9∶16 clip in 1080 × 1920 or 720 × 1280 at a target of 30 fps. Preview the result and save it. The preferred encoder produces H.264 and AAC in MP4. If unavailable, the editor records in real time in a format supported by the browser, which may be WebM. Keep the window visible during real-time recording. Select **Sin sonido** to add a soundtrack in the social app.

## Optional assistants on Mac

Install either [Codex CLI](https://developers.openai.com/codex/cli/) or [Claude Code](https://code.claude.com/docs/en/overview) and sign in with an eligible account in the CLI. Fretcut checks `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` and `~/.npm-global/bin`. Provider terms, account limits and usage charges apply.

1. Save the current project. Click **Crear con IA**, choose ChatGPT through Codex or Claude Code and describe your arrangement.
2. The app opens a separate Terminal session in a temporary folder. Review the request and tool permissions there. The CLI sends the description to the selected provider using its own authentication.
3. The session has a local [MCP](https://modelcontextprotocol.io/) tool named `create_riff`. When the assistant calls it, Fretcut validates the returned notes, timing and effects. Review the draft and click **Abrir arreglo en el editor** to replace the current project.

The desktop app does not collect account passwords, API keys or login tokens. The bridge shares the entered prompt with the CLI. It does not attach the current recording. Close the Terminal session when done. Assistant integration is optional and unavailable in the portable HTML.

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
