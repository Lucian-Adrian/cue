# Changelog

## Unreleased

- Retry one temporary connection or provider failure without switching models or sending study material to another service.

## 0.3.0

- Rebranded Cue and added a public, key-free sample with a Moodle-style practice quiz.
- Simplified provider setup. Model discovery and an actual generation test are separate actions. Custom endpoints accept a base URL with or without `/v1`.
- Groq defaults to GPT-OSS 20B with low reasoning. Gemini defaults to Gemini 4 Hydrogen with low thinking.
- Made explanations easier to read and attached dropdown cues to their matching fields. Cleared results stay cleared if a request is still running.
- Restricted key storage to trusted extension contexts. New history entries contain question and answer text without page URLs.
- Added a reproducible file list for release packaging and Node checks for provider requests.
