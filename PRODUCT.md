# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

Offline-first music listeners on Android who curate their own local audio files (MP3, FLAC, M4A, Opus, WAV) on their phone and often maintain a primary library on PulseDeck Desktop. They want fast, distraction-free playback while commuting, exercising, or driving without streaming subscriptions or system-wide media clutter.

## Product Purpose

PulseDeck Mobile is a dark-first offline music player and mobile companion to PulseDeck Desktop. Success means opening the app, finding or starting a track in two taps, syncing playlists from PC over local Wi-Fi in seconds, and controlling playback reliably from the lock screen or Bluetooth car head unit.

## Positioning

Unlike generic Android media players that scrape every voice note and ringtone or bloat the UI with ads and equalizer gimmicks, PulseDeck Mobile pairs selective multi-folder scanning, binary tag/artwork parsing, Wi-Fi Playlist Sync with PulseDeck Desktop, and adaptive artwork theming in a focused, dark-first interface.

## Operating Context

- Used one-handed on Android phones in low-light environments (commuting, night driving, bedside listening).
- Operates completely offline for playback, library browsing, playlists, and cached lyrics; uses local LAN HTTP for Wi-Fi Playlist Sync and HTTPS only for LRCLIB lyrics and GitHub update checks.

## Capabilities and Constraints

- Expo / React Native (SDK 58) with Continuous Native Generation (no hand-edited `android/` or `ios/` folders).
- Selective SAF folder scanning, SQLite local persistence, background MediaSession playback via `expo-audio`, LRCLIB synced lyrics, and QR/PIN Wi-Fi Playlist Sync.
- Must preserve all existing playback, library, playlist, lyrics, and Wi-Fi sync functionality.

## Brand Commitments

- Dark-first identity (`#090A0F` obsidian canvas) with Adaptive Artwork Colors and 5 curated accent presets (*Pulse Indigo*, *Neon Rose*, *Club Emerald*, *Amber Glow*, *Electric Violet*).
- Single icon family (`Ionicons`) across the entire application.

## Product Principles

1. **Listening first, chrome second** — Active playback, artwork, and scannable track lists lead every screen; containers recede.
2. **One-handed ergonomics** — Primary actions and playback controls sit within comfortable thumb reach with ≥48 dp touch targets.
3. **Adaptive atmosphere, readable text** — Album art tints ambient layers and accents, while body copy, metadata, and controls always hold ≥4.5:1 contrast.
4. **Honest offline state** — Every empty, loading, scanning, syncing, and error state names the situation and the exact recovery action.

## Accessibility & Inclusion

- Minimum 48×48 dp touch targets on interactive controls with ≥8 dp spacing where possible.
- WCAG AA contrast (≥4.5:1 for body/metadata/placeholders, ≥3:1 for large display text) on all dark and tinted surfaces.
- TalkBack labels, roles, and selected states on all navigation tabs, transport buttons, and track actions.
- Honor Android's "Remove animations" / Reduce Motion accessibility preference.
