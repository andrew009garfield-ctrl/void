# Void — Product

## Platform
Desktop app (Electron, Windows first; macOS and Linux supported by the codebase). Web technologies: React 19, Tailwind v4, shadcn/ui.

## Primary user
Knowledge workers in back-to-back meetings who want hands-free capture: notes, summaries and action items, plus quick voice dictation into any app. They open Void mostly to review, search and edit past meetings and notes.

## What Void makes possible
- Voice dictation into any app, local (whisper.cpp, Parakeet) or via the user's own API key.
- Meeting capture: system-audio recording, calendar-aware detection, transcripts, AI notes.
- Planned differentiator: a self-hosted meeting bot that joins Meet, Zoom or Teams from a link, records, and returns transcript, summary and notes.
- Bring your own key or local model (Ollama, LM Studio). No lock-in.
- Firebase accounts (email/password, Google) sync notes, transcripts and settings across devices; Google and Microsoft calendars connect to detect meetings. Signing in is optional.

## Constraints to preserve
- Keep all current features, screens and navigation; only the look and feel change.
- Keep OpenWhispr's MIT copyright notice (LICENSE) and show open-source licenses in the app.
- Accessible: WCAG AA (keyboard navigation, visible focus, contrast).
- Void Cloud (hosted transcription/AI) is "coming soon"; the free app runs on the user's own keys or local models. API keys stay on the device.

## Brand assets
Logo: paper-cut concentric rings with a sound waveform, cream (#e0ddd2), deep navy (#1f1d33), violet. Files in src/assets/icon*.png / icon.ico.

## Open decisions
- Light/dark theme requirements (not yet confirmed).
- Final product voice and copy tone.
