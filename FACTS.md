# Cue

- Plain JavaScript Chrome and Brave extension. The action injects into the active tab on demand.
- Public repository and release package are hosted on GitHub. GitHub Pages serves the public sample and integration quiz.
- The [public privacy policy](https://lucian-adrian.github.io/cue/privacy.html) covers active-tab access, provider requests, and local storage. The Chrome Web Store uses the same extension ZIP as GitHub Releases.
- Groq default: `openai/gpt-oss-20b`, low reasoning. Direct Gemini default: `gemini-4-hydrogen`, low thinking. Custom endpoints need a model ID.
- Generation retries transient provider or connection failures with short backoff. During live Gemini quiz requests, persistent 503/overload errors fall back on the same Gemini API key to `gemini-2.5-flash` (with `thinkingBudget` for 2.5 models and `thinkingLevel` for 3+/4+ models).
- Left-hand shortcuts: `Alt+Q` triggers Cue, `Alt+W` (or `` ` `` / `"`) toggles visibility, and `Esc` clears cues. Default display is quiet subtle markers (`dot`: 4px muted dots, plain faint dropdown text, 5px corner loading speck). Settings displays the live bound shortcut from `chrome.commands.getAll()`.
- Use `node --test` for provider request tests and the [contributor guide](AGENTS.md) for the browser smoke test.
