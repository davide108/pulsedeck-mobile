import * as jpeg from 'jpeg-js'
import * as UPNG from 'upng-js'
import { describe, expect, it } from 'vitest'
import {
  extractThemePaletteFromImageBytes,
  extractThemePaletteFromPixels,
  extractThemePaletteFromUri,
  presetToResolvedPalette
} from '../src/shared/artworkPalette'
import { ACCENT_PRESETS } from '../src/shared/types'

function hexToRelativeLuminanceHsl(hex: string): number {
  const clean = hex.replace(/^#/, '')
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return (max + min) / 2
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
  it('converts an accent preset into a non-dynamic ResolvedThemePalette', () => {
    const resolved = presetToResolvedPalette(ACCENT_PRESETS.indigo)
    expect(resolved.isDynamic).toBe(false)
    expect(resolved.primary).toBe(ACCENT_PRESETS.indigo.primary)
    expect(resolved.glow).toBe(ACCENT_PRESETS.indigo.glow)
    expect(resolved.softBg).toBe(ACCENT_PRESETS.indigo.softBg)
    expect(resolved.border).toBe(ACCENT_PRESETS.indigo.border)
    expect(resolved.ambientTop).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/)
    expect(resolved.ambientBottom).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/)
  })

  it('extracts dark-mode readable primary and distinct glow colors from raw RGBA pixels', () => {
    const rgba = makeSolidRgba(32, 32, (x) =>
      x < 22 ? [210, 48, 92, 255] : [45, 175, 220, 255]
    )

    const palette = extractThemePaletteFromPixels(rgba, ACCENT_PRESETS.indigo, 32, 32)
    expect(palette.isDynamic).toBe(true)
    expect(palette.primary).toMatch(/^#[0-9A-F]{6}$/)
    expect(palette.glow).toMatch(/^#[0-9A-F]{6}$/)
    expect(palette.primary).not.toBe(palette.glow)

    const primaryL = hexToRelativeLuminanceHsl(palette.primary)
    const glowL = hexToRelativeLuminanceHsl(palette.glow)
    expect(primaryL).toBeGreaterThanOrEqual(0.53)
    expect(primaryL).toBeLessThanOrEqual(0.73)
    expect(glowL).toBeGreaterThanOrEqual(0.53)
    expect(glowL).toBeLessThanOrEqual(0.75)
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
})
