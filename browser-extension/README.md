# Void Meeting Companion

A browser extension that turns the live captions of a Google Meet call into a speaker-labelled meeting note in the Void desktop app.

- Reads the captions Meet already shows you. It records no audio.
- Sends text to Void over `127.0.0.1` only. No server, no account.
- Needs Void running. The note lands in Meetings when the call ends.

## Install (development)

1. Open `chrome://extensions` (or `edge://extensions`) and turn on Developer mode.
2. Choose **Load unpacked** and select this `browser-extension` folder.
3. In Void, open **Integrations > Browser** and copy the pairing code.
4. Click the extension icon and paste the code.
5. Join a Meet call. A small badge appears while notes are being taken. Captions are turned on for you.

If a call ends while Void is closed, the meeting is kept in the extension. Open the popup and choose **Send to Void**.

## Known limits

- **Google Meet only.** Teams and Zoom on the web are not covered yet.
- **Meet's page is not a public API.** The caption selectors in `content-meet.js` follow Meet's current layout and may break when Meet changes. They have not yet been checked against a live call; if the popup says "No captions yet" while captions are on screen, the selectors need updating.
- **Caption quality is Meet's.** Language, accuracy and speaker names come from Meet's captions.
- **Consent.** Tell participants you are taking notes. Meet shows captions to you only, but the note records what they said.

## Pairing and safety

The pairing code is a long-lived token stored in `~/.void/extension-token`. The bridge accepts only meeting uploads, listens on loopback only, rejects requests whose host is not `127.0.0.1` or `localhost`, and ignores browser pages (only extension origins get CORS access). Use **Reset pairing code** in Void to revoke every paired browser.

## Tests

```
node --test test/segments.test.js
```
