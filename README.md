# Cue

**Instant AI study cues on any page. One shortcut, zero background cost.**

Press `Alt+Shift+Q` on a practice quiz, flashcard, or reading page to get a small green cue next to the likely answer. Nothing runs in the background until you ask.

![License: MIT](https://img.shields.io/badge/license-MIT-34c38f.svg)
![Manifest V3](https://img.shields.io/badge/manifest-v3-1f6feb.svg)
![Zero Dependencies](https://img.shields.io/badge/dependencies-0-34c38f.svg)
![Chrome & Brave](https://img.shields.io/badge/browser-Chrome%20%7C%20Brave-orange.svg)

## Why Cue

| | Cue | Typical polling extension |
|---|---|---|
| Idle CPU / RAM | **0%** (injects on demand only) | Polls every tab on a timer |
| Permissions | `activeTab` + narrow API hosts | `<all_urls>` |
| Build step | **None** — load the folder directly | Webpack / bundlers |
| Code size | ~35 KB total (including icons), readable in 5 minutes | Hundreds of KB to MB |
| Manifest | Native MV3 (Chrome & Brave) | Often MV2 or mixed |
| Providers | Groq, Gemini, any OpenAI-compatible API | Usually locked to one |
| Page safety | `textContent` only, no `innerHTML` | Varies |

### Built for studying
- **Structured & general pages**: parses multi-question Moodle practice quizzes (`.que` / `.qtext` / `.ablock`), multiple choice, multi-select, `<select>` dropdowns, KaTeX/MathJax math, and question images, and works on any highlighted text on any web page.
- **Attempt-first (peek) mode**: fetch the cue hidden, try the question yourself, then press `"` to reveal.
- **Anki export**: automatically keeps your last 200 study cues locally and exports them as `cue-anki.tsv` in one click.

## Install in 30 seconds

1. Clone or download this repo:
   ```bash
   git clone https://github.com/Lucian-Adrian/cue.git
   ```
2. Open `chrome://extensions` (or `brave://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the `cue` folder.
4. The options page opens on first run. Paste an API key, click **Test connection**, then press `Alt+Shift+Q` on any page.

## Providers

- **Groq (free tier, fastest start)**: get a free key at [console.groq.com/keys](https://console.groq.com/keys), paste `gsk_…`, and use `openai/gpt-oss-20b` (or click **Test connection** to load all available models).
- **Gemini (vision + reasoning)**: get a key in [Google AI Studio](https://aistudio.google.com/apikey), paste `AIza…`, and pick your preferred model from the loaded list.
- **Custom OpenAI-compatible**: works with local Ollama (`http://localhost:11434`), local proxies (`http://localhost:8317`), or any remote HTTPS OpenAI-compatible endpoint (requests host permission on demand).

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Alt+Shift+Q` | Get a cue for the page (or just your highlighted selection) |
| `"` | Hide or show cues (also reveals in attempt-first peek mode) |
| `Esc` | Clear all cues from the page |

You can rebind `Alt+Shift+Q` anytime at `chrome://extensions/shortcuts`.

## Privacy & security

- API keys stay in `chrome.storage.local` on your device only.
- Page text (and a cropped question image when present) is sent **only** to the provider you configured, and **only** when you press the shortcut.
- Zero telemetry, zero analytics, zero Cue servers.
- Renders into pages strictly via `textContent` (no `innerHTML`).
- Use Cue only where AI assistance is permitted; you are responsible for following your institution's rules.

## Troubleshooting

- **Testing `demo.html` locally**: enable **Allow access to file URLs** on Cue's extension details page.
- **`429` rate limit**: wait a few seconds or switch providers/models in Settings.
- **Custom remote URL fails to fetch**: click **Test connection** or **Save** in Settings so Chrome can grant host permission for that origin.

## License

[MIT](LICENSE)
