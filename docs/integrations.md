# Integrations

What works today in Void, and what is planned.

## Working

- **Google Calendar and Microsoft Calendar.** Settings > Integrations. Sign in with the provider; Void reads events to detect meetings and fill titles and attendees. Add more than one account, or limit sync to each account's primary calendar. Disconnect from the account row.
- **Apple Calendar (macOS only).** Reads Calendar.app, so iCloud, Google and Exchange calendars appear together.
- **Your own API keys.** Settings > Speech-to-Text and Language Models. Keys stay on the device.
- **Local models.** Whisper and Parakeet for speech; Ollama, LM Studio or any OpenAI-compatible server for language models.
- **Browser extension (Google Meet).** Settings > Integrations > Browser. Sends live captions to Void as a speaker-labelled meeting note. See `browser-extension/README.md`.
- **Firebase accounts.** Optional email/password or Google sign-in for syncing across devices.

## Planned

- **Void Cloud** (hosted transcription and AI), with the **API, MCP server and CLI**. Shown as "coming soon" in the app.
- **Self-hosted meeting bot** that joins Meet, Zoom or Teams from a link.

## Setup notes

Calendar and Google sign-in credentials are read from `.env` (see `.env.example`). The Google sign-in redirect uses `http://127.0.0.1:53682`; change `GOOGLE_AUTH_LOOPBACK_PORT` if it is taken.
