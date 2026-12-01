# Cue · Moodle practice quiz extension

[![Cue shows why 11 and 17 are prime in a practice quiz](media/cue-preview.png)](https://lucian-adrian.github.io/cue/)

Cue helps you check your work on Moodle practice quizzes and study pages. Try a question, get a suggestion and a short explanation, then export useful answers to Anki.

**[Download for Chrome or Brave](https://github.com/Lucian-Adrian/cue/releases/latest)** · **[Try a sample without an API key](https://lucian-adrian.github.io/cue/)** · **[Open the practice quiz](https://lucian-adrian.github.io/cue/demo.html)**

## Install

1. Download `cue-v*.zip` from [Releases](https://github.com/Lucian-Adrian/cue/releases/latest) and unzip it.
2. Open `chrome://extensions` or `brave://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder that contains `manifest.json`.
4. In **Cue Settings**, choose a provider, enter your key if required, and click **Test model**, then **Save settings**.
5. Open the [practice quiz](https://lucian-adrian.github.io/cue/demo.html) and click Cue in the toolbar or press <kbd>Alt+Q</kbd>.

## Choose a provider

| Provider | Setup |
| --- | --- |
| Groq | Get a [Groq API key](https://console.groq.com/keys). Cue defaults to `openai/gpt-oss-20b` with low reasoning for text questions. |
| Gemini | Get a [Google AI Studio key](https://aistudio.google.com/apikey). Cue defaults to `gemini-4-hydrogen` with **Low** thinking. Model access depends on your key. Use **Load models** to see your catalog. |
| Custom | Enter the base URL for CLIProxyAPI, Ollama, or an OpenAI-compatible endpoint. Add its client key if required. Use **Load models** to find a model ID, then test your selection. |

Cue supports Moodle multiple choice, multiple answers, and dropdowns. Highlight a question on any normal web page to review just that selection. Choose **Reveal when ready** in Settings to hide the next cue until you press <kbd>Alt+W</kbd> (or <kbd>&quot;</kbd>). Press <kbd>Esc</kbd> to clear it. **Export to Anki** in Settings downloads your recent study cues as a two-column TSV.

## Privacy

Cue reads the active page when you click the toolbar button or use its shortcut. Study text and a question image, when available and supported by the model, go to your selected provider. API keys and up to 200 study entries are stored in local extension storage. Cue has zero telemetry and runs without a Cue server. Use it for practice or wherever AI assistance is permitted.

[Read the privacy policy](https://lucian-adrian.github.io/cue/privacy.html).

## Troubleshooting

- **Shortcut does nothing.** Check `chrome://extensions/shortcuts` or `brave://extensions/shortcuts`. Browser settings and some protected pages block extension scripts.
- **The model is unavailable.** Click **Load models**, check your model ID and account access, and try **Test model** again.
- **Local copy of the quiz.** For a `file://` URL, turn on **Allow access to file URLs** in Cue’s extension details. The hosted quiz works without that setting.

## Contributing

Cue uses plain JavaScript and Manifest V3 with no build step. See [AGENTS.md](AGENTS.md) for the file map, smoke test, and release checklist. For a bug, include browser and provider model, plus reproduction steps using a sample question. Keep keys and private course material out of the report.

If Cue helps you study, [give it a star](https://github.com/Lucian-Adrian/cue) or share the [sample quiz](https://lucian-adrian.github.io/cue/) with a classmate.

[MIT license](LICENSE) · [Security reporting](SECURITY.md)
