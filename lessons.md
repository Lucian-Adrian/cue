# Lessons

## 2026-12-01

- Google model metadata responded quickly while Hydrogen generation alternated between success, HTTP 503, and a timeout. Retry transient generation failures once within the extension worker deadline. Keep the selected provider and model.
- Listing models proved authentication but could silently replace a requested model. Discovery now leaves the selection alone, and Test model verifies a real completion.
- A cache indexed only by prompt could show a previous provider’s result after switching. Each invocation now uses the current settings and makes a fresh request.
- Keep live provider catalogs separate from documented defaults. Use private browser storage for personal keys and test profiles.
- Capture store screenshots from the public quiz after a real extension run. This shows the markers and dropdown suggestions with the original quiz controls intact.
- Changing `suggested_key` in `manifest.json` updates fresh installs, while existing Chromium/Brave profiles keep their stored `extensions.commands` binding until updated in `chrome://extensions/shortcuts`. Read `chrome.commands.getAll()` in Settings so the UI always reflects the real active binding.
- Anchoring option dots to `input` bounding boxes aligns them optically with radios and checkboxes; appending multi-`.qtext` explanations to `.que` avoids inserting notes between sub-prompts.
- `gemini-4-hydrogen` can return sustained HTTP 503 waves during high demand, and Gemini 2.5 models reject `thinkingLevel` with HTTP 400 (they require `thinkingBudget`). Use spaced retries plus live same-provider `gemini-2.5-flash` overload rescue, and map `thinkingConfig` by Gemini generation.
- Brave `--force-dark-mode` triggers `prefers-color-scheme: dark` even on light pages, turning dark-styled badges into high-contrast blocks. Detect actual page luminance (`isDarkPage()`) and use borderless low-opacity hints for subtle mode.
