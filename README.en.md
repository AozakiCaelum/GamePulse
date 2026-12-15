# GamePulse · 게임펄스

[한국어 안내](README.ko.md) · [Privacy](PRIVACY.md) · [Release notes](CHANGELOG.md)

GamePulse brings redeem codes, livestreams, update dates and limited-time banners into one Chrome popup. Mark a code as used, switch regions or hide a game without creating a GamePulse account. The web preview has separate local state. Only the extension supports optional HoYoLAB check-in.

**2.4.0 RC3 · experimental** — bundled data is a snapshot from 15 December 2026 (Korea). Times may be estimates. A missing banner means it has not been verified. Check the publisher before relying on a deadline.

### Try the extension

1. Download the source ZIP from GitHub and extract it.
2. Open `chrome://extensions` in Chrome 116 or later and enable Developer mode.
3. Select **Load unpacked** and choose the **extension** folder containing manifest.json.
4. Pin GamePulse and choose your language, games and region. Leave account linking off for a read-only trial.

### Coverage

Honkai Impact 3rd, Genshin Impact, Honkai Star Rail, Wuthering Waves, Zenless Zone Zero, Arknights Endfield, Neverness to Everness, Azur Promilia, Petit Planet and Silver Palace. Coverage varies by game and region. The interface supports Korean, English, Japanese and Simplified Chinese.

### Development

With Node.js 22+ and npm, run `npm run verify` from the repository root. This rebuilds public JSON and the static web preview before running the core tests. Open the generated preview HTML locally. No collector dependencies are required for this path.

| Directory | Responsibility |
| --- | --- |
| data | Reviewed inputs, source links and revision metadata |
| producer | Optional collectors and merge logic |
| extension/src | Manifest V3 worker, popup, parsing and local state |
| extension/public | Bundled snapshot with content hashes |
| web | Standalone preview |
| tests | Regression tests including simulated browser behavior |

For collector tests run `npm run setup` then `npm run verify:all`. The legacy upgrade test requires a private 2.3.1 archive and skips when absent. Live check-in and production deployment require separate verification.

See [Contributing](CONTRIBUTING.md), [Security](SECURITY.md) and [third-party notices](NOTICE.md). Independent fan project. No publisher affiliation.
