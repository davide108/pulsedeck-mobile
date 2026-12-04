import { describe, expect, it } from 'vitest'
import { createMemoryReader, parseAudioMetadata } from '../src/shared/audioMetadata'
import { APP_VERSION, compareSemver } from '../src/shared/semver'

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

function buildId3v23Frame(id: string, payload: number[]): number[] {
  return [...asciiBytes(id), ...u32BEBytes(payload.length), 0, 0, ...payload]
}

function buildMp4Box(type: string, payload: number[]): number[] {
  return [...u32BEBytes(8 + payload.length), ...asciiBytes(type), ...payload]
}

describe('binary audio metadata & duration parser', () => {
  it('parses ID3v2.4 UTF-8/UTF-16 tags, multi-artist values, APIC cover art, and Xing MP3 duration', async () => {
    const fakeJpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, ...asciiBytes('JFIF'), 0, 1, 2, 3, 4, 0xff, 0xd9]
    const tit2 = buildId3v24Frame('TIT2', [3, ...Buffer.from('Rap Game', 'utf8')])
    const tpe1 = buildId3v24Frame('TPE1', [3, ...Buffer.from('D12\u000050 Cent', 'utf8')])
    const tpe2 = buildId3v24Frame('TPE2', [3, ...Buffer.from('Eminem & Various', 'utf8')])
    const tcon = buildId3v24Frame('TCON', [3, ...Buffer.from('(7)Hip-Hop', 'utf8')])
    const tdrc = buildId3v24Frame('TDRC', [3, ...Buffer.from('2002-10-29', 'utf8')])
    const trck = buildId3v24Frame('TRCK', [3, ...Buffer.from('4/16', 'utf8')])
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

    const tagBody = [...tit2, ...tpe1, ...tpe2, ...tcon, ...tdrc, ...trck, ...talb, ...apic]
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
    expect(meta.albumArtist).toBe('Eminem & Various')
    expect(meta.album).toBe('8 Mile OST')
    expect(meta.genre).toBe('Hip-Hop')
    expect(meta.year).toBe(2002)
    expect(meta.trackNumber).toBe(4)
    expect(meta.codec).toBe('MP3')
    expect(meta.bitrate).toBe(128)
    expect(meta.sampleRate).toBe(44100)
    expect(meta.channels).toBe(2)
    expect(meta.artwork?.mimeType).toBe('image/jpeg')
    expect(meta.artwork?.data.slice(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]))
    expect(meta.duration).toBeCloseTo((1000 * 1152) / 44100, 2)
  })

  it('normalizes ID3v2.3 slash-separated TPE1/TPE2 artists while preserving protected names like AC/DC', async () => {
    const tit2 = buildId3v23Frame('TIT2', [0, ...asciiBytes('Collaborations')])
    const tpe1 = buildId3v23Frame('TPE1', [0, ...asciiBytes('Daft Punk/Pharrell Williams/AC/DC')])
    const tpe2 = buildId3v23Frame('TPE2', [0, ...asciiBytes('AC/DC/Various Artists')])

    const tagBody = [...tit2, ...tpe1, ...tpe2]
    const id3Header = [...asciiBytes('ID3'), 3, 0, 0, ...encodeSyncSafe(tagBody.length)]

    const mpegHeader = [0xff, 0xfb, 0x90, 0x00]
    const frame = new Uint8Array(417)
    frame.set(mpegHeader, 0)
    const fileBytes = new Uint8Array([...id3Header, ...tagBody, ...frame, ...frame])

    const meta = await parseAudioMetadata(createMemoryReader(fileBytes), 'collab.mp3')
    expect(meta.title).toBe('Collaborations')
    expect(meta.artist).toBe('Daft Punk, Pharrell Williams, AC/DC')
    expect(meta.albumArtist).toBe('AC/DC, Various Artists')
  })

  it('collects multiple ID3v2 TPE1 frames instead of overwriting', async () => {
    const tpe1a = buildId3v24Frame('TPE1', [3, ...Buffer.from('Fred again..', 'utf8')])
    const tpe1b = buildId3v24Frame('TPE1', [3, ...Buffer.from('Skrillex', 'utf8')])
    const tagBody = [...tpe1a, ...tpe1b]
    const id3Header = [...asciiBytes('ID3'), 4, 0, 0, ...encodeSyncSafe(tagBody.length)]

    const mpegHeader = [0xff, 0xfb, 0x90, 0x00]
    const frame = new Uint8Array(417)
    frame.set(mpegHeader, 0)
    const fileBytes = new Uint8Array([...id3Header, ...tagBody, ...frame, ...frame])

    const meta = await parseAudioMetadata(createMemoryReader(fileBytes), 'multi-tpe1.mp3')
    expect(meta.artist).toBe('Fred again.., Skrillex')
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

    const trkn = buildMp4Box(
      'trkn',
      buildMp4Box('data', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 10, 0, 0])
    )
    const ilst = buildMp4Box('ilst', [
      ...makeIlstText('\u00a9nam', 'Nightcall'),
      ...makeIlstText('\u00a9ART', 'Kavinsky'),
      ...makeIlstText('aART', 'Kavinsky'),
      ...makeIlstText('\u00a9alb', 'OutRun'),
      ...makeIlstText('\u00a9gen', 'Synthwave'),
      ...makeIlstText('\u00a9day', '2010-04-02'),
      ...trkn,
      ...covr
    ])
    const meta = buildMp4Box('meta', [0, 0, 0, 0, ...ilst])
    const udta = buildMp4Box('udta', meta)

    // Minimal stsd -> mp4a sample entry (channels=2, sampleRate=48000)
    const mp4aEntry = new Array(36).fill(0)
    // entry size = 36, type = 'mp4a'
    u32BEBytes(36).forEach((b, i) => { mp4aEntry[i] = b })
    asciiBytes('mp4a').forEach((b, i) => { mp4aEntry[4 + i] = b })
    // channels = 2 at offset 24..25
    mp4aEntry[24] = 0
    mp4aEntry[25] = 2
    // sampleRate 48000 (16.16 fixed-point) at offset 32..35
    u32BEBytes((48000 << 16) >>> 0).forEach((b, i) => { mp4aEntry[32 + i] = b })
    // stsd fullbox header (4 bytes version/flags + 4 bytes entryCount=1) + mp4aEntry
    const stsd = buildMp4Box('stsd', [0, 0, 0, 0, 0, 0, 0, 1, ...mp4aEntry])
    const trak = buildMp4Box('trak', buildMp4Box('mdia', buildMp4Box('minf', buildMp4Box('stbl', stsd))))

    const moov = buildMp4Box('moov', [...mvhd, ...trak, ...udta])

    const bytes = new Uint8Array([...ftyp, ...moov])
    const parsed = await parseAudioMetadata(createMemoryReader(bytes), 'nightcall.m4a')

    expect(parsed.title).toBe('Nightcall')
    expect(parsed.artist).toBe('Kavinsky')
    expect(parsed.albumArtist).toBe('Kavinsky')
    expect(parsed.album).toBe('OutRun')
    expect(parsed.genre).toBe('Synthwave')
    expect(parsed.year).toBe(2010)
    expect(parsed.trackNumber).toBe(2)
    expect(parsed.codec).toBe('AAC')
    expect(parsed.channels).toBe(2)
    expect(parsed.sampleRate).toBe(48000)
    expect(parsed.duration).toBeCloseTo(185, 2)
    expect(parsed.artwork?.mimeType).toBe('image/png')
  })

  it('parses FLAC STREAMINFO duration, VORBIS_COMMENT tags, and PICTURE artwork', async () => {
    // STREAMINFO (34 bytes): sampleRate = 44100 (0x0AC44), totalSamples = 44100 * 120 = 5,292,000 -> 120s
    const streamInfo = new Uint8Array(34)
    // bytes 10..12: 20-bit sampleRate 44100 = 0x0AC44 << 4, 2 channels ((2-1) << 1 = 2) -> 0x42
    streamInfo[10] = 0x0a
    streamInfo[11] = 0xc4
    streamInfo[12] = 0x42
    const totalSamples = 44100 * 120
    const low32 = u32BEBytes(totalSamples >>> 0)
    streamInfo[14] = low32[0]
    streamInfo[15] = low32[1]
    streamInfo[16] = low32[2]
    streamInfo[17] = low32[3]

    const comments = [
      'TITLE=Midnight City',
      'ARTIST=M83',
      'ALBUMARTIST=M83 Band',
      'ALBUM=Hurry Up',
      'GENRE=Electronic',
      'DATE=2011',
      'TRACKNUMBER=1/12'
    ]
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
    expect(parsed.albumArtist).toBe('M83 Band')
    expect(parsed.album).toBe('Hurry Up')
    expect(parsed.genre).toBe('Electronic')
    expect(parsed.year).toBe(2011)
    expect(parsed.trackNumber).toBe(1)
    expect(parsed.codec).toBe('FLAC')
    expect(parsed.sampleRate).toBe(44100)
    expect(parsed.channels).toBe(2)
    expect(parsed.duration).toBeCloseTo(120, 2)
    expect(parsed.artwork?.mimeType).toBe('image/jpeg')
  })

  it('parses WAV technical properties, LIST/INFO tags, and duration', async () => {
    // byteRate = 176400 (44100 * 2ch * 2bytes -> 1411 kbps), dataSize = 176400 * 90 = 90s
    const fmt = [...asciiBytes('fmt '), ...u32LEBytes(16), 1, 0, 2, 0, ...u32LEBytes(44100), ...u32LEBytes(176400), 4, 0, 16, 0]
    const ignr = [...asciiBytes('IGNR'), ...u32LEBytes(8), ...asciiBytes('Ambient\0')]
    const icrd = [...asciiBytes('ICRD'), ...u32LEBytes(5), ...asciiBytes('2024\0'), 0]
    const list = [...asciiBytes('LIST'), ...u32LEBytes(4 + ignr.length + icrd.length), ...asciiBytes('INFO'), ...ignr, ...icrd]
    const dataHdr = [...asciiBytes('data'), ...u32LEBytes(176400 * 90)]
    const riffSize = 4 + fmt.length + list.length + dataHdr.length
    const wav = new Uint8Array([...asciiBytes('RIFF'), ...u32LEBytes(riffSize), ...asciiBytes('WAVE'), ...fmt, ...list, ...dataHdr])

    const parsed = await parseAudioMetadata(createMemoryReader(wav), 'sample.wav')
    expect(parsed.codec).toBe('WAV')
    expect(parsed.channels).toBe(2)
    expect(parsed.sampleRate).toBe(44100)
    expect(parsed.bitrate).toBe(1411)
    expect(parsed.genre).toBe('Ambient')
    expect(parsed.year).toBe(2024)
    expect(parsed.duration).toBeCloseTo(90, 2)
  })

  it('parses Ogg Opus header, comments, and duration', async () => {
    const buildOggPage = (packet: number[], granule: number): number[] => {
      const segs: number[] = []
      let rem = packet.length
      while (rem >= 255) {
        segs.push(255)
        rem -= 255
      }
      segs.push(rem)
      return [
        ...asciiBytes('OggS'),
        0, 0,
        ...u32LEBytes(granule), ...u32LEBytes(0),
        ...u32LEBytes(1), ...u32LEBytes(0), ...u32LEBytes(0),
        segs.length,
        ...segs,
        ...packet
      ]
    }

    const opusHead = [
      ...asciiBytes('OpusHead'),
      1, // version
      2, // channels
      0, 0, // preSkip = 0
      ...u32LEBytes(48000),
      0, 0, 0
    ]
    const tags = ['TITLE=Opus Song', 'ARTIST=Daft Punk', 'ALBUMARTIST=Daft Punk', 'GENRE=House', 'DATE=2001', 'TRACKNUMBER=3']
    const opusTags: number[] = [...asciiBytes('OpusTags'), ...u32LEBytes(4), ...asciiBytes('libo'), ...u32LEBytes(tags.length)]
    for (const t of tags) {
      const b = Array.from(Buffer.from(t, 'utf8'))
      opusTags.push(...u32LEBytes(b.length), ...b)
    }

    const ogg = new Uint8Array([
      ...buildOggPage(opusHead, 0),
      ...buildOggPage(opusTags, 48000 * 60)
    ])
    const parsed = await parseAudioMetadata(createMemoryReader(ogg), 'track.opus')
    expect(parsed.codec).toBe('Opus')
    expect(parsed.channels).toBe(2)
    expect(parsed.sampleRate).toBe(48000)
    expect(parsed.title).toBe('Opus Song')
    expect(parsed.artist).toBe('Daft Punk')
    expect(parsed.albumArtist).toBe('Daft Punk')
    expect(parsed.genre).toBe('House')
    expect(parsed.year).toBe(2001)
    expect(parsed.trackNumber).toBe(3)
    expect(parsed.duration).toBeCloseTo(60, 2)
  })
})

describe('semver comparison for GitHub updates', () => {
  it('exposes current APP_VERSION 0.1.8 and compares semantic versions accurately', () => {
    expect(APP_VERSION).toBe('0.1.8')
    expect(compareSemver('v0.1.8', '0.1.7')).toBe(1)
    expect(compareSemver('0.2.0', 'v0.1.9')).toBe(1)
    expect(compareSemver('1.0.0', '0.9.9')).toBe(1)
    expect(compareSemver('v0.1.8', '0.1.8')).toBe(0)
    expect(compareSemver('0.1.7', '0.1.8')).toBe(-1)
  })
})
