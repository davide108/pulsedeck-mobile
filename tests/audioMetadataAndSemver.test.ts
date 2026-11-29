import { describe, expect, it } from 'vitest'
import { createMemoryReader, parseAudioMetadata } from '../src/shared/audioMetadata'
import { compareSemver } from '../src/shared/semver'

function encodeSyncSafe(value: number): number[] {
  return [
    (value >>> 21) & 0x7f,
    (value >>> 14) & 0x7f,
    (value >>> 7) & 0x7f,
    value & 0x7f
  ]
}

function u32BEBytes(value: number): number[] {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff
  ]
}

function u32LEBytes(value: number): number[] {
  return [
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff
  ]
}

function asciiBytes(text: string): number[] {
  return Array.from(text, (c) => c.charCodeAt(0) & 0xff)
}

function buildId3v24Frame(id: string, payload: number[]): number[] {
  return [...asciiBytes(id), ...encodeSyncSafe(payload.length), 0, 0, ...payload]
}

function buildMp4Box(type: string, payload: number[]): number[] {
  return [...u32BEBytes(8 + payload.length), ...asciiBytes(type), ...payload]
}

describe('binary audio metadata & duration parser', () => {
  it('parses ID3v2.4 UTF-8/UTF-16 tags, multi-artist values, APIC cover art, and Xing MP3 duration', async () => {
    const fakeJpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, ...asciiBytes('JFIF'), 0, 1, 2, 3, 4, 0xff, 0xd9]
    const tit2 = buildId3v24Frame('TIT2', [3, ...Buffer.from('Rap Game', 'utf8')])
    const tpe1 = buildId3v24Frame('TPE1', [3, ...Buffer.from('D12\u000050 Cent', 'utf8')])
    // UTF-16 LE with BOM for TALB
    const albumBytes = Array.from(Buffer.from('\uFEFF8 Mile OST', 'utf16le'))
    const talb = buildId3v24Frame('TALB', [1, ...albumBytes])
    const apic = buildId3v24Frame('APIC', [
      0,
      ...asciiBytes('image/jpeg'),
      0,
      3,
      ...asciiBytes('Cover'),
      0,
      ...fakeJpeg
    ])

    const tagBody = [...tit2, ...tpe1, ...talb, ...apic]
    const id3Header = [...asciiBytes('ID3'), 4, 0, 0, ...encodeSyncSafe(tagBody.length)]

    // MPEG 1 Layer III, 128 kbps (idx 9), 44100 Hz (idx 0), Stereo (channelMode 0) -> frameSize 417 bytes, 1152 samples/frame
    const mpegHeader = [0xff, 0xfb, 0x90, 0x00]
    const xingFrame = new Uint8Array(417)
    xingFrame.set(mpegHeader, 0)
    // Side info for MPEG1 stereo is 32 bytes -> Xing starts at 4 + 32 = 36
    xingFrame.set(asciiBytes('Xing'), 36)
    xingFrame.set(u32BEBytes(0x01), 40)
    // 1000 frames * 1152 / 44100 ≈ 26.122s
    xingFrame.set(u32BEBytes(1000), 44)

    const secondFrame = new Uint8Array(417)
    secondFrame.set(mpegHeader, 0)

    const fileBytes = new Uint8Array([...id3Header, ...tagBody, ...xingFrame, ...secondFrame])
    const meta = await parseAudioMetadata(createMemoryReader(fileBytes), 'song.mp3')

    expect(meta.title).toBe('Rap Game')
    expect(meta.artist).toBe('D12, 50 Cent')
    expect(meta.album).toBe('8 Mile OST')
    expect(meta.artwork?.mimeType).toBe('image/jpeg')
    expect(meta.artwork?.data.slice(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]))
    expect(meta.duration).toBeCloseTo((1000 * 1152) / 44100, 2)
  })

  it('parses MP4/M4A mvhd duration and ilst tags + cover artwork', async () => {
    const ftyp = buildMp4Box('ftyp', asciiBytes('M4A \x00\x00\x00\x00M4A mp42isom'))

    const mvhdPayload = new Array(20).fill(0)
    // timescale = 1000 at offset 12, duration = 185000 at offset 16 -> 185s
    u32BEBytes(1000).forEach((b, i) => { mvhdPayload[12 + i] = b })
    u32BEBytes(185000).forEach((b, i) => { mvhdPayload[16 + i] = b })
    const mvhd = buildMp4Box('mvhd', mvhdPayload)

    const makeIlstText = (atom: string, text: string) => {
      const dataBox = buildMp4Box('data', [0, 0, 0, 1, 0, 0, 0, 0, ...Buffer.from(text, 'utf8')])
      return buildMp4Box(atom, dataBox)
    }
    const pngBytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2, 3, 4]
    const covr = buildMp4Box('covr', buildMp4Box('data', [0, 0, 0, 14, 0, 0, 0, 0, ...pngBytes]))

    const ilst = buildMp4Box('ilst', [
      ...makeIlstText('\u00a9nam', 'Nightcall'),
      ...makeIlstText('\u00a9ART', 'Kavinsky'),
      ...makeIlstText('\u00a9alb', 'OutRun'),
      ...covr
    ])
    const meta = buildMp4Box('meta', [0, 0, 0, 0, ...ilst])
    const udta = buildMp4Box('udta', meta)
    const moov = buildMp4Box('moov', [...mvhd, ...udta])

    const bytes = new Uint8Array([...ftyp, ...moov])
    const parsed = await parseAudioMetadata(createMemoryReader(bytes), 'nightcall.m4a')

    expect(parsed.title).toBe('Nightcall')
    expect(parsed.artist).toBe('Kavinsky')
    expect(parsed.album).toBe('OutRun')
    expect(parsed.duration).toBeCloseTo(185, 2)
    expect(parsed.artwork?.mimeType).toBe('image/png')
  })

  it('parses FLAC STREAMINFO duration, VORBIS_COMMENT tags, and PICTURE artwork', async () => {
    // STREAMINFO (34 bytes): sampleRate = 44100 (0x0AC44), totalSamples = 44100 * 120 = 5,292,000 -> 120s
    const streamInfo = new Uint8Array(34)
    // bytes 10..12: 20-bit sampleRate 44100 = 0x0AC44 << 4 = 0x0AC440
    streamInfo[10] = 0x0a
    streamInfo[11] = 0xc4
    streamInfo[12] = 0x40
    const totalSamples = 44100 * 120
    const low32 = u32BEBytes(totalSamples >>> 0)
    streamInfo[14] = low32[0]
    streamInfo[15] = low32[1]
    streamInfo[16] = low32[2]
    streamInfo[17] = low32[3]

    const comments = ['TITLE=Midnight City', 'ARTIST=M83', 'ALBUM=Hurry Up']
    const commentBytes: number[] = [
      ...u32LEBytes(4),
      ...asciiBytes('test'),
      ...u32LEBytes(comments.length)
    ]
    for (const c of comments) {
      const b = Array.from(Buffer.from(c, 'utf8'))
      commentBytes.push(...u32LEBytes(b.length), ...b)
    }

    const fakeJpg = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0xff, 0xd9]
    const picBlock = [
      ...u32BEBytes(3),
      ...u32BEBytes(10),
      ...asciiBytes('image/jpeg'),
      ...u32BEBytes(0),
      ...u32BEBytes(100),
      ...u32BEBytes(100),
      ...u32BEBytes(24),
      ...u32BEBytes(0),
      ...u32BEBytes(fakeJpg.length),
      ...fakeJpg
    ]

    const blockHdr = (isLast: boolean, type: number, len: number) => [
      (isLast ? 0x80 : 0) | type,
      (len >>> 16) & 0xff,
      (len >>> 8) & 0xff,
      len & 0xff
    ]

    const bytes = new Uint8Array([
      ...asciiBytes('fLaC'),
      ...blockHdr(false, 0, streamInfo.length),
      ...streamInfo,
      ...blockHdr(false, 4, commentBytes.length),
      ...commentBytes,
      ...blockHdr(true, 6, picBlock.length),
      ...picBlock
    ])

    const parsed = await parseAudioMetadata(createMemoryReader(bytes), 'track.flac')
    expect(parsed.title).toBe('Midnight City')
    expect(parsed.artist).toBe('M83')
    expect(parsed.album).toBe('Hurry Up')
    expect(parsed.duration).toBeCloseTo(120, 2)
    expect(parsed.artwork?.mimeType).toBe('image/jpeg')
  })

  it('parses WAV duration from fmt + data chunks', async () => {
    // byteRate = 176400 (44100 * 2ch * 2bytes), dataSize = 176400 * 90 = 90s
    const fmt = [...asciiBytes('fmt '), ...u32LEBytes(16), 1, 0, 2, 0, ...u32LEBytes(44100), ...u32LEBytes(176400), 4, 0, 16, 0]
    const dataHdr = [...asciiBytes('data'), ...u32LEBytes(176400 * 90)]
    const riffSize = 4 + fmt.length + dataHdr.length
    const wav = new Uint8Array([...asciiBytes('RIFF'), ...u32LEBytes(riffSize), ...asciiBytes('WAVE'), ...fmt, ...dataHdr])

    const parsed = await parseAudioMetadata(createMemoryReader(wav), 'sample.wav')
    expect(parsed.duration).toBeCloseTo(90, 2)
  })
})

describe('semver comparison for GitHub updates', () => {
  it('compares semantic versions accurately', () => {
    expect(compareSemver('v0.1.1', '0.1.0')).toBe(1)
    expect(compareSemver('0.2.0', 'v0.1.9')).toBe(1)
    expect(compareSemver('1.0.0', '0.9.9')).toBe(1)
    expect(compareSemver('v0.1.1', '0.1.1')).toBe(0)
    expect(compareSemver('0.1.0', '0.1.1')).toBe(-1)
  })
})
