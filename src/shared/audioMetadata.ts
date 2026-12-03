import { normalizeArtistString } from './artists'

export interface RandomAccessReader {
  size: number
  read: (offset: number, length: number) => Promise<Uint8Array>
}

export interface EmbeddedArtwork {
  data: Uint8Array
  mimeType: 'image/jpeg' | 'image/png'
}

export interface ParsedAudioMetadata {
  title: string | null
  artist: string | null
  album: string | null
  albumArtist: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
  codec: string | null
  bitrate: number | null
  sampleRate: number | null
  channels: number | null
  duration: number
  artwork: EmbeddedArtwork | null
}

const MAX_TAG_READ_BYTES = 16 * 1024 * 1024

const ID3V1_GENRES = [
  'Blues', 'Classic Rock', 'Country', 'Dance', 'Disco', 'Funk', 'Grunge', 'Hip-Hop',
  'Jazz', 'Metal', 'New Age', 'Oldies', 'Other', 'Pop', 'R&B', 'Rap',
  'Reggae', 'Rock', 'Techno', 'Industrial', 'Alternative', 'Ska', 'Death Metal', 'Pranks',
  'Soundtrack', 'Euro-Techno', 'Ambient', 'Trip-Hop', 'Vocal', 'Jazz+Funk', 'Fusion', 'Trance',
  'Classical', 'Instrumental', 'Acid', 'House', 'Game', 'Sound Clip', 'Gospel', 'Noise',
  'AlternRock', 'Bass', 'Soul', 'Punk', 'Space', 'Meditative', 'Instrumental Pop', 'Instrumental Rock',
  'Ethnic', 'Gothic', 'Darkwave', 'Techno-Industrial', 'Electronic', 'Pop-Folk', 'Eurodance', 'Dream',
  'Southern Rock', 'Comedy', 'Cult', 'Gangsta', 'Top 40', 'Christian Rap', 'Pop/Funk', 'Jungle',
  'Native American', 'Cabaret', 'New Wave', 'Psychadelic', 'Rave', 'Showtunes', 'Trailer', 'Lo-Fi',
  'Tribal', 'Acid Punk', 'Acid Jazz', 'Polka', 'Retro', 'Musical', 'Rock & Roll', 'Hard Rock',
  'Folk', 'Folk-Rock', 'National Folk', 'Swing', 'Fast Fusion', 'Bebop', 'Latin', 'Revival',
  'Celtic', 'Bluegrass', 'Avantgarde', 'Gothic Rock', 'Progressive Rock', 'Psychedelic Rock', 'Symphonic Rock', 'Slow Rock',
  'Big Band', 'Chorus', 'Easy Listening', 'Acoustic', 'Humour', 'Speech', 'Chanson', 'Opera',
  'Chamber Music', 'Sonata', 'Symphony', 'Booty Bass', 'Primus', 'Porn Groove', 'Satire', 'Slow Jam',
  'Club', 'Tango', 'Samba', 'Folklore', 'Ballad', 'Power Ballad', 'Rhythmic Soul', 'Freestyle',
  'Duet', 'Punk Rock', 'Drum Solo', 'A capella', 'Euro-House', 'Dance Hall', 'Goa', 'Drum & Bass',
  'Club-House', 'Hardcore', 'Terror', 'Indie', 'BritPop', 'Negerpunk', 'Polsk Punk', 'Beat',
  'Christian Gangsta Rap', 'Heavy Metal', 'Black Metal', 'Crossover', 'Contemporary Christian', 'Christian Rock', 'Merengue', 'Salsa',
  'Thrash Metal', 'Anime', 'JPop', 'Synthpop'
]

function emptyMetadata(): ParsedAudioMetadata {
  return {
    title: null,
    artist: null,
    album: null,
    albumArtist: null,
    genre: null,
    year: null,
    trackNumber: null,
    codec: null,
    bitrate: null,
    sampleRate: null,
    channels: null,
    duration: 0,
    artwork: null
  }
}

export function createMemoryReader(bytes: Uint8Array): RandomAccessReader {
  return {
    size: bytes.length,
    async read(offset: number, length: number): Promise<Uint8Array> {
      const start = Math.max(0, Math.min(bytes.length, offset))
      const end = Math.max(start, Math.min(bytes.length, start + length))
      return bytes.subarray(start, end)
    }
  }
}

function u16BE(buf: Uint8Array, off: number): number {
  return ((buf[off] << 8) | buf[off + 1]) >>> 0
}

function u16LE(buf: Uint8Array, off: number): number {
  return (buf[off] | (buf[off + 1] << 8)) >>> 0
}

function u24BE(buf: Uint8Array, off: number): number {
  return ((buf[off] << 16) | (buf[off + 1] << 8) | buf[off + 2]) >>> 0
}

function u32BE(buf: Uint8Array, off: number): number {
  return (((buf[off] << 24) >>> 0) + (buf[off + 1] << 16) + (buf[off + 2] << 8) + buf[off + 3]) >>> 0
}

function u32LE(buf: Uint8Array, off: number): number {
  return (buf[off] + (buf[off + 1] << 8) + (buf[off + 2] << 16) + ((buf[off + 3] << 24) >>> 0)) >>> 0
}

function u64BE(buf: Uint8Array, off: number): number {
  const hi = u32BE(buf, off)
  const lo = u32BE(buf, off + 4)
  return hi * 4294967296 + lo
}

function u64LE(buf: Uint8Array, off: number): number {
  const lo = u32LE(buf, off)
  const hi = u32LE(buf, off + 4)
  return hi * 4294967296 + lo
}

function syncSafe32(buf: Uint8Array, off: number): number {
  return (
    ((buf[off] & 0x7f) << 21) |
    ((buf[off + 1] & 0x7f) << 14) |
    ((buf[off + 2] & 0x7f) << 7) |
    (buf[off + 3] & 0x7f)
  ) >>> 0
}

function readAscii(buf: Uint8Array, start: number, end: number): string {
  let out = ''
  const limit = Math.min(buf.length, end)
  for (let i = start; i < limit; i++) {
    out += String.fromCharCode(buf[i])
  }
  return out
}

function decodeLatin1(buf: Uint8Array): string {
  let out = ''
  for (let i = 0; i < buf.length; i++) {
    out += String.fromCharCode(buf[i])
  }
  return out
}

function decodeUtf8(buf: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    try {
      return new TextDecoder('utf-8').decode(buf)
    } catch {
      // Fallback below
    }
  }
  let out = ''
  let i = 0
  while (i < buf.length) {
    const c = buf[i++]
    if (c < 0x80) {
      out += String.fromCharCode(c)
    } else if ((c & 0xe0) === 0xc0 && i < buf.length) {
      const c2 = buf[i++]
      out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f))
    } else if ((c & 0xf0) === 0xe0 && i + 1 < buf.length) {
      const c2 = buf[i++]
      const c3 = buf[i++]
      out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f))
    } else if ((c & 0xf8) === 0xf0 && i + 2 < buf.length) {
      const c2 = buf[i++]
      const c3 = buf[i++]
      const c4 = buf[i++]
      const cp =
        (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) - 0x10000
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff))
    } else {
      out += '\uFFFD'
    }
  }
  return out
}

function decodeUtf16(buf: Uint8Array, defaultBigEndian: boolean): string {
  if (buf.length < 2) return ''
  let bigEndian = defaultBigEndian
  let start = 0
  if (buf[0] === 0xfe && buf[1] === 0xff) {
    bigEndian = true
    start = 2
  } else if (buf[0] === 0xff && buf[1] === 0xfe) {
    bigEndian = false
    start = 2
  }
  let out = ''
  for (let i = start; i + 1 < buf.length; i += 2) {
    const code = bigEndian ? (buf[i] << 8) | buf[i + 1] : buf[i] | (buf[i + 1] << 8)
    if (code === 0) {
      out += '\u0000'
    } else {
      out += String.fromCharCode(code)
    }
  }
  return out
}

function decodeId3Text(encoding: number, bytes: Uint8Array, joinNulls = false): string {
  let raw = ''
  if (encoding === 0) raw = decodeLatin1(bytes)
  else if (encoding === 1) raw = decodeUtf16(bytes, false)
  else if (encoding === 2) raw = decodeUtf16(bytes, true)
  else raw = decodeUtf8(bytes)

  const parts = raw
    .split('\u0000')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  if (parts.length === 0) return ''
  return joinNulls ? parts.join(', ') : parts[0]
}

function parseYearValue(raw: string | null | undefined): number | null {
  if (!raw) return null
  const match = /\b((?:19|20)\d{2})\b/.exec(raw.trim()) ?? /^(\d{4})/.exec(raw.trim())
  if (!match) return null
  const parsed = Number.parseInt(match[1], 10)
  return parsed >= 1000 && parsed <= 2999 ? parsed : null
}

function parseTrackNumberValue(raw: string | null | undefined): number | null {
  if (!raw) return null
  const match = /^\s*0*(\d+)(?:\s*\/\s*\d+)?/.exec(raw)
  if (!match) return null
  const parsed = Number.parseInt(match[1], 10)
  return parsed > 0 && parsed <= 9999 ? parsed : null
}

function cleanId3Genre(raw: string | null | undefined): string | null {
  if (!raw) return null
  let text = raw.trim()
  if (!text) return null
  const parenMatch = /^\((\d+)\)\s*(.*)$/.exec(text)
  if (parenMatch) {
    const trailing = parenMatch[2].trim()
    if (trailing) {
      text = trailing
    } else {
      const idx = Number.parseInt(parenMatch[1], 10)
      text = ID3V1_GENRES[idx] ?? ''
    }
  } else if (/^\d+$/.test(text)) {
    const idx = Number.parseInt(text, 10)
    if (idx >= 0 && idx < ID3V1_GENRES.length) {
      text = ID3V1_GENRES[idx]
    }
  }
  return text.trim() || null
}

function estimateBitrateKbps(byteCount: number, durationSec: number): number | null {
  if (!Number.isFinite(byteCount) || !Number.isFinite(durationSec) || byteCount <= 0 || durationSec <= 0) {
    return null
  }
  const kbps = Math.round((byteCount * 8) / (durationSec * 1000))
  return Number.isFinite(kbps) && kbps > 0 ? kbps : null
}

function removeUnsync(bytes: Uint8Array): Uint8Array {
  let hasUnsync = false
  for (let i = 0; i + 1 < bytes.length; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0x00) {
      hasUnsync = true
      break
    }
  }
  if (!hasUnsync) return bytes
  const out: number[] = []
  for (let i = 0; i < bytes.length; i++) {
    out.push(bytes[i])
    if (bytes[i] === 0xff && i + 1 < bytes.length && bytes[i + 1] === 0x00) {
      i++
    }
  }
  return new Uint8Array(out)
}

function detectImageFromBytes(raw: Uint8Array): EmbeddedArtwork | null {
  if (raw.length < 16) return null
  // Check exact start first, then scan first 64 bytes for JPEG/PNG magic signature
  const limit = Math.min(raw.length - 8, 64)
  for (let i = 0; i <= limit; i++) {
    if (raw[i] === 0xff && raw[i + 1] === 0xd8 && raw[i + 2] === 0xff) {
      return { data: i === 0 ? raw : raw.subarray(i), mimeType: 'image/jpeg' }
    }
    if (
      raw[i] === 0x89 &&
      raw[i + 1] === 0x50 &&
      raw[i + 2] === 0x4e &&
      raw[i + 3] === 0x47
    ) {
      return { data: i === 0 ? raw : raw.subarray(i), mimeType: 'image/png' }
    }
  }
  return null
}

function findNullTerminator(buf: Uint8Array, start: number, encoding: number): number {
  if (encoding === 1 || encoding === 2) {
    for (let i = start; i + 1 < buf.length; i += 2) {
      if (buf[i] === 0 && buf[i + 1] === 0) return i + 2
    }
    return buf.length
  }
  for (let i = start; i < buf.length; i++) {
    if (buf[i] === 0) return i + 1
  }
  return buf.length
}

function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '')
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const lookup = new Int16Array(256).fill(-1)
  for (let i = 0; i < alphabet.length; i++) {
    lookup[alphabet.charCodeAt(i)] = i
  }
  const len = clean.length
  let padding = 0
  if (len >= 2 && clean[len - 1] === '=') padding++
  if (len >= 2 && clean[len - 2] === '=') padding++
  const out = new Uint8Array(Math.max(0, Math.floor((len * 3) / 4) - padding))
  let outIdx = 0
  for (let i = 0; i + 3 < len; i += 4) {
    const a = lookup[clean.charCodeAt(i)]
    const b = lookup[clean.charCodeAt(i + 1)]
    const c = clean[i + 2] === '=' ? 0 : lookup[clean.charCodeAt(i + 2)]
    const d = clean[i + 3] === '=' ? 0 : lookup[clean.charCodeAt(i + 3)]
    if (a < 0 || b < 0 || c < 0 || d < 0) break
    const triple = (a << 18) | (b << 12) | (c << 6) | d
    if (outIdx < out.length) out[outIdx++] = (triple >> 16) & 0xff
    if (outIdx < out.length) out[outIdx++] = (triple >> 8) & 0xff
    if (outIdx < out.length) out[outIdx++] = triple & 0xff
  }
  return out
}

function parseFlacPictureBlock(block: Uint8Array): { pictureType: number; artwork: EmbeddedArtwork | null } {
  if (block.length < 32) return { pictureType: 0, artwork: null }
  let pos = 0
  const pictureType = u32BE(block, pos)
  pos += 4
  const mimeLen = u32BE(block, pos)
  pos += 4 + mimeLen
  if (pos + 4 > block.length) return { pictureType, artwork: null }
  const descLen = u32BE(block, pos)
  pos += 4 + descLen + 16 // skip width, height, colorDepth, indexedColors
  if (pos + 4 > block.length) return { pictureType, artwork: null }
  const dataLen = u32BE(block, pos)
  pos += 4
  if (pos + dataLen > block.length) {
    return { pictureType, artwork: detectImageFromBytes(block.subarray(pos)) }
  }
  return {
    pictureType,
    artwork: detectImageFromBytes(block.subarray(pos, pos + dataLen))
  }
}

interface Id3ParseResult {
  title: string | null
  artist: string | null
  albumArtist: string | null
  album: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
  artwork: EmbeddedArtwork | null
  tagTotalSize: number
}

function parseId3v2Buffer(buf: Uint8Array, maxTagSize: number): Id3ParseResult {
  const empty: Id3ParseResult = {
    title: null,
    artist: null,
    albumArtist: null,
    album: null,
    genre: null,
    year: null,
    trackNumber: null,
    artwork: null,
    tagTotalSize: 0
  }
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) {
    return empty
  }

  const version = buf[3]
  const tagFlags = buf[5]
  const bodySize = syncSafe32(buf, 6)
  const tagTotalSize = Math.min(maxTagSize, 10 + bodySize)
  const parseLimit = Math.min(buf.length, tagTotalSize)

  let data = buf.subarray(10, parseLimit)
  if (version < 4 && (tagFlags & 0x80) !== 0) {
    data = removeUnsync(data)
  }

  let offset = 0
  // Skip ID3v2.3 / 2.4 extended header if present
  if ((tagFlags & 0x40) !== 0 && data.length >= 4) {
    if (version === 4) {
      const extSize = syncSafe32(data, 0)
      offset = Math.min(data.length, Math.max(4, extSize))
    } else if (version === 3) {
      const extSize = u32BE(data, 0)
      offset = Math.min(data.length, 4 + extSize)
    }
  }

  let title: string | null = null
  const artists: string[] = []
  const albumArtists: string[] = []
  let album: string | null = null
  let genre: string | null = null
  let year: number | null = null
  let trackNumber: number | null = null
  let artwork: EmbeddedArtwork | null = null
  let artworkPriority = -1

  while (offset < data.length) {
    if (data[offset] === 0) break

    let frameId = ''
    let frameSize = 0
    let frameFlags = 0
    let headerLen = 0

    if (version === 2) {
      if (offset + 6 > data.length) break
      frameId = readAscii(data, offset, offset + 3)
      frameSize = u24BE(data, offset + 3)
      headerLen = 6
    } else {
      if (offset + 10 > data.length) break
      frameId = readAscii(data, offset, offset + 4)
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break
      if (version === 4) {
        const ss = syncSafe32(data, offset + 4)
        const raw = u32BE(data, offset + 4)
        // Prefer synchsafe per spec; if invalid or points to non-ASCII next frame, fallback to raw u32BE
        const ssNext = offset + 10 + ss
        const rawNext = offset + 10 + raw
        if (
          ss !== raw &&
          raw <= data.length - offset - 10 &&
          ssNext + 4 <= data.length &&
          !/^[A-Z0-9]{4}$/.test(readAscii(data, ssNext, ssNext + 4)) &&
          rawNext + 4 <= data.length &&
          /^[A-Z0-9]{4}$/.test(readAscii(data, rawNext, rawNext + 4))
        ) {
          frameSize = raw
        } else {
          frameSize = ss
        }
      } else {
        frameSize = u32BE(data, offset + 4)
      }
      frameFlags = u16BE(data, offset + 8)
      headerLen = 10
    }

    if (frameSize <= 0 || offset + headerLen + frameSize > data.length) {
      // If an oversized APIC is clipped by MAX_TAG_READ_BYTES, still attempt partial recovery
      if (
        (frameId === 'APIC' || frameId === 'PIC') &&
        offset + headerLen < data.length &&
        !artwork
      ) {
        frameSize = data.length - offset - headerLen
      } else {
        break
      }
    }

    let payload = data.subarray(offset + headerLen, offset + headerLen + frameSize)
    offset += headerLen + frameSize

    if (version === 4 && (frameFlags & 0x02) !== 0) {
      payload = removeUnsync(payload)
    }

    if (payload.length < 2) continue

    if (frameId === 'TIT2' || frameId === 'TT2') {
      const val = decodeId3Text(payload[0], payload.subarray(1))
      if (val) title = val
    } else if (frameId === 'TPE1' || frameId === 'TP1') {
      const val = decodeId3Text(payload[0], payload.subarray(1), true)
      if (val) artists.push(val)
    } else if (frameId === 'TPE2' || frameId === 'TP2') {
      const val = decodeId3Text(payload[0], payload.subarray(1), true)
      if (val) albumArtists.push(val)
    } else if (frameId === 'TALB' || frameId === 'TAL') {
      const val = decodeId3Text(payload[0], payload.subarray(1))
      if (val) album = val
    } else if (frameId === 'TCON' || frameId === 'TCO') {
      const val = cleanId3Genre(decodeId3Text(payload[0], payload.subarray(1), true))
      if (val) genre = val
    } else if (frameId === 'TDRC' || frameId === 'TYER' || frameId === 'TYE') {
      const parsedYear = parseYearValue(decodeId3Text(payload[0], payload.subarray(1)))
      if (parsedYear && (!year || frameId === 'TDRC')) year = parsedYear
    } else if (frameId === 'TRCK' || frameId === 'TRK') {
      const parsedTrack = parseTrackNumberValue(decodeId3Text(payload[0], payload.subarray(1)))
      if (parsedTrack) trackNumber = parsedTrack
    } else if (frameId === 'APIC' && payload.length > 4) {
      const enc = payload[0]
      const mimeEnd = findNullTerminator(payload, 1, 0)
      if (mimeEnd < payload.length) {
        const picType = payload[mimeEnd]
        const descEnd = findNullTerminator(payload, mimeEnd + 1, enc)
        const parsedImg = detectImageFromBytes(payload.subarray(descEnd))
        if (parsedImg) {
          const prio = picType === 3 ? 2 : 1
          if (prio > artworkPriority) {
            artwork = parsedImg
            artworkPriority = prio
          }
        }
      }
    } else if (frameId === 'PIC' && payload.length > 6) {
      const enc = payload[0]
      const picType = payload[4]
      const descEnd = findNullTerminator(payload, 5, enc)
      const parsedImg = detectImageFromBytes(payload.subarray(descEnd))
      if (parsedImg) {
        const prio = picType === 3 ? 2 : 1
        if (prio > artworkPriority) {
          artwork = parsedImg
          artworkPriority = prio
        }
      }
    }
  }

  return {
    title,
    artist: artists.length > 0 ? normalizeArtistString(artists.join(', ')) : null,
    albumArtist: albumArtists.length > 0 ? normalizeArtistString(albumArtists.join(', ')) : null,
    album,
    genre,
    year,
    trackNumber,
    artwork,
    tagTotalSize
  }
}

const BITRATES_V1_L1 = [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0]
const BITRATES_V1_L2 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0]
const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
const BITRATES_V2_L1 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0]
const BITRATES_V2_L23 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
const SAMPLE_RATES_V1 = [44100, 48000, 32000, 0]
const SAMPLE_RATES_V2 = [22050, 24000, 16000, 0]
const SAMPLE_RATES_V25 = [11025, 12000, 8000, 0]

interface MpegHeaderInfo {
  versionBits: number
  layerBits: number
  bitrateKbps: number
  sampleRate: number
  channelMode: number
  samplesPerFrame: number
  frameSize: number
}

function decodeMpegHeader(hdr: number): MpegHeaderInfo | null {
  if (((hdr & 0xffe00000) >>> 0) !== 0xffe00000) return null
  const versionBits = (hdr >>> 19) & 0x03
  const layerBits = (hdr >>> 17) & 0x03
  const bitrateIdx = (hdr >>> 12) & 0x0f
  const sampleRateIdx = (hdr >>> 10) & 0x03
  const padding = (hdr >>> 9) & 0x01
  const channelMode = (hdr >>> 6) & 0x03

  if (versionBits === 1 || layerBits === 0 || bitrateIdx === 0 || bitrateIdx === 15 || sampleRateIdx === 3) {
    return null
  }

  const sampleRate =
    versionBits === 3
      ? SAMPLE_RATES_V1[sampleRateIdx]
      : versionBits === 2
        ? SAMPLE_RATES_V2[sampleRateIdx]
        : SAMPLE_RATES_V25[sampleRateIdx]
  if (sampleRate <= 0) return null

  let bitrateKbps = 0
  if (versionBits === 3) {
    bitrateKbps =
      layerBits === 3
        ? BITRATES_V1_L1[bitrateIdx]
        : layerBits === 2
          ? BITRATES_V1_L2[bitrateIdx]
          : BITRATES_V1_L3[bitrateIdx]
  } else {
    bitrateKbps = layerBits === 3 ? BITRATES_V2_L1[bitrateIdx] : BITRATES_V2_L23[bitrateIdx]
  }
  if (bitrateKbps <= 0) return null

  let samplesPerFrame = 1152
  let frameSize = 0
  if (layerBits === 3) {
    samplesPerFrame = 384
    frameSize = Math.floor((12 * bitrateKbps * 1000) / sampleRate + padding) * 4
  } else if (layerBits === 2) {
    samplesPerFrame = 1152
    frameSize = Math.floor((144 * bitrateKbps * 1000) / sampleRate) + padding
  } else {
    samplesPerFrame = versionBits === 3 ? 1152 : 576
    const coef = versionBits === 3 ? 144 : 72
    frameSize = Math.floor((coef * bitrateKbps * 1000) / sampleRate) + padding
  }

  if (frameSize < 24) return null
  return {
    versionBits,
    layerBits,
    bitrateKbps,
    sampleRate,
    channelMode,
    samplesPerFrame,
    frameSize
  }
}

interface Mp3AudioProperties {
  duration: number
  codec: string
  bitrate: number | null
  sampleRate: number | null
  channels: number | null
}

function inspectMp3Audio(slice: Uint8Array, totalAudioBytes: number): Mp3AudioProperties {
  for (let i = 0; i + 40 < slice.length; i++) {
    if (slice[i] !== 0xff || (slice[i + 1] & 0xe0) !== 0xe0) continue
    const hdr = u32BE(slice, i)
    const info = decodeMpegHeader(hdr)
    if (!info) continue

    // Verify next frame sync word if inside buffer to avoid false sync matches
    const nextOff = i + info.frameSize
    if (nextOff + 4 <= slice.length) {
      const nextInfo = decodeMpegHeader(u32BE(slice, nextOff))
      if (!nextInfo) continue
    }

    const codec = info.layerBits === 3 ? 'MP1' : info.layerBits === 2 ? 'MP2' : 'MP3'
    const channels = info.channelMode === 3 ? 1 : 2
    const sampleRate = info.sampleRate

    const sideInfo =
      info.versionBits === 3
        ? info.channelMode === 3
          ? 17
          : 32
        : info.channelMode === 3
          ? 9
          : 17

    const xingOff = i + 4 + sideInfo
    if (xingOff + 16 <= slice.length) {
      const tag = readAscii(slice, xingOff, xingOff + 4)
      if (tag === 'Xing' || tag === 'Info') {
        const flags = u32BE(slice, xingOff + 4)
        if ((flags & 0x01) !== 0) {
          const frameCount = u32BE(slice, xingOff + 8)
          if (frameCount > 0) {
            const duration = (frameCount * info.samplesPerFrame) / info.sampleRate
            const estimated = estimateBitrateKbps(totalAudioBytes, duration)
            return {
              duration,
              codec,
              bitrate: estimated && estimated >= 8 ? estimated : info.bitrateKbps,
              sampleRate,
              channels
            }
          }
        }
      }
    }

    const vbriOff = i + 4 + 32
    if (vbriOff + 18 <= slice.length && readAscii(slice, vbriOff, vbriOff + 4) === 'VBRI') {
      const frameCount = u32BE(slice, vbriOff + 14)
      if (frameCount > 0) {
        const duration = (frameCount * info.samplesPerFrame) / info.sampleRate
        const estimated = estimateBitrateKbps(totalAudioBytes, duration)
        return {
          duration,
          codec,
          bitrate: estimated && estimated >= 8 ? estimated : info.bitrateKbps,
          sampleRate,
          channels
        }
      }
    }

    const duration = totalAudioBytes > 0 ? (totalAudioBytes * 8) / (info.bitrateKbps * 1000) : 0
    return {
      duration,
      codec,
      bitrate: info.bitrateKbps,
      sampleRate,
      channels
    }
  }
  return {
    duration: 0,
    codec: 'MP3',
    bitrate: null,
    sampleRate: null,
    channels: null
  }
}

function parseId3v1Tail(tail: Uint8Array): {
  title: string | null
  artist: string | null
  album: string | null
  year: number | null
  trackNumber: number | null
  genre: string | null
  hasId3v1: boolean
} {
  if (tail.length < 128) {
    return {
      title: null,
      artist: null,
      album: null,
      year: null,
      trackNumber: null,
      genre: null,
      hasId3v1: false
    }
  }
  const block = tail.subarray(tail.length - 128)
  if (readAscii(block, 0, 3) !== 'TAG') {
    return {
      title: null,
      artist: null,
      album: null,
      year: null,
      trackNumber: null,
      genre: null,
      hasId3v1: false
    }
  }
  const clean = (s: Uint8Array) => decodeLatin1(s).replace(/\u0000.*$/, '').trim() || null
  const trackNumber = block[125] === 0 && block[126] > 0 ? block[126] : null
  const genreIdx = block[127]
  const genre = genreIdx < ID3V1_GENRES.length ? ID3V1_GENRES[genreIdx] : null
  return {
    title: clean(block.subarray(3, 33)),
    artist: clean(block.subarray(33, 63)),
    album: clean(block.subarray(63, 93)),
    year: parseYearValue(clean(block.subarray(93, 97))),
    trackNumber,
    genre,
    hasId3v1: true
  }
}

async function parseMp3(reader: RandomAccessReader): Promise<ParsedAudioMetadata> {
  const head = await reader.read(0, 10)
  let id3Result: Id3ParseResult = {
    title: null,
    artist: null,
    albumArtist: null,
    album: null,
    genre: null,
    year: null,
    trackNumber: null,
    artwork: null,
    tagTotalSize: 0
  }

  if (head.length >= 10 && readAscii(head, 0, 3) === 'ID3') {
    const fullSize = 10 + syncSafe32(head, 6)
    const toRead = Math.min(reader.size, Math.min(fullSize, MAX_TAG_READ_BYTES))
    const tagBuf = await reader.read(0, toRead)
    id3Result = parseId3v2Buffer(tagBuf, fullSize)
    id3Result.tagTotalSize = Math.min(reader.size, fullSize)
  }

  const tailSize = Math.min(reader.size, 128)
  const tail = tailSize === 128 ? await reader.read(reader.size - 128, 128) : new Uint8Array(0)
  const id3v1 = parseId3v1Tail(tail)

  const audioOffset = id3Result.tagTotalSize
  const audioChunk = await reader.read(audioOffset, Math.min(131072, Math.max(0, reader.size - audioOffset)))
  const totalAudioBytes = Math.max(0, reader.size - audioOffset - (id3v1.hasId3v1 ? 128 : 0))
  const audioProps = inspectMp3Audio(audioChunk, totalAudioBytes)
  const duration = Number.isFinite(audioProps.duration) && audioProps.duration > 0 ? audioProps.duration : 0

  return {
    title: id3Result.title ?? id3v1.title,
    artist: id3Result.artist ?? id3Result.albumArtist ?? id3v1.artist,
    album: id3Result.album ?? id3v1.album,
    albumArtist: id3Result.albumArtist,
    genre: id3Result.genre ?? id3v1.genre,
    year: id3Result.year ?? id3v1.year,
    trackNumber: id3Result.trackNumber ?? id3v1.trackNumber,
    codec: audioProps.codec,
    bitrate: audioProps.bitrate ?? estimateBitrateKbps(reader.size, duration),
    sampleRate: audioProps.sampleRate,
    channels: audioProps.channels,
    duration,
    artwork: id3Result.artwork
  }
}

async function parseFlac(reader: RandomAccessReader): Promise<ParsedAudioMetadata> {
  const result: ParsedAudioMetadata = {
    ...emptyMetadata(),
    codec: 'FLAC'
  }

  let offset = 4
  let artworkPriority = -1
  const artists: string[] = []
  const genres: string[] = []
  let albumArtist: string | null = null

  while (offset + 4 <= reader.size) {
    const hdr = await reader.read(offset, 4)
    if (hdr.length < 4) break
    const isLast = (hdr[0] & 0x80) !== 0
    const blockType = hdr[0] & 0x7f
    const blockLen = u24BE(hdr, 1)
    offset += 4

    if (blockLen > 0 && (blockType === 0 || blockType === 4 || blockType === 6) && blockLen <= MAX_TAG_READ_BYTES) {
      const block = await reader.read(offset, blockLen)
      if (blockType === 0 && block.length >= 18) {
        const sampleRate = ((block[10] << 12) | (block[11] << 4) | (block[12] >>> 4)) >>> 0
        const channels = ((block[12] >>> 1) & 0x07) + 1
        const totalSamples = (block[13] & 0x0f) * 4294967296 + u32BE(block, 14)
        if (sampleRate > 0) result.sampleRate = sampleRate
        if (channels > 0) result.channels = channels
        if (sampleRate > 0 && totalSamples > 0) {
          result.duration = totalSamples / sampleRate
        }
      } else if (blockType === 4 && block.length >= 8) {
        const vendorLen = u32LE(block, 0)
        let pos = 4 + vendorLen
        if (pos + 4 <= block.length) {
          const count = u32LE(block, pos)
          pos += 4
          for (let i = 0; i < count && pos + 4 <= block.length; i++) {
            const len = u32LE(block, pos)
            pos += 4
            if (pos + len > block.length) break
            const comment = decodeUtf8(block.subarray(pos, pos + len))
            pos += len
            const eq = comment.indexOf('=')
            if (eq === -1) continue
            const key = comment.slice(0, eq).trim().toUpperCase()
            const val = comment.slice(eq + 1).trim()
            if (!val) continue
            if (key === 'TITLE' && !result.title) result.title = val
            else if (key === 'ARTIST') artists.push(val)
            else if ((key === 'ALBUMARTIST' || key === 'ALBUM ARTIST') && !albumArtist) albumArtist = val
            else if (key === 'ALBUM' && !result.album) result.album = val
            else if (key === 'GENRE') genres.push(val)
            else if ((key === 'DATE' || key === 'YEAR') && !result.year) result.year = parseYearValue(val)
            else if ((key === 'TRACKNUMBER' || key === 'TRACK') && !result.trackNumber) {
              result.trackNumber = parseTrackNumberValue(val)
            } else if (key === 'METADATA_BLOCK_PICTURE') {
              const pic = parseFlacPictureBlock(decodeBase64(val))
              if (pic.artwork) {
                const prio = pic.pictureType === 3 ? 2 : 1
                if (prio > artworkPriority) {
                  result.artwork = pic.artwork
                  artworkPriority = prio
                }
              }
            }
          }
        }
      } else if (blockType === 6) {
        const pic = parseFlacPictureBlock(block)
        if (pic.artwork) {
          const prio = pic.pictureType === 3 ? 2 : 1
          if (prio > artworkPriority) {
            result.artwork = pic.artwork
            artworkPriority = prio
          }
        }
      }
    }

    offset += blockLen
    if (isLast) break
  }

  result.albumArtist = albumArtist
  if (artists.length > 0) result.artist = artists.join(', ')
  else if (albumArtist) result.artist = albumArtist
  if (genres.length > 0) result.genre = genres.join(', ')
  if (result.duration > 0) {
    result.bitrate = estimateBitrateKbps(reader.size, result.duration)
  }

  return result
}

const MP4_AUDIO_CODECS: Record<string, string> = {
  mp4a: 'AAC',
  alac: 'ALAC',
  fLaC: 'FLAC',
  Opus: 'Opus',
  'ac-3': 'AC-3',
  'ec-3': 'E-AC-3',
  samr: 'AMR',
  sawb: 'AMR-WB'
}

async function parseMp4(reader: RandomAccessReader, filenameHint = ''): Promise<ParsedAudioMetadata> {
  const result = emptyMetadata()
  const artists: string[] = []
  const albumArtists: string[] = []

  const readBoxes = async (
    start: number,
    end: number,
    handler: (type: string, payloadStart: number, boxEnd: number) => Promise<void>
  ) => {
    let pos = start
    while (pos + 8 <= end) {
      const hdr = await reader.read(pos, 16)
      if (hdr.length < 8) break
      let boxSize = u32BE(hdr, 0)
      const boxType = readAscii(hdr, 4, 8)
      let payloadStart = pos + 8
      if (boxSize === 1) {
        if (hdr.length < 16) break
        boxSize = u64BE(hdr, 8)
        payloadStart = pos + 16
      } else if (boxSize === 0) {
        boxSize = end - pos
      }
      if (boxSize < 8 || pos + boxSize > end) break
      const boxEnd = pos + boxSize
      await handler(boxType, payloadStart, boxEnd)
      pos = boxEnd
    }
  }

  const parseIlst = async (start: number, end: number) => {
    await readBoxes(start, end, async (atomType, atomPayloadStart, atomEnd) => {
      if (atomEnd - atomPayloadStart > MAX_TAG_READ_BYTES) return
      const dataBuf = await reader.read(atomPayloadStart, atomEnd - atomPayloadStart)
      if (dataBuf.length < 16 || readAscii(dataBuf, 4, 8) !== 'data') return
      const valueBytes = dataBuf.subarray(16)
      if (atomType === '\u00a9nam') {
        const val = decodeUtf8(valueBytes).trim()
        if (val) result.title = val
      } else if (atomType === '\u00a9ART') {
        const val = decodeUtf8(valueBytes).trim()
        if (val) artists.push(val)
      } else if (atomType === 'aART') {
        const val = decodeUtf8(valueBytes).trim()
        if (val) albumArtists.push(val)
      } else if (atomType === '\u00a9alb') {
        const val = decodeUtf8(valueBytes).trim()
        if (val) result.album = val
      } else if (atomType === '\u00a9gen') {
        const val = decodeUtf8(valueBytes).trim()
        if (val) result.genre = val
      } else if (atomType === 'gnre' && valueBytes.length >= 2 && !result.genre) {
        const idx = u16BE(valueBytes, 0) - 1
        if (idx >= 0 && idx < ID3V1_GENRES.length) {
          result.genre = ID3V1_GENRES[idx]
        }
      } else if (atomType === '\u00a9day') {
        const parsedYear = parseYearValue(decodeUtf8(valueBytes))
        if (parsedYear) result.year = parsedYear
      } else if (atomType === 'trkn' && valueBytes.length >= 4) {
        const trackNum = u16BE(valueBytes, 2)
        if (trackNum > 0) result.trackNumber = trackNum
      } else if (atomType === 'covr' && !result.artwork) {
        result.artwork = detectImageFromBytes(valueBytes)
      }
    })
  }

  await readBoxes(0, reader.size, async (topType, topPayloadStart, topEnd) => {
    if (topType !== 'moov') return
    await readBoxes(topPayloadStart, topEnd, async (moovChild, childPayloadStart, childEnd) => {
      if (moovChild === 'mvhd') {
        const mvhd = await reader.read(childPayloadStart, Math.min(36, childEnd - childPayloadStart))
        if (mvhd.length >= 20) {
          const ver = mvhd[0]
          if (ver === 0 && mvhd.length >= 20) {
            const timescale = u32BE(mvhd, 12)
            const dur = u32BE(mvhd, 16)
            if (timescale > 0 && dur > 0) result.duration = dur / timescale
          } else if (ver === 1 && mvhd.length >= 32) {
            const timescale = u32BE(mvhd, 20)
            const dur = u64BE(mvhd, 24)
            if (timescale > 0 && dur > 0) result.duration = dur / timescale
          }
        }
      } else if (moovChild === 'trak' && !result.codec) {
        await readBoxes(childPayloadStart, childEnd, async (trakChild, tStart, tEnd) => {
          if (trakChild !== 'mdia') return
          await readBoxes(tStart, tEnd, async (mdiaChild, mStart, mEnd) => {
            if (mdiaChild !== 'minf') return
            await readBoxes(mStart, mEnd, async (minfChild, minfStart, minfEnd) => {
              if (minfChild !== 'stbl') return
              await readBoxes(minfStart, minfEnd, async (stblChild, stsdStart, stsdEnd) => {
                if (stblChild !== 'stsd' || stsdStart + 8 > stsdEnd) return
                const stsd = await reader.read(stsdStart, Math.min(96, stsdEnd - stsdStart))
                if (stsd.length < 44) return
                const entryType = readAscii(stsd, 12, 16)
                const mappedCodec = MP4_AUDIO_CODECS[entryType]
                if (!mappedCodec) return
                result.codec = mappedCodec
                const channels = u16BE(stsd, 32)
                const sampleRate = u32BE(stsd, 40) >>> 16
                if (channels > 0) result.channels = channels
                if (sampleRate > 0) result.sampleRate = sampleRate
              })
            })
          })
        })
      } else if (moovChild === 'udta') {
        await readBoxes(childPayloadStart, childEnd, async (udtaChild, uPayloadStart, uEnd) => {
          if (udtaChild === 'meta' && uPayloadStart + 4 <= uEnd) {
            await readBoxes(uPayloadStart + 4, uEnd, async (metaChild, mPayloadStart, mEnd) => {
              if (metaChild === 'ilst') await parseIlst(mPayloadStart, mEnd)
            })
          }
        })
      } else if (moovChild === 'meta' && childPayloadStart + 4 <= childEnd) {
        await readBoxes(childPayloadStart + 4, childEnd, async (metaChild, mPayloadStart, mEnd) => {
          if (metaChild === 'ilst') await parseIlst(mPayloadStart, mEnd)
        })
      }
    })
  })

  if (!result.codec) {
    const lower = filenameHint.toLowerCase()
    result.codec = lower.endsWith('.mp4') ? 'MP4' : 'AAC'
  }
  const normalizedAlbumArtist =
    albumArtists.length > 0 ? normalizeArtistString(albumArtists.join(', ')) : null
  result.albumArtist = normalizedAlbumArtist
  if (artists.length > 0) {
    result.artist = normalizeArtistString(artists.join(', '))
  } else if (normalizedAlbumArtist) {
    result.artist = normalizedAlbumArtist
  }
  if (result.duration > 0) {
    result.bitrate = estimateBitrateKbps(reader.size, result.duration)
  }
  return result
}

async function parseOgg(reader: RandomAccessReader): Promise<ParsedAudioMetadata> {
  const result = emptyMetadata()

  const head = await reader.read(0, Math.min(reader.size, 524288))
  const packets: Uint8Array[] = []
  let curParts: Uint8Array[] = []
  let pos = 0

  while (pos + 27 <= head.length && packets.length < 2) {
    if (readAscii(head, pos, pos + 4) !== 'OggS') break
    const segCount = head[pos + 26]
    if (pos + 27 + segCount > head.length) break
    let bodyOffset = pos + 27 + segCount
    for (let s = 0; s < segCount; s++) {
      const segLen = head[pos + 27 + s]
      if (bodyOffset + segLen > head.length) {
        bodyOffset = head.length
        break
      }
      curParts.push(head.subarray(bodyOffset, bodyOffset + segLen))
      bodyOffset += segLen
      if (segLen < 255) {
        const total = curParts.reduce((sum, p) => sum + p.length, 0)
        const combined = new Uint8Array(total)
        let writeOff = 0
        for (const p of curParts) {
          combined.set(p, writeOff)
          writeOff += p.length
        }
        packets.push(combined)
        curParts = []
        if (packets.length >= 2) break
      }
    }
    pos = bodyOffset
  }

  let sampleRate = 0
  let preSkip = 0
  let nominalBitrateKbps: number | null = null
  if (packets.length >= 1) {
    const p0 = packets[0]
    if (p0.length >= 16 && p0[0] === 1 && readAscii(p0, 1, 7) === 'vorbis') {
      result.codec = 'Vorbis'
      if (p0[11] > 0) result.channels = p0[11]
      sampleRate = u32LE(p0, 12)
      if (sampleRate > 0) result.sampleRate = sampleRate
      if (p0.length >= 24) {
        const nom = u32LE(p0, 20)
        if (nom > 0 && nom < 10_000_000) {
          nominalBitrateKbps = Math.round(nom / 1000)
        }
      }
    } else if (p0.length >= 16 && readAscii(p0, 0, 8) === 'OpusHead') {
      result.codec = 'Opus'
      if (p0[9] > 0) result.channels = p0[9]
      sampleRate = 48000
      result.sampleRate = sampleRate
      preSkip = p0[10] | (p0[11] << 8)
    }
  }

  if (packets.length >= 2) {
    const p1 = packets[1]
    let commentOff = -1
    if (p1.length >= 15 && p1[0] === 3 && readAscii(p1, 1, 7) === 'vorbis') commentOff = 7
    else if (p1.length >= 16 && readAscii(p1, 0, 8) === 'OpusTags') commentOff = 8

    if (commentOff >= 0 && commentOff + 4 <= p1.length) {
      const vendorLen = u32LE(p1, commentOff)
      let cPos = commentOff + 4 + vendorLen
      if (cPos + 4 <= p1.length) {
        const count = u32LE(p1, cPos)
        cPos += 4
        const artists: string[] = []
        const genres: string[] = []
        let albumArtist: string | null = null
        for (let i = 0; i < count && cPos + 4 <= p1.length; i++) {
          const len = u32LE(p1, cPos)
          cPos += 4
          if (cPos + len > p1.length) break
          const comment = decodeUtf8(p1.subarray(cPos, cPos + len))
          cPos += len
          const eq = comment.indexOf('=')
          if (eq === -1) continue
          const key = comment.slice(0, eq).trim().toUpperCase()
          const val = comment.slice(eq + 1).trim()
          if (!val) continue
          if (key === 'TITLE' && !result.title) result.title = val
          else if (key === 'ARTIST') artists.push(val)
          else if ((key === 'ALBUMARTIST' || key === 'ALBUM ARTIST') && !albumArtist) albumArtist = val
          else if (key === 'ALBUM' && !result.album) result.album = val
          else if (key === 'GENRE') genres.push(val)
          else if ((key === 'DATE' || key === 'YEAR') && !result.year) result.year = parseYearValue(val)
          else if ((key === 'TRACKNUMBER' || key === 'TRACK') && !result.trackNumber) {
            result.trackNumber = parseTrackNumberValue(val)
          } else if (key === 'METADATA_BLOCK_PICTURE' && !result.artwork) {
            result.artwork = parseFlacPictureBlock(decodeBase64(val)).artwork
          }
        }
        result.albumArtist = albumArtist
        if (artists.length > 0) result.artist = artists.join(', ')
        else if (albumArtist) result.artist = albumArtist
        if (genres.length > 0) result.genre = genres.join(', ')
      }
    }
  }

  if (sampleRate > 0) {
    const tailLen = Math.min(reader.size, 65536)
    const tail = await reader.read(reader.size - tailLen, tailLen)
    for (let i = tail.length - 14; i >= 0; i--) {
      if (
        tail[i] === 0x4f &&
        tail[i + 1] === 0x67 &&
        tail[i + 2] === 0x67 &&
        tail[i + 3] === 0x53
      ) {
        const granule = u64LE(tail, i + 6)
        if (granule > preSkip && Number.isFinite(granule)) {
          result.duration = (granule - preSkip) / sampleRate
          break
        }
      }
    }
  }

  result.bitrate =
    (result.duration > 0 ? estimateBitrateKbps(reader.size, result.duration) : null) ??
    nominalBitrateKbps

  return result
}

async function parseWav(reader: RandomAccessReader): Promise<ParsedAudioMetadata> {
  const result: ParsedAudioMetadata = {
    ...emptyMetadata(),
    codec: 'WAV'
  }
  let byteRate = 0
  let dataBytes = 0
  let pos = 12

  while (pos + 8 <= reader.size) {
    const hdr = await reader.read(pos, 8)
    if (hdr.length < 8) break
    const chunkId = readAscii(hdr, 0, 4)
    const chunkSize = u32LE(hdr, 4)
    const payloadStart = pos + 8
    const paddedEnd = payloadStart + chunkSize + (chunkSize & 1)

    if (chunkId === 'fmt ' && chunkSize >= 16) {
      const fmt = await reader.read(payloadStart, 16)
      if (fmt.length >= 12) {
        const channels = u16LE(fmt, 2)
        const sampleRate = u32LE(fmt, 4)
        byteRate = u32LE(fmt, 8)
        if (channels > 0) result.channels = channels
        if (sampleRate > 0) result.sampleRate = sampleRate
      }
    } else if (chunkId === 'data') {
      dataBytes = chunkSize
    } else if ((chunkId === 'ID3 ' || chunkId === 'id3 ') && chunkSize >= 10 && chunkSize <= MAX_TAG_READ_BYTES) {
      const id3Buf = await reader.read(payloadStart, chunkSize)
      const id3 = parseId3v2Buffer(id3Buf, chunkSize)
      result.title = result.title ?? id3.title
      result.artist = result.artist ?? id3.artist ?? id3.albumArtist
      result.album = result.album ?? id3.album
      result.albumArtist = result.albumArtist ?? id3.albumArtist
      result.genre = result.genre ?? id3.genre
      result.year = result.year ?? id3.year
      result.trackNumber = result.trackNumber ?? id3.trackNumber
      result.artwork = result.artwork ?? id3.artwork
    } else if (chunkId === 'LIST' && chunkSize >= 12 && chunkSize <= 1024 * 1024) {
      const list = await reader.read(payloadStart, chunkSize)
      if (readAscii(list, 0, 4) === 'INFO') {
        let lp = 4
        while (lp + 8 <= list.length) {
          const subId = readAscii(list, lp, lp + 4)
          const subLen = u32LE(list, lp + 4)
          lp += 8
          if (lp + subLen > list.length) break
          const val = decodeUtf8(list.subarray(lp, lp + subLen)).replace(/\u0000+$/, '').trim()
          if (val) {
            if (subId === 'INAM' && !result.title) result.title = val
            else if (subId === 'IART' && !result.artist) result.artist = val
            else if (subId === 'IAAR' && !result.albumArtist) result.albumArtist = val
            else if (subId === 'IPRD' && !result.album) result.album = val
            else if (subId === 'IGNR' && !result.genre) result.genre = val
            else if (subId === 'ICRD' && !result.year) result.year = parseYearValue(val)
            else if ((subId === 'ITRK' || subId === 'IPRT') && !result.trackNumber) {
              result.trackNumber = parseTrackNumberValue(val)
            }
          }
          lp += subLen + (subLen & 1)
        }
      }
    }

    if (paddedEnd <= pos) break
    pos = paddedEnd
  }

  if (byteRate > 0 && dataBytes > 0) {
    result.duration = dataBytes / byteRate
  }
  result.bitrate =
    byteRate > 0
      ? Math.round((byteRate * 8) / 1000)
      : result.duration > 0
        ? estimateBitrateKbps(reader.size, result.duration)
        : null

  return result
}

export async function parseAudioMetadata(
  reader: RandomAccessReader,
  filenameHint = ''
): Promise<ParsedAudioMetadata> {
  if (reader.size < 16) return emptyMetadata()

  const probe = await reader.read(0, 16)
  const magic4 = readAscii(probe, 0, 4)
  const lower = filenameHint.toLowerCase()

  let parsed: ParsedAudioMetadata
  if (magic4 === 'fLaC') {
    parsed = await parseFlac(reader)
  } else if (magic4 === 'OggS') {
    parsed = await parseOgg(reader)
  } else if (magic4 === 'RIFF' && probe.length >= 12 && readAscii(probe, 8, 12) === 'WAVE') {
    parsed = await parseWav(reader)
  } else if (probe.length >= 8 && readAscii(probe, 4, 8) === 'ftyp') {
    parsed = await parseMp4(reader, filenameHint)
  } else if (magic4.startsWith('ID3') || lower.endsWith('.mp3')) {
    parsed = await parseMp3(reader)
  } else if (lower.endsWith('.m4a') || lower.endsWith('.mp4') || lower.endsWith('.aac')) {
    parsed = await parseMp4(reader, filenameHint)
  } else if (lower.endsWith('.flac')) {
    parsed = await parseFlac(reader)
  } else if (lower.endsWith('.ogg') || lower.endsWith('.opus')) {
    parsed = await parseOgg(reader)
  } else if (lower.endsWith('.wav')) {
    parsed = await parseWav(reader)
  } else {
    parsed = await parseMp3(reader)
  }

  if (parsed.artist) {
    parsed.artist = normalizeArtistString(parsed.artist)
  }
  if (parsed.albumArtist) {
    parsed.albumArtist = normalizeArtistString(parsed.albumArtist)
  }
  if (parsed.bitrate === null && parsed.duration > 0 && reader.size > 0) {
    parsed.bitrate = estimateBitrateKbps(reader.size, parsed.duration)
  }
  return parsed
}
