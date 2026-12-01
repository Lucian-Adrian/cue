# Lessons

## 2026-12-01

- Google model metadata responded quickly while Hydrogen generation alternated between success, HTTP 503, and a timeout. Retry transient generation failures once within the extension worker deadline. Keep the selected provider and model.
- Listing models proved authentication but could silently replace a requested model. Discovery now leaves the selection alone, and Test model verifies a real completion.
- A cache indexed only by prompt could show a previous provider’s result after switching. Each invocation now uses the current settings and makes a fresh request.
- Keep live provider catalogs separate from documented defaults. Use private browser storage for personal keys and test profiles.
- Capture store screenshots from the public quiz after a real extension run. This shows the markers and dropdown suggestions with the original quiz controls intact.
