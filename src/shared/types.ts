export type RepeatMode = 'off' | 'all' | 'one'

export type LibraryTab = 'songs' | 'liked' | 'browse' | 'playlists' | 'settings'

export type BrowseSubTab = 'artists' | 'albums'

export type TrackSortBy = 'title' | 'artist' | 'addedAt' | 'playCount' | 'duration'

export type SortDir = 'asc' | 'desc'

export type AccentPresetId = 'indigo' | 'rose' | 'emerald' | 'amber' | 'violet'

export interface AccentPalette {
  id: AccentPresetId
  label: string
  primary: string
  glow: string
  softBg: string
  border: string
}

export interface ResolvedThemePalette {
  primary: string
  onPrimary: string
  glow: string
  softBg: string
  border: string
  ambientTop: string
  ambientBottom: string
  isDynamic: boolean
}

export const ACCENT_PRESETS: Record<AccentPresetId, AccentPalette> = {
  indigo: {
    id: 'indigo',
    label: 'Pulse Indigo',
    primary: '#6366F1',
    glow: '#A5B4FC',
    softBg: 'rgba(99, 102, 241, 0.16)',
    border: 'rgba(99, 102, 241, 0.42)'
  },
  rose: {
    id: 'rose',
    label: 'Neon Rose',
    primary: '#F43F5E',
    glow: '#FB7185',
    softBg: 'rgba(244, 63, 94, 0.16)',
    border: 'rgba(244, 63, 94, 0.42)'
  },
  emerald: {
    id: 'emerald',
    label: 'Club Emerald',
    primary: '#10B981',
    glow: '#34D399',
    softBg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(16, 185, 129, 0.42)'
  },
  amber: {
    id: 'amber',
    label: 'Amber Glow',
    primary: '#F59E0B',
    glow: '#FBBF24',
    softBg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.42)'
  },
  violet: {
    id: 'violet',
    label: 'Electric Violet',
    primary: '#8B5CF6',
    glow: '#C084FC',
    softBg: 'rgba(139, 92, 246, 0.16)',
    border: 'rgba(139, 92, 246, 0.42)'
  }
}

export interface FolderRecord {
  id: number
  uri: string
  name: string
  displayPath: string
  trackCount: number
  addedAt: number
  lastScannedAt: number | null
}

export interface MobileTrack {
  id: number
  folderId: number | null
  uri: string
  mediaId: string | null
  filename: string
  title: string
  artist: string
  album: string
  albumArtist: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
  codec: string | null
  bitrate: number | null
  sampleRate: number | null
  channels: number | null
  fileSize: number | null
  duration: number
  artworkUri: string | null
  addedAt: number
  isLiked: boolean
  likedAt: number | null
  playCount: number
  lastPlayedAt: number | null
}

export interface PlaylistRecord {
  id: number
  name: string
  trackCount: number
  artworkUris?: string[]
  createdAt: number
  updatedAt: number
}

export interface LyricsLine {
  timeSec: number
  text: string
}

export interface TrackLyrics {
  trackId: number
  syncedLyrics: string | null
  plainLyrics: string | null
  isInstrumental: boolean
  offsetMs: number
  updatedAt: number
}

export interface TrackSeedInput {
  folderId: number | null
  uri: string
  mediaId: string | null
  filename: string
  title: string
  artist: string
  album: string
  albumArtist: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
  codec: string | null
  bitrate: number | null
  sampleRate: number | null
  channels: number | null
  fileSize: number | null
  duration: number
  artworkUri: string | null
  addedAt: number
}

export interface UpdateCheckState {
  status: 'idle' | 'checking' | 'up-to-date' | 'available' | 'private-repo' | 'error'
  latestVersion: string | null
  downloadUrl: string | null
  releaseUrl: string
  notes: string | null
  message: string | null
}
