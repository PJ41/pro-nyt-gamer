# Pro NYT Gamer

A lightweight Chrome extension for a couple of New York Times games.

It adds small, focused helpers without trying to redesign the games:

- **Pips**: shows a compact pip inventory beside the tray.
- **Connections**: adds a color planner for grouping words and submitting sets.
- **Quick toggles**: turn features on/off from the extension popup.

## Philosophy

Simple tools, minimal UI, and fast feedback while playing.

## Project Structure

- `manifest.json` — extension manifest and script wiring
- `scripts/main.js` — shared utilities and settings access
- `scripts/pips.js` — Pips helper logic
- `scripts/connections.js` — Connections planner logic
- `popup/` — quick feature toggle UI
- `options/` — full settings page
- `styles/` — extension icons/assets

## Install (Local / Developer Mode)

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this folder (`pro-nyt-gamer`)

## Usage

- Open NYT Pips or Connections.
- Click the extension icon to open **Quick Features**.
- Toggle features as needed.
- If you change game-level toggles, reload the game tab.

## Notes

- Settings are stored with `chrome.storage.sync`.
- Connections sub-features only apply when Connections is enabled.

