# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Void ships as an Electron desktop app (Windows first; macOS and Linux supported by the codebase) built with web technologies: React 19, Tailwind v4, shadcn/ui. Its design language is the web's, not a native OS's.

## Users
Knowledge workers in back-to-back meetings who want hands-free capture: notes, summaries and action items, plus quick voice dictation into any app. They open Void mostly to review, search and edit past meetings and notes.

## Product Purpose
Void turns spoken words into usable text: dictation into any app, and meetings captured as transcripts, summaries and notes. Success is a user who walks out of a meeting with accurate notes and action items without having taken them.

## Positioning
A self-hosted meeting bot that joins Meet, Zoom or Teams from a link, records, and returns transcript, summary and notes, inside an app that is free, runs on the user's own keys or local models, and has no lock-in. Planned: the bot is not built yet. Neighbouring tools are hosted and subscription-gated; Void's claim is that capture and keys stay under the user's control.

## Operating Context
- Used alongside video calls and calendar events: meetings are detected from Google and Microsoft calendars, or recorded from system audio.
- Dictation is triggered by a global hotkey and a small floating pill over whatever app the user is working in.
- Day to day the user is in the control panel reviewing notes, transcripts and chat over past meetings.
- Speech runs locally (whisper.cpp, Parakeet) or through the user's own API key; AI notes run on a provider key or a local model (Ollama, LM Studio).
- Firebase accounts (email/password, Google) sync notes, transcripts and settings across devices. Signing in is optional.

## Capabilities and Constraints
- Keep all current features, screens and navigation; only the look and feel change.
- Keep OpenWhispr's MIT copyright notice (LICENSE) and show open-source licenses in the app.
- Void Cloud (hosted transcription/AI) is "coming soon"; the free app runs on the user's own keys or local models. API keys stay on the device.
- Plans & Billing: free app, paid cloud later.
- Support contact: andrew009garfield@gmail.com.
- Undecided: final product voice and copy tone; whether light and dark themes both ship as first-class (both currently work).

## Brand Commitments
Logo: paper-cut concentric rings with a sound waveform, cream (#e0ddd2), deep navy (#1f1d33), violet. Files in `src/assets/icon*.png` and `icon.ico`.

## Evidence on Hand
- A running app with the screens above; screenshots in `screenshots/`.
- Brand artwork (the files listed under Brand Commitments).
- Absent, and not to be invented: customers, testimonials, usage numbers, benchmarks, prices for Void Cloud, and any meeting-bot demonstration.

## Product Principles
1. The user's keys, models and data stay theirs; never imply lock-in.
2. The meeting bot is the difference; the product must read as a meeting tool first, a dictation tool second.
3. Reviewing past work is the daily task; make notes and transcripts fast to find, read and edit.
4. Claim only what ships: planned features are labelled planned, Void Cloud is labelled coming soon.
5. Credit upstream work visibly and keep the licence notices intact.

## Accessibility & Inclusion
WCAG AA: keyboard navigation, visible focus, sufficient contrast.
