import * as jpeg from 'jpeg-js'
import * as UPNG from 'upng-js'
import type { AccentPalette, ResolvedThemePalette } from './types'

const SAMPLE_GRID_SIZE = 64
const MAX_SAMPLE_PIXELS = SAMPLE_GRID_SIZE * SAMPLE_GRID_SIZE
const CACHE_LIMIT = 64
const paletteCache = new Map<string, ResolvedThemePalette>()

function buildPaletteCacheKey(uri: string, fallback: AccentPalette): string {
  return `${fallback.id}::${uri}`
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/**
 * Validates and parses a serialized ResolvedThemePalette JSON string.
 */
export function parseCachedPaletteJson(raw: string): ResolvedThemePalette | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }
    const obj = parsed as Record<string, unknown>
    if (
      !isNonEmptyString(obj.primary) ||
      !isNonEmptyString(obj.onPrimary) ||
      !isNonEmptyString(obj.glow) ||
      !isNonEmptyString(obj.softBg) ||
      !isNonEmptyString(obj.border) ||
      !isNonEmptyString(obj.ambientTop) ||
      !isNonEmptyString(obj.ambientBottom) ||
      typeof obj.isDynamic !== 'boolean'
    ) {
      return null
    }
    return {
      primary: obj.primary,
      onPrimary: obj.onPrimary,
      glow: obj.glow,
      softBg: obj.softBg,
      border: obj.border,
      ambientTop: obj.ambientTop,
      ambientBottom: obj.ambientBottom,
      isDynamic: obj.isDynamic
    }
  } catch {
    return null
  }
}

/**
 * Reads a palette synchronously from the bounded in-memory LRU cache.
 */
export function getMemoryCachedArtworkPalette(
  uri: string | null | undefined,
  fallback: AccentPalette
): ResolvedThemePalette | null {
  if (!uri) return null
  const cacheKey = buildPaletteCacheKey(uri, fallback)
  const cached = paletteCache.get(cacheKey)
  if (!cached) return null
  paletteCache.delete(cacheKey)
  paletteCache.set(cacheKey, cached)
  return cached
}

/**
 * Inserts or refreshes a palette in the bounded in-memory LRU cache.
 */
export function seedMemoryArtworkPaletteCache(
  uri: string | null | undefined,
  fallback: AccentPalette,
  palette: ResolvedThemePalette
): void {
  if (!uri) return
  const cacheKey = buildPaletteCacheKey(uri, fallback)
  if (paletteCache.has(cacheKey)) {
    paletteCache.delete(cacheKey)
  } else if (paletteCache.size >= CACHE_LIMIT) {
    const oldestKey = paletteCache.keys().next().value
    if (oldestKey !== undefined) {
      paletteCache.delete(oldestKey)
    }
  }
  paletteCache.set(cacheKey, palette)
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      Number.parseInt(cleaned.slice(0, 2), 16),
      Number.parseInt(cleaned.slice(2, 4), 16),
      Number.parseInt(cleaned.slice(4, 6), 16)
    ]
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      Number.parseInt(cleaned[0] + cleaned[0], 16),
      Number.parseInt(cleaned[1] + cleaned[1], 16),
      Number.parseInt(cleaned[2] + cleaned[2], 16)
    ]
  }
  return null
}

function toHexByte(value: number): string {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0').toUpperCase()
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`
}

function rgbaString(r: number, g: number, b: number, alpha: number): string {
  return `rgba(${clamp(Math.round(r), 0, 255)}, ${clamp(Math.round(g), 0, 255)}, ${clamp(Math.round(b), 0, 255)}, ${alpha})`
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const d = max - min

  if (d === 0) return [0, 0, l]

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0)
  } else if (max === gn) {
    h = (bn - rn) / d + 2
  } else {
    h = (rn - gn) / d + 4
  }
  h /= 6
  return [h, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 1) + 1) % 1
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue2rgb = (t: number): number => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  return [
    Math.round(clamp(hue2rgb(hue + 1 / 3) * 255, 0, 255)),
    Math.round(clamp(hue2rgb(hue) * 255, 0, 255)),
    Math.round(clamp(hue2rgb(hue - 1 / 3) * 255, 0, 255))
  ]
}

function ensureDarkModeReadable(
  r: number,
  g: number,
  b: number,
  minL: number,
  maxL: number
): [number, number, number] {
  const [h, s, l] = rgbToHsl(r, g, b)
  const targetS = clamp(s, 0.52, 0.94)
  const targetL = clamp(l, minL, maxL)
  return hslToRgb(h, targetS, targetL)
}

function hueDistanceDeg(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2) * 360
  return Math.min(diff, 360 - diff)
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linear = (c: number): number => {
    const s = clamp(c, 0, 255) / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

function pickContrastingForeground(r: number, g: number, b: number): '#090A0F' | '#FFFFFF' {
  const lum = relativeLuminance(r, g, b)
  const whiteContrast = 1.05 / (lum + 0.05)
  const darkContrast = (lum + 0.05) / (0.0052 + 0.05)
  return darkContrast > whiteContrast ? '#090A0F' : '#FFFFFF'
}

/**
 * Converts a static AccentPalette preset into a ResolvedThemePalette with ambient gradients.
 */
export function presetToResolvedPalette(preset: AccentPalette): ResolvedThemePalette {
  const primaryRgb = parseHexRgb(preset.primary) ?? [99, 102, 241]
  const glowRgb = parseHexRgb(preset.glow) ?? primaryRgb
  return {
    primary: preset.primary,
    onPrimary: pickContrastingForeground(primaryRgb[0], primaryRgb[1], primaryRgb[2]),
    glow: preset.glow,
    softBg: preset.softBg,
    border: preset.border,
    ambientTop: rgbaString(primaryRgb[0], primaryRgb[1], primaryRgb[2], 0.28),
    ambientBottom: rgbaString(glowRgb[0], glowRgb[1], glowRgb[2], 0.18),
    isDynamic: false
  }
}

interface ColorBucket {
  count: number
  rSum: number
  gSum: number
  bSum: number
}

function downsampleRgbaGrid(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
): Uint8Array {
  if (width <= SAMPLE_GRID_SIZE && height <= SAMPLE_GRID_SIZE) {
    return rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)
  }

  const outW = Math.min(SAMPLE_GRID_SIZE, Math.max(1, width))
  const outH = Math.min(SAMPLE_GRID_SIZE, Math.max(1, height))
  const out = new Uint8Array(outW * outH * 4)

  for (let y = 0; y < outH; y++) {
    const srcY = Math.min(height - 1, Math.floor((y * height) / outH))
    for (let x = 0; x < outW; x++) {
      const srcX = Math.min(width - 1, Math.floor((x * width) / outW))
      const srcIdx = (srcY * width + srcX) * 4
      const dstIdx = (y * outW + x) * 4
      if (srcIdx + 3 < rgba.length) {
        out[dstIdx] = rgba[srcIdx]
        out[dstIdx + 1] = rgba[srcIdx + 1]
        out[dstIdx + 2] = rgba[srcIdx + 2]
        out[dstIdx + 3] = rgba[srcIdx + 3]
      }
    }
  }
  return out
}

/**
 * Extracts a dark-mode readable theme palette from raw RGBA pixel bytes.
 */
export function extractThemePaletteFromPixels(
  rgba: Uint8Array | Uint8ClampedArray,
  fallback: AccentPalette,
  width?: number,
  height?: number
): ResolvedThemePalette {
  const pixels =
    width && height && width > 0 && height > 0
      ? downsampleRgbaGrid(rgba, width, height)
      : rgba

  const totalPixels = Math.floor(pixels.length / 4)
  if (totalPixels === 0) {
    return presetToResolvedPalette(fallback)
  }

  const pixelStep = Math.max(1, Math.floor(totalPixels / MAX_SAMPLE_PIXELS))
  const buckets = new Map<number, ColorBucket>()

  for (let p = 0; p < totalPixels; p += pixelStep) {
    const i = p * 4
    const a = pixels[i + 3]
    if (a < 128) continue

    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]

    // Skip extreme shadows and blown-out highlights
    const maxC = Math.max(r, g, b)
    const minC = Math.min(r, g, b)
    if (maxC < 28 || minC > 235) continue

    // 4-bit per channel quantization (4096 bins)
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const existing = buckets.get(key)
    if (existing) {
      existing.count++
      existing.rSum += r
      existing.gSum += g
      existing.bSum += b
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b })
    }
  }

  if (buckets.size === 0) {
    return presetToResolvedPalette(fallback)
  }

  const candidates: Array<{
    r: number
    g: number
    b: number
    h: number
    s: number
    l: number
    score: number
  }> = []

  for (const bucket of buckets.values()) {
    const r = bucket.rSum / bucket.count
    const g = bucket.gSum / bucket.count
    const b = bucket.bSum / bucket.count
    const [h, s, l] = rgbToHsl(r, g, b)

    // Favor saturated, mid-luminance swatches with meaningful pixel coverage
    if (s < 0.14) continue
    const luminanceFactor = 1 - Math.abs(l - 0.52) * 1.15
    const score =
      Math.pow(bucket.count, 0.55) * (0.25 + s * 1.45) * clamp(luminanceFactor, 0.25, 1.0)
    candidates.push({ r, g, b, h, s, l, score })
  }

  if (candidates.length === 0) {
    return presetToResolvedPalette(fallback)
  }

  candidates.sort((a, b) => b.score - a.score)
  const primary = candidates[0]
  const [accentR, accentG, accentB] = ensureDarkModeReadable(primary.r, primary.g, primary.b, 0.5, 0.64)
  const onPrimary = pickContrastingForeground(accentR, accentG, accentB)

  // Keep foreground accents (glow) in the same hue family as primary so controls never clash
  const [primaryH, primaryS, primaryL] = rgbToHsl(accentR, accentG, accentB)
  const glowRgb = hslToRgb(
    primaryH,
    clamp(primaryS, 0.58, 0.9),
    clamp(Math.max(primaryL + 0.16, 0.72), 0.72, 0.82)
  )

  // Reserve a distinct secondary artwork hue strictly for the ambient bottom backdrop layer
  let ambientBottomRgb: [number, number, number] | null = null
  for (let i = 1; i < candidates.length; i++) {
    const cand = candidates[i]
    if (hueDistanceDeg(primary.h, cand.h) >= 28 && cand.score >= primary.score * 0.25) {
      ambientBottomRgb = ensureDarkModeReadable(cand.r, cand.g, cand.b, 0.52, 0.68)
      break
    }
  }

  if (!ambientBottomRgb) {
    ambientBottomRgb = hslToRgb(primaryH + 0.08, clamp(primaryS, 0.54, 0.88), 0.56)
  }

  return {
    primary: rgbToHex(accentR, accentG, accentB),
    onPrimary,
    glow: rgbToHex(glowRgb[0], glowRgb[1], glowRgb[2]),
    softBg: rgbaString(accentR, accentG, accentB, 0.18),
    border: rgbaString(accentR, accentG, accentB, 0.44),
    ambientTop: rgbaString(accentR, accentG, accentB, 0.3),
    ambientBottom: rgbaString(ambientBottomRgb[0], ambientBottomRgb[1], ambientBottomRgb[2], 0.16),
    isDynamic: true
  }
}

/**
 * Decodes JPEG or PNG image bytes in pure JS, downsamples to <=64x64, and extracts a theme palette.
 */
export function extractThemePaletteFromImageBytes(
  bytes: Uint8Array,
  fallback: AccentPalette
): ResolvedThemePalette {
  if (!bytes || bytes.length < 16) {
    return presetToResolvedPalette(fallback)
  }

  try {
    // JPEG magic: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      const decoded = jpeg.decode(bytes, {
        useTArray: true,
        formatAsRGBA: true,
        tolerantDecoding: true
      })
      if (!decoded || decoded.width <= 0 || decoded.height <= 0 || decoded.data.length === 0) {
        return presetToResolvedPalette(fallback)
      }
      return extractThemePaletteFromPixels(decoded.data, fallback, decoded.width, decoded.height)
    }

    // PNG magic: 89 50 4E 47
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      const ab =
        bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
          ? (bytes.buffer as ArrayBuffer)
          : bytes.slice().buffer
      const png = UPNG.decode(ab)
      const frames = UPNG.toRGBA8(png)
      if (!frames || frames.length === 0 || png.width <= 0 || png.height <= 0) {
        return presetToResolvedPalette(fallback)
      }
      return extractThemePaletteFromPixels(
        new Uint8Array(frames[0]),
        fallback,
        png.width,
        png.height
      )
    }
  } catch {
    return presetToResolvedPalette(fallback)
  }

  return presetToResolvedPalette(fallback)
}

/**
 * Reads an artwork file URI and extracts a cached dynamic theme palette.
 */
export async function extractThemePaletteFromUri(
  uri: string | null,
  fallback: AccentPalette
): Promise<ResolvedThemePalette> {
  if (!uri) {
    return presetToResolvedPalette(fallback)
  }

  const cached = getMemoryCachedArtworkPalette(uri, fallback)
  if (cached) {
    return cached
  }

  try {
    const { File } = await import('expo-file-system')
    const bytes = await new File(uri).bytes()
    const palette = extractThemePaletteFromImageBytes(bytes, fallback)
    seedMemoryArtworkPaletteCache(uri, fallback, palette)
    return palette
  } catch {
    return presetToResolvedPalette(fallback)
  }
}

export function clearArtworkPaletteCache(): void {
  paletteCache.clear()
}
