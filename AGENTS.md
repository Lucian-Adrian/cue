# Cue contributor guide

Cue is a Manifest V3 extension for Moodle practice quizzes and general study pages. It has no runtime dependencies or build step.

## Code map

| File | Responsibility |
| --- | --- |
| `manifest.json` | Browser entry points, permissions, shortcuts, version |
| `background.js` | Toolbar action, provider calls, local history |
| `providers.js` | Provider defaults, model discovery, requests, response parsing |
| `content.js` | Question extraction, optional image crop, cues, shortcuts |
| `options.html`, `options.js` | Local provider and display settings, standalone model test, Anki export |
| `index.html`, `sample.js`, `demo.html` | Public sample and the Moodle-style integration fixture |
| `styles.css`, `icons/`, `media/` | Shared styles, extension icons, preview image |

Provider keys belong in browser storage. Keep private URLs, keys, fetched study content, and local browser profiles out of Git. Keep page access on demand via `activeTab` and render model output as text.

## Check a change

Run `node --test` and load the repository unpacked in Chromium. Open the hosted practice quiz or your local copy with file access enabled. Use the toolbar button or `Alt+Q`. Expect markers for **Na**, **11**, and **17**, and dropdown cues for **O(log n)** and **404**. The quiz controls should keep their original values. Test **Reveal when ready** with `Alt+W` (or `"`) and clear with Escape.

For a release, bump the manifest version and package only the extension files, license, demo and PNG icons. Run `bash release.sh` to produce a ZIP and SHA-256 file. Check the ZIP has `manifest.json` at its root, then attach both files to the corresponding GitHub release.
