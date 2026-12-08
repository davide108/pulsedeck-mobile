---
name: PulseDeck Mobile
description: Dark-first adaptive offline music player for Android
colors:
  obsidian-canvas: "#090A0F"
  midnight-surface: "#111420"
  elevated-sheet: "#161A27"
  surface-container: "rgba(255, 255, 255, 0.045)"
  surface-container-high: "rgba(255, 255, 255, 0.08)"
  hairline-border: "rgba(255, 255, 255, 0.085)"
  specular-border: "rgba(255, 255, 255, 0.14)"
  ink-primary: "#F8FAFC"
  ink-secondary: "#A7B4C9"
  ink-tertiary: "#8B98B0"
  pulse-indigo: "#6366F1"
  pulse-glow: "#38BDF8"
  liked-rose: "#FB7185"
  danger-red: "#EF4444"
typography:
  display:
    fontFamily: "System"
    fontSize: "26px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "System"
    fontSize: "20px"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "System"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "System"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "System"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.35
rounded:
  sm: "10px"
  md: "14px"
  lg: "18px"
  xl: "26px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.pulse-indigo}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "13px 16px"
  button-secondary:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  input-field:
    backgroundColor: "{colors.midnight-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "11px 14px"
  bottom-sheet:
    backgroundColor: "{colors.elevated-sheet}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.xl}"
    padding: "16px"
---

# Design System: PulseDeck Mobile

## Overview

**Creative North Star: "The Midnight Listening Room"**

PulseDeck Mobile is a dark-first, acoustic-inspired listening environment built for one-handed Android use. Rather than stacking decorative cards on every list item, the interface lets album artwork and active playback breathe against an obsidian canvas (`#090A0F`) warmed by subtle ambient color extracted from the currently playing cover.

Tonal surfaces separate functional regions—navigation, the floating mini-player, bottom sheets, and settings groups—while song lists remain open, airy, and scannable. Accent color is earned by active playback, primary actions, and liked state, never spent indiscriminately on static chrome.

**Key Characteristics:**
- Dark-first obsidian canvas with adaptive artwork ambient glow and 5 curated fallback accent presets.
- Open, low-noise track lists where only the active track carries a tinted surface.
- Unified tonal bottom sheets for actions, song details, folder management, and Wi-Fi Playlist Sync.
- Strict ≥48 dp touch targets and ≥4.5:1 AA contrast on every label, timestamp, and placeholder.

## Colors

The palette pairs a deep obsidian dark canvas with high-legibility cool-slate text tokens and one dynamic accent role driven by album art or user preset.

### Primary
- **Pulse Indigo** (`#6366F1`, with **Pulse Glow** `#38BDF8`): Default primary action fill, active playback controls, and focus accents when Adaptive Artwork Colors are off or a track has no cover art.

### Secondary
- **Liked Rose** (`#FB7185`): Reserved exclusively for Liked Songs hearts, the Liked tab active state, and Liked Songs sync indicators.

### Neutral
- **Obsidian Canvas** (`#090A0F`): Root app background behind all screens.
- **Midnight Surface** (`#111420`): Grounded surface for inputs, search bars, and tonal containers.
- **Elevated Sheet** (`#161A27`): Modal bottom sheets, mini-player surface, and docked navigation bar.
- **Ink Primary** (`#F8FAFC`): Titles, primary labels, active controls.
- **Ink Secondary** (`#A7B4C9`): Artist names, subtitles, descriptions (~8.5:1 on Midnight Surface).
- **Ink Tertiary** (`#8B98B0`): Placeholders, durations, section labels (~5.3:1 on Elevated Sheet — passes AA 4.5:1).
- **Hairline Border** (`rgba(255, 255, 255, 0.085)`): Subtle structural separation between grouped surfaces.

### Named Rules
**The Earned Tint Rule.** Resting list rows stay transparent on the canvas. Accent-tinted glass surfaces appear only on the active playing track, selected chips/tabs, and primary CTAs.

**The AA Dark Floor Rule.** No readable label, placeholder, or timestamp may drop below Ink Tertiary (`#8B98B0`) on dark surfaces.

## Typography

**Display Font:** System Sans (Roboto on Android, SF Pro on iOS)
**Body Font:** System Sans
**Technical / URI Font:** Monospace (`monospace` on Android, `Menlo` on iOS) — used strictly for file paths/URIs.

**Character:** Crisp, high-contrast system sans with tight negative tracking on screen titles and `tabular-nums` on every duration, track count, bitrate, and timestamp.

### Hierarchy
- **Display** (`800`, `26px`, `1.2`, `-0.02em`): Top-level screen titles (*Library*, *Playlists*, *Browse*, *Settings*) and Now Playing track title (`22px`).
- **Headline** (`800`, `20px`, `1.25`, `-0.015em`): Drill-in headers, Liked banner, playlist banners.
- **Title** (`700`, `16px`, `1.3`): Section headers, modal sheet titles, card headers.
- **Body** (`500`/`600`, `14px`, `1.45`): Track titles, action rows, descriptions.
- **Label** (`600`/`700`, `12px`, `1.35`): Artist metadata, durations, chips, tab labels (`11px`).

### Named Rules
**The Tabular Numerals Rule.** Every duration (`3:42`), count (`24 tracks`), offset (`-0.25s`), and technical metric uses `fontVariant: ['tabular-nums']` so live playback ticks never jitter.

## Layout

- **Screen gutters:** `16px` horizontal padding on headers, forms, and grouped sections; `12px` inset on list rows for full-bleed active highlight pills.
- **Vertical rhythm:** `8px` inside tightly related groups (title + artist), `16px` between sibling sections, `24px` before major section breaks.
- **Edge-to-edge safe areas:** Root shell and full-screen modals respect `SafeAreaView` top/bottom insets; forms inside modals wrap in `KeyboardAvoidingView`.

## Elevation & Depth

PulseDeck Mobile uses **tonal layering** as its primary depth model, reserving soft directional shadows exclusively for floating playback surfaces (Mini-Player and Now Playing artwork/play button).

- **Level 0 (Canvas):** `#090A0F` with subtle top-left and bottom-right radial ambient gradients.
- **Level 1 (Grouped Surface):** `rgba(255, 255, 255, 0.045)` with `1px` hairline border for settings groups and banners.
- **Level 2 (Elevated Overlay):** `#161A27` for bottom sheets, Mini-Player, and bottom navigation bar.

### Named Rules
**The No Nested Cards Rule.** Never place bordered cards inside another bordered card. Inside a grouped section, separate items with hairline dividers (`rgba(255, 255, 255, 0.07)`).

## Shapes

- **Thumbnails:** `10px` (compact 40–46px thumbs), `16px` (detail hero), `24px` (Now Playing hero artwork).
- **Controls & Inputs:** `14px` standard radius; `999px` pill radius for sort chips, compact action pills, and badges.
- **Bottom Sheets:** `26px` top corners with a centered `38×4px` grabber pill.

## Components

### Track Rows
Open, unboxed rows (`minHeight: 60px`) with `46×46px` artwork, title, artist, right-aligned non-shrinking duration, and `40×40px` (`hitSlop={6}`) Like and More buttons. Only the active playing track receives the accent-tinted pill surface.

### Buttons
- **Primary:** Solid `palette.primary` fill, `#FFFFFF` `700` label, `14px` radius, `minHeight: 48px`.
- **Secondary:** `surface-container` fill, `1px` `hairline-border`, `ink-primary` `600` label, `14px` radius, `minHeight: 46px`.
- **Header Pill:** `999px` pill, `minHeight: 38px` with `hitSlop={6}`, icon + concise label.

### Bottom Navigation
Five-destination bottom bar (`Songs`, `Liked`, `Browse`, `Playlists`, `Settings`) with `minHeight: 54px` tab targets, subtle tinted pill indicator on the active tab, and full TalkBack `accessibilityRole="tab"` / `accessibilityState` support.

### Mini-Player Bar
Floating elevated card (`16px` radius) docked cleanly above the tab bar with `44×44px` artwork, track title/artist, `40×40px` (`hitSlop={6}`) transport buttons, and a `3px` bottom progress track.

### Bottom Sheets
Consistent translucent dark sheet (`#161A27`), top specular highlight, ambient top-left gradient wash, `38×4px` grabber, header with `40×40px` close button (`hitSlop={8}`), and scrollable body.

## Do's and Don'ts

### Do:
- **Do** keep track rows unboxed at rest so long libraries scan cleanly and the active track stands out immediately.
- **Do** give every interactive icon button at least a `48×48 dp` effective touch target (via size + `hitSlop`) and explicit `accessibilityLabel` + `accessibilityRole`.
- **Do** separate items inside settings cards and modals with hairline dividers instead of nested cards.
- **Do** honor Reduce Motion by skipping spring bounces when `AccessibilityInfo.isReduceMotionEnabled()` is true.

### Don't:
- **Don't** render literal markdown characters (such as backticks) in UI copy.
- **Don't** place raw `#64748B` or darker gray text on dark surfaces where contrast falls below 4.5:1.
- **Don't** append dangling action links beneath every list row (e.g. "Remove from playlist" text under each track); keep row actions compact and inline.
