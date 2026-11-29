# PulseDeck Mobile

> Dark-first, lightweight music player for Android (with iOS support prepared) — mobile companion to [PulseDeck](https://github.com/davide108/pulsedeck).

Focused on everyday mobile listening without the desktop DJ Booth or Party Mode server: multi-folder local library scanning via Android Storage Access Framework, built-in binary metadata/artwork/duration parsing, **Title (A → Z)** default sorting, **Liked Songs**, playlists, comma-aware multi-artist grouping, synced **LRCLIB** lyrics, clean background/lock-screen playback controls, and in-app GitHub release update checks.

---

## Installation (Android APK)

Download the latest Android APK (`PulseDeck-Mobile-v0.1.1.apk`, along with `SHA256SUMS.txt`) from the [**Releases**](https://github.com/davide108/pulsedeck-mobile/releases/latest) page.

1. Open the downloaded `.apk` on your Android device and allow **Install unknown apps** when prompted.
2. Launch **PulseDeck Mobile** and open **Songs → Folders** (or **Settings → Music Folders**) to grant access to one or more music folders on your device.
3. Optional while this repository is private: add a read-only GitHub Personal Access Token in **Settings → Software Updates** so **Check for Updates** can access the private release API.

---

## Features

- **Multi-Folder Library (`expo-file-system` SAF):** Choose one or multiple specific folders (e.g. `Music`, `Downloads/Sets`), rescan anytime, or remove folders cleanly with automatic SQLite stale-track pruning.
- **Built-in Binary Metadata, Artwork & Duration Parser:** Pure-TypeScript parser for `.mp3` (`ID3v2`/`ID3v1` + Xing/VBRI/CBR duration), `.flac` (`STREAMINFO` + Vorbis comments + `PICTURE`), `.m4a`/`.mp4`/`.aac` (`mvhd`/`ilst`/`covr`), `.ogg`/`.opus` (granule duration + `METADATA_BLOCK_PICTURE`), and `.wav` (`fmt `/`data` + `LIST/INFO` + `ID3 `), plus local `artwork-cache` extraction and folder cover fallback.
- **Fast SQLite Library & Title Sorting (`expo-sqlite`):** WAL-backed storage for tracks, watched folders, play counts, Liked Songs timestamps, playlists, and cached lyrics; defaults to **Title (A → Z)** sorting with instant search and sort controls.
- **Clean Background Audio & Notification Dismissal (`expo-audio`):** Lock-screen and notification media controls during playback, an explicit `✕` stop/dismiss button on the Mini Player, automatic session cleanup when paused/backgrounded, and `android:stopWithTask="true"` via a custom Expo config plugin so swiping the app closed removes the media notification.
- **Liked Songs, Custom Playlists & Multi-Artist Browse:** Instant `♥` toggle synchronized across rows, Mini Player, and Now Playing view, custom playlist creation and management, and comma-aware artist splitting (`D12, 50 Cent`, `Maroon 5`, while preserving exceptions like `Tyler, The Creator`, `Earth, Wind & Fire`, and `10,000 Maniacs`).
- **Synced Lyrics (LRCLIB):** Automatic `.lrc` lookup, real-time line highlighting, tap-a-line-to-seek, timing offset controls (`±0.25s`), and offline SQLite cache.
- **GitHub Update Checker & Dark Glass Themes:** In-app release check against `davide108/pulsedeck-mobile/releases/latest` (supports an optional GitHub PAT while private) and 5 accent presets (`Pulse Indigo`, `Neon Rose`, `Club Emerald`, `Amber Glow`, `Electric Violet`).

---

## Tech Stack

- **Framework:** React Native `0.88` + Expo SDK 58 · Strict TypeScript
- **State:** Zustand
- **Audio & Storage:** `expo-audio`, `expo-sqlite`, `expo-file-system` (Android SAF + random-access file reader)
- **UI:** `expo-linear-gradient`, `@expo/vector-icons`, `react-native-safe-area-context`
- **Testing & CI:** Vitest + GitHub Actions (`ci.yml` & `release-android.yml`)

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
├── .github/workflows/
│   ├── ci.yml                                # Typecheck, Vitest & Android bundle export
│   └── release-android.yml                   # Tag-triggered Android APK build & GitHub Release
├── App.tsx                                   # App shell, bottom tab navigation & modals
├── app.json                                  # Expo config & plugins
├── plugins/
│   └── withStopAudioServiceOnTaskRemoved.js  # Sets android:stopWithTask="true" on AudioControlsService
├── src/
│   ├── shared/                               # Pure TypeScript domain logic & parsers
│   │   ├── artists.ts                        # Comma-aware multi-artist parser
│   │   ├── audioMetadata.ts                  # Binary tag, cover art & duration parser
│   │   ├── format.ts                         # Duration formatting & filename metadata fallback
│   │   ├── lrcParser.ts                      # Synced LRC parser & offset helper
│   │   ├── lrclib.ts                         # LRCLIB online lyrics fetcher & ranking
│   │   ├── playbackOrder.ts                  # Shuffle & repeat track resolution
│   │   ├── semver.ts                         # Version constant & semver comparison
│   │   └── types.ts                          # MobileTrack, folders, playlists, lyrics & theme presets
│   ├── db/
│   │   └── database.ts                       # expo-sqlite WAL schema & repositories
│   ├── services/
│   │   ├── artworkCache.ts                   # Embedded & folder artwork cache
│   │   ├── audioEngine.ts                    # expo-audio background playback & lock-screen lifecycle
│   │   ├── libraryScanner.ts                 # Multi-folder SAF scanner & random-access tag reader
│   │   └── updateService.ts                  # GitHub Releases update checker
│   ├── store/
│   │   ├── useLibraryStore.ts                # Library, folders, playlists, scanner & like actions
│   │   └── usePlayerStore.ts                 # Playback queue, transport, lyrics, updates & theme state
│   ├── components/                           # ArtworkThumb, FoldersModal, MiniPlayerBar, NowPlayingModal, TrackActionsModal, TrackRow
│   ├── screens/                              # SongsScreen, LikedScreen, BrowseScreen, PlaylistsScreen, SettingsScreen
│   └── theme/
│       └── colors.ts                         # Dark glass theme palette & accent presets
└── tests/
    ├── artists.test.ts
    ├── audioMetadataAndSemver.test.ts
    ├── lyricsAndFormat.test.ts
    └── playbackOrder.test.ts
```

---

## License

Released under the [MIT License](LICENSE).
