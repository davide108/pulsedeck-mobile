# PulseDeck Mobile

> Dark-first, lightweight music player for Android (with iOS support prepared) — mobile companion to [PulseDeck](https://github.com/davide108/pulsedeck).

Focused on everyday mobile listening without the desktop DJ Booth or Party Mode server: fast local library scanning, **Liked Songs**, playlists, comma-aware multi-artist grouping, synced **LRCLIB** lyrics, and background playback with lock-screen controls.

---

## Features

- **Device Music Scanner (`expo-media-library`) & File Import (`expo-document-picker`)**: Scan Android audio folders via MediaStore or pick `.mp3`, `.flac`, `.m4a`, `.wav`, `.ogg`, `.opus` files directly into local storage.
- **SQLite Library (`expo-sqlite`)**: Persistent track index, play counts, Liked Songs timestamps, playlists, and cached lyrics in WAL mode.
- **Native Background Audio (`expo-audio`)**: Continuous screen-off playback and lock-screen media metadata controls.
- **Liked Songs & Custom Playlists**: Instant heart toggle synchronized across rows, Mini Player, and Now Playing view, plus custom playlist creation and management.
- **Multi-Artist Splitting**: Properly indexes comma-separated collaborations (including names ending in digits like `D12, 50 Cent` or `Maroon 5` while protecting `Tyler, The Creator` and `10,000 Maniacs`).
- **Synced Lyrics (LRCLIB)**: Automatic `.lrc` lookup, line highlighting, tap-a-line-to-seek, timing offset nudge (`±0.25s`), and offline cache.
- **Customizable Dark Glass Theme**: 5 accent presets (`Pulse Indigo`, `Neon Rose`, `Club Emerald`, `Amber Glow`, `Electric Violet`).

---

## Tech Stack

- **Framework:** React Native + Expo (SDK 58) · Strict TypeScript
- **State:** Zustand
- **Audio & Storage:** `expo-audio`, `expo-sqlite`, `expo-media-library`, `expo-document-picker`, `expo-file-system`
- **Tests:** Vitest

---

## Local Development

```bash
git clone https://github.com/davide108/pulsedeck-mobile.git
cd pulsedeck-mobile
npm install
```

### Run checks & unit tests

```bash
npm run typecheck
npm test
npm run export:android
```

### Run on Android (device or emulator)

```bash
npm run android
```

---

## Project Structure

```text
pulsedeck-mobile/
├── App.tsx                       # App shell, bottom tab navigation & modals
├── src/
│   ├── shared/                   # Pure TypeScript domain logic (shared with desktop PulseDeck)
│   │   ├── artists.ts            # Comma-aware multi-artist parser
│   │   ├── playbackOrder.ts      # Shuffle & repeat track resolution
│   │   ├── lrcParser.ts          # Synced LRC parser & offset helper
│   │   ├── lrclib.ts             # LRCLIB online lyrics fetcher & ranking
│   │   ├── format.ts             # Duration formatting & filename metadata fallback
│   │   └── types.ts              # MobileTrack, playlists, lyrics & theme presets
│   ├── db/
│   │   └── database.ts           # expo-sqlite WAL schema & repositories
│   ├── services/
│   │   ├── audioEngine.ts        # expo-audio background playback & lock screen wrapper
│   │   └── libraryScanner.ts     # MediaStore scanner & DocumentPicker importer
│   ├── store/
│   │   ├── useLibraryStore.ts    # Library, playlists, scanner & like actions
│   │   └── usePlayerStore.ts     # Playback queue, transport, lyrics & theme state
│   ├── components/               # TrackRow, MiniPlayerBar, NowPlayingModal, TrackActionsModal
│   └── screens/                  # SongsScreen, LikedScreen, BrowseScreen, PlaylistsScreen, SettingsScreen
└── tests/                        # Vitest unit suites
```

---

## License

MIT
