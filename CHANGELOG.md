# Changelog

## 0.4.0

- Changed the default keyboard shortcuts to a comfortable left-hand cluster: `Alt+Q` to get a cue, `Alt+W` (or `` ` `` / `"`) to show or hide cues, and `Esc` to clear.
- Made subtle mode (`dot`, now default) and hidden mode (`peek`) much quieter: tiny 4px low-contrast dots without halos, plain faint inline dropdown hints without pills, a 5px corner loading speck instead of a toast pill, and page-luminance dark-mode detection.
- Fixed Gemini 2.5 `thinkingBudget` support (avoiding HTTP 400 when selecting 2.5 models) and hardened transient 503/timeout recovery with spaced retries plus automatic same-provider Gemini overload fallback to `gemini-2.5-flash` during live quiz requests.
- Refined the Settings page: recessed provider switcher, API key Show/Hide toggle, live shortcut display with a direct link to browser shortcut settings, unsaved-change badge, Enter-to-save form handling, and study history count with clear confirmation.

## 0.3.0

- Rebranded Cue and added a public, key-free sample with a Moodle-style practice quiz.
- Simplified provider setup. Model discovery and an actual generation test are separate actions. Custom endpoints accept a base URL with or without `/v1`.
- Groq defaults to GPT-OSS 20B with low reasoning. Gemini defaults to Gemini 4 Hydrogen with low thinking.
- Made explanations easier to read and attached dropdown cues to their matching fields. Cleared results stay cleared if a request is still running.
- Restricted key storage to trusted extension contexts. New history entries contain question and answer text without page URLs.
- Added a reproducible file list for release packaging and Node checks for provider requests.
