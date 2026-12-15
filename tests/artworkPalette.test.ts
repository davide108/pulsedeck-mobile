import * as jpeg from 'jpeg-js'
import * as UPNG from 'upng-js'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearArtworkPaletteCache,
  extractThemePaletteFromImageBytes,
  extractThemePaletteFromPixels,
  extractThemePaletteFromUri,
  getMemoryCachedArtworkPalette,
  parseCachedPaletteJson,
  presetToResolvedPalette,
  seedMemoryArtworkPaletteCache
} from '../src/shared/artworkPalette'
import { ACCENT_PRESETS, type ResolvedThemePalette } from '../src/shared/types'

function hexToRelativeLuminanceHsl(hex: string): number {
  const clean = hex.replace(/^#/, '')
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return (max + min) / 2
}

function hexToHueDeg(hex: string): number {
  const clean = hex.replace(/^#/, '')
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return 0
  let h = 0
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return (h / 6) * 360
}

function hueDistanceDeg(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2)
  return Math.min(diff, 360 - diff)
}

function makeSolidRgba(
  width: number,
  height: number,
  fill: (x: number, y: number) => [number, number, number, number]
): Uint8Array {
  const buf = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const [r, g, b, a] = fill(x, y)
      buf[idx] = r
      buf[idx + 1] = g
      buf[idx + 2] = b
      buf[idx + 3] = a
    }
  }
  return buf
}

describe('artworkPalette extraction & theme conversion', () => {
  beforeEach(() => {
    clearArtworkPaletteCache()
  })
  it('converts an accent preset into a non-dynamic ResolvedThemePalette', () => {
    const resolved = presetToResolvedPalette(ACCENT_PRESETS.indigo)
    expect(resolved.isDynamic).toBe(false)
    expect(resolved.primary).toBe(ACCENT_PRESETS.indigo.primary)
    expect(resolved.onPrimary).toBe('#FFFFFF')
    expect(resolved.glow).toBe(ACCENT_PRESETS.indigo.glow)
    expect(resolved.softBg).toBe(ACCENT_PRESETS.indigo.softBg)
    expect(resolved.border).toBe(ACCENT_PRESETS.indigo.border)
    expect(resolved.ambientTop).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/)
    expect(resolved.ambientBottom).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/)

    const resolvedAmber = presetToResolvedPalette(ACCENT_PRESETS.amber)
    expect(resolvedAmber.onPrimary).toBe('#090A0F')
  })

  it('extracts harmonized same-hue glow while keeping distinct ambient backdrop from dual-hue pixels', () => {
    const rgba = makeSolidRgba(32, 32, (x) =>
      x < 22 ? [210, 48, 92, 255] : [45, 175, 220, 255]
    )

    const palette = extractThemePaletteFromPixels(rgba, ACCENT_PRESETS.indigo, 32, 32)
    expect(palette.isDynamic).toBe(true)
    expect(palette.primary).toMatch(/^#[0-9A-F]{6}$/)
    expect(palette.glow).toMatch(/^#[0-9A-F]{6}$/)
    expect(palette.primary).not.toBe(palette.glow)
    expect(['#090A0F', '#FFFFFF']).toContain(palette.onPrimary)

    const hueDist = hueDistanceDeg(hexToHueDeg(palette.primary), hexToHueDeg(palette.glow))
    expect(hueDist).toBeLessThanOrEqual(12)

    const primaryL = hexToRelativeLuminanceHsl(palette.primary)
    const glowL = hexToRelativeLuminanceHsl(palette.glow)
    expect(primaryL).toBeGreaterThanOrEqual(0.49)
    expect(primaryL).toBeLessThanOrEqual(0.66)
    expect(glowL).toBeGreaterThanOrEqual(0.7)
    expect(glowL).toBeLessThanOrEqual(0.84)

    expect(palette.ambientBottom).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/)
    expect(palette.ambientBottom).not.toBe(palette.ambientTop)
  })

  it('picks high-contrast onPrimary foreground for bright yellow vs deep indigo covers', () => {
    const brightYellow = makeSolidRgba(16, 16, () => [245, 210, 50, 255])
    const yellowPalette = extractThemePaletteFromPixels(brightYellow, ACCENT_PRESETS.indigo, 16, 16)
    expect(yellowPalette.onPrimary).toBe('#090A0F')

    const deepIndigo = makeSolidRgba(16, 16, () => [65, 70, 220, 255])
    const indigoPalette = extractThemePaletteFromPixels(deepIndigo, ACCENT_PRESETS.amber, 16, 16)
    expect(indigoPalette.onPrimary).toBe('#FFFFFF')
  })

  it('falls back to preset when pixels are empty, transparent, or grayscale', () => {
    const empty = extractThemePaletteFromPixels(new Uint8Array(0), ACCENT_PRESETS.rose)
    expect(empty).toEqual(presetToResolvedPalette(ACCENT_PRESETS.rose))

    const grayscale = makeSolidRgba(16, 16, () => [120, 120, 120, 255])
    const grayResult = extractThemePaletteFromPixels(grayscale, ACCENT_PRESETS.emerald, 16, 16)
    expect(grayResult.isDynamic).toBe(false)
    expect(grayResult.primary).toBe(ACCENT_PRESETS.emerald.primary)
  })

  it('decodes PNG and JPEG bytes in pure JS and downsamples large artwork grids', () => {
    const width = 96
    const height = 96
    const rgba = makeSolidRgba(width, height, (x) =>
      x < 64 ? [36, 185, 130, 255] : [230, 150, 40, 255]
    )

    const pngAb = UPNG.encode([rgba.buffer as ArrayBuffer], width, height, 0)
    const pngPalette = extractThemePaletteFromImageBytes(new Uint8Array(pngAb), ACCENT_PRESETS.indigo)
    expect(pngPalette.isDynamic).toBe(true)
    expect(pngPalette.ambientTop).toContain('rgba(')

    const jpegData = jpeg.encode({ width, height, data: Buffer.from(rgba) }, 90)
    const jpgPalette = extractThemePaletteFromImageBytes(
      new Uint8Array(jpegData.data),
      ACCENT_PRESETS.indigo
    )
    expect(jpgPalette.isDynamic).toBe(true)
    expect(jpgPalette.primary).toMatch(/^#[0-9A-F]{6}$/)
  })

  it('returns fallback preset cleanly when artwork URI is null or unreadable', async () => {
    const nullResult = await extractThemePaletteFromUri(null, ACCENT_PRESETS.amber)
    expect(nullResult).toEqual(presetToResolvedPalette(ACCENT_PRESETS.amber))

    const missingResult = await extractThemePaletteFromUri(
      'file:///nonexistent/pulsedeck-missing-cover.jpg',
      ACCENT_PRESETS.violet
    )
    expect(missingResult).toEqual(presetToResolvedPalette(ACCENT_PRESETS.violet))
  })

  it('parses valid cached palette JSON and rejects malformed or incomplete payloads', () => {
    const valid: ResolvedThemePalette = {
      primary: '#E11D48',
      onPrimary: '#FFFFFF',
      glow: '#FDA4AF',
      softBg: 'rgba(225, 29, 72, 0.18)',
      border: 'rgba(225, 29, 72, 0.44)',
      ambientTop: 'rgba(225, 29, 72, 0.3)',
      ambientBottom: 'rgba(56, 189, 248, 0.16)',
      isDynamic: true
    }

    expect(parseCachedPaletteJson(JSON.stringify(valid))).toEqual(valid)
    expect(parseCachedPaletteJson(JSON.stringify({ ...valid, extra: 123 }))).toEqual(valid)

    expect(parseCachedPaletteJson('')).toBeNull()
    expect(parseCachedPaletteJson('   ')).toBeNull()
    expect(parseCachedPaletteJson('{bad-json')).toBeNull()
    expect(parseCachedPaletteJson('null')).toBeNull()
    expect(parseCachedPaletteJson('[]')).toBeNull()
    expect(parseCachedPaletteJson('"hello"')).toBeNull()

    const { glow: _missingGlow, ...missingField } = valid
    expect(parseCachedPaletteJson(JSON.stringify(missingField))).toBeNull()
    expect(parseCachedPaletteJson(JSON.stringify({ ...valid, primary: '' }))).toBeNull()
    expect(parseCachedPaletteJson(JSON.stringify({ ...valid, isDynamic: 'true' }))).toBeNull()
  })

  it('seeds, retrieves, isolates by fallback, and evicts entries beyond 64-entry LRU limit', () => {
    const samplePalette: ResolvedThemePalette = {
      ...presetToResolvedPalette(ACCENT_PRESETS.indigo),
      isDynamic: true
    }

    expect(getMemoryCachedArtworkPalette(null, ACCENT_PRESETS.indigo)).toBeNull()
    expect(getMemoryCachedArtworkPalette('file:///miss.jpg', ACCENT_PRESETS.indigo)).toBeNull()

    seedMemoryArtworkPaletteCache('file:///cover.jpg', ACCENT_PRESETS.indigo, samplePalette)
    expect(getMemoryCachedArtworkPalette('file:///cover.jpg', ACCENT_PRESETS.indigo)).toEqual(
      samplePalette
    )
    expect(getMemoryCachedArtworkPalette('file:///cover.jpg', ACCENT_PRESETS.rose)).toBeNull()

    clearArtworkPaletteCache()

    const makePalette = (i: number): ResolvedThemePalette => ({
      primary: `#${i.toString(16).padStart(6, '0').toUpperCase()}`,
      onPrimary: '#FFFFFF',
      glow: '#A5B4FC',
      softBg: 'rgba(99, 102, 241, 0.18)',
      border: 'rgba(99, 102, 241, 0.44)',
      ambientTop: 'rgba(99, 102, 241, 0.3)',
      ambientBottom: 'rgba(99, 102, 241, 0.16)',
      isDynamic: true
    })

    for (let i = 0; i < 64; i++) {
      seedMemoryArtworkPaletteCache(`file:///art-${i}.jpg`, ACCENT_PRESETS.indigo, makePalette(i))
    }

    // Adding a 65th entry evicts the least-recently-used entry (art-0)
    seedMemoryArtworkPaletteCache('file:///art-64.jpg', ACCENT_PRESETS.indigo, makePalette(64))
    expect(getMemoryCachedArtworkPalette('file:///art-0.jpg', ACCENT_PRESETS.indigo)).toBeNull()
    expect(getMemoryCachedArtworkPalette('file:///art-1.jpg', ACCENT_PRESETS.indigo)).toEqual(
      makePalette(1)
    )
    expect(getMemoryCachedArtworkPalette('file:///art-64.jpg', ACCENT_PRESETS.indigo)).toEqual(
      makePalette(64)
    )

    // Reading art-2 refreshes its LRU recency so art-3 (oldest untouched) is evicted next
    clearArtworkPaletteCache()
    for (let i = 0; i < 64; i++) {
      seedMemoryArtworkPaletteCache(`file:///track-${i}.jpg`, ACCENT_PRESETS.emerald, makePalette(i))
    }
    expect(getMemoryCachedArtworkPalette('file:///track-0.jpg', ACCENT_PRESETS.emerald)).toEqual(
      makePalette(0)
    )
    seedMemoryArtworkPaletteCache(
      'file:///track-64.jpg',
      ACCENT_PRESETS.emerald,
      makePalette(64)
    )
    expect(getMemoryCachedArtworkPalette('file:///track-0.jpg', ACCENT_PRESETS.emerald)).toEqual(
      makePalette(0)
    )
    expect(getMemoryCachedArtworkPalette('file:///track-1.jpg', ACCENT_PRESETS.emerald)).toBeNull()
  })
})
