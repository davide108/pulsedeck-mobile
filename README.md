![PulseDeck](docs/banner.jpg)

# PulseDeck Mobile

A sleek, dark-first music player for **Android** — the lightweight mobile companion to [**PulseDeck**](https://github.com/davide108/pulsedeck) for desktop.

Built for everyday offline listening on the go, with folder-based music importing, **Wi-Fi Playlist Sync** from PulseDeck Desktop, embedded album art and metadata support, **Liked Songs**, custom playlists, multi-artist browsing, synced lyrics, background playback, and built-in GitHub update checks.

---

## Download

Download the latest `.apk` from the [**Releases**](https://github.com/davide108/pulsedeck-mobile/releases/latest) page:

### Android
- **`PulseDeck-Mobile-v0.2.0.apk`** — Direct Android installer

> **Android Installation Note:** Open the downloaded `.apk` on your phone. If prompted on first install, allow **Install unknown apps** for your browser or file manager, then tap **Install**.

### Getting Started
1. Open **PulseDeck Mobile** and tap **Folders** on the **Songs** tab (or go to **Settings → Music Folders**).
2. Select one or more folders where you keep your music (for example `Music` or `Downloads`).
3. Your songs, cover art, artists, and albums are indexed automatically and ready to play offline.

---

## Features

### Music Library & Playback
- **Your Music Folders, Your Way:** Pick one or multiple specific folders on your device—no messy system-wide voice notes or ringtones mixed into your library—and rescan or remove folders anytime.
- **Wide Format & Tag Support:** Plays `.mp3`, `.flac`, `.m4a`, `.aac`, `.mp4`, `.ogg`, `.opus`, and `.wav` files with embedded cover artwork, artist/album tags, folder cover images, accurate song durations, and clean `Artist - Title` filename fallback when tags are missing.
- **Fast Search, Song Details & Title Sorting:** Defaults to **Title (A → Z)** sorting with instant search and quick sorting by Title, Artist, Recently Added, Play Count, or Duration, plus **Shuffle** and **Repeat** (*Off*, *Repeat All*, *Repeat One*). Open **Song Details** from any track menu or Now Playing to inspect tags, format/codec, bitrate, sample rate, channels, file size, play stats, and file path.
- **Expressive Now Playing & Up Next Queue:** Enjoy responsive artwork/button animations and a precision seekbar, and scroll down inside Now Playing to view the next 10 tracks in **Up Next**—plus **Add to Queue** from any track menu.
- **Clean Background & Lock-Screen Playback:** Keep listening with the screen off using Android notification and lock-screen media controls, dismiss playback anytime with the Mini-Player **`✕`** button, and close the app without leaving stuck notifications behind.

### Liked Songs, Playlists & Multi-Artist Browse
- **Wi-Fi Sync (Import from PC):** Tap **Import from PC** on the **Playlists** tab to scan a QR code (or enter the Host address & 4-digit PIN / `/sync?token=...` link) from PulseDeck Desktop. Matches songs you already have on your phone and downloads only missing tracks and cover art for offline playback—supporting full playlists, **Liked Songs**, and individual or multi-selected songs directly to your Library.
- **Liked Songs (`♥`):** Tap the Heart button on any song row, the Mini-Player, Now Playing screen, or track menu to save favorites to the dedicated **Liked** tab.
- **Custom Playlists:** Create playlists, search and sort tracks inside any playlist (*Order*, *Title*, *Artist*, *Recent*, *Plays*, *Length*), add or remove tracks cleanly, and play or shuffle any playlist straight away.
- **Smart Artist & Album Grouping:** Collaborations tagged with commas, ID3v2.3 slashes (`/`), semicolons (`;`), or ID3v2.4 null-separated multi-artist frames are automatically normalized and grouped under each artist in **Browse** while keeping artist names like `Tyler, The Creator`, `Earth, Wind & Fire`, and `AC/DC` intact.

### Synced Lyrics
- **Automatic Synced Lyrics:** Fetches time-synced lyrics automatically via **LRCLIB** with live line highlighting, smooth auto-scroll, and **tap-any-line to seek**.
- **Timing Offset & Offline Cache:** Fine-tune lyric sync (`-0.25s` / `+0.25s`) per song and view previously loaded lyrics offline anytime.

### Customization & Updates
- **Frosted Glass Design & Adaptive Artwork Colors:** Desktop-inspired translucent glass panels, glowing ambient backdrops, and **Adaptive Artwork Colors** that automatically match your currently playing album cover (with 5 accent color presets in **Settings**—*Pulse Indigo*, *Neon Rose*, *Club Emerald*, *Amber Glow*, and *Electric Violet*—as your base or fallback theme).
- **In-App Update Checks:** Check for new releases directly from **Settings → App Updates** (or automatically on startup) and jump straight to the latest APK download.

---

## License

Released under the [MIT License](LICENSE).
