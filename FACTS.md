# Cue

- Plain JavaScript Chrome and Brave extension. The action injects into the active tab on demand.
- Public repository and release package are hosted on GitHub. GitHub Pages serves the public sample and integration quiz.
- The [public privacy policy](https://lucian-adrian.github.io/cue/privacy.html) covers active-tab access, provider requests, and local storage. The Chrome Web Store uses the same extension ZIP as GitHub Releases.
- Groq default: `openai/gpt-oss-20b`, low reasoning. Direct Gemini default: `gemini-4-hydrogen`, low thinking. Custom endpoints need a model ID.
- Generation retries one temporary provider or connection failure against the same endpoint. Each attempt has a 13-second timeout.
- Use `node --test` for provider request tests and the [contributor guide](AGENTS.md) for the browser smoke test.
