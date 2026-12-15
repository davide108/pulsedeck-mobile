export const THEME = {
  bg: '#090A0F',
  bgElevated: '#111420',
  surfaceLow: '#10131D',
  surfaceHigh: '#171B29',
  surfaceSheet: '#161A27',
  glass: 'rgba(17, 20, 32, 0.82)',
  glassElevated: 'rgba(22, 26, 39, 0.94)',
  glassPanel: 'rgba(255, 255, 255, 0.045)',
  glassPanelPressed: 'rgba(255, 255, 255, 0.09)',
  glassHighlight: 'rgba(255, 255, 255, 0.14)',
  glassTabBar: 'rgba(14, 17, 27, 0.92)',
  dockBg: 'rgba(15, 18, 28, 0.90)',
  dockBorder: 'rgba(255, 255, 255, 0.12)',
  dockHighlight: 'rgba(255, 255, 255, 0.18)',
  scrimBottom: 'rgba(9, 10, 15, 0.96)',
  card: 'rgba(255, 255, 255, 0.05)',
  cardStrong: 'rgba(255, 255, 255, 0.08)',
  border: 'rgba(255, 255, 255, 0.085)',
  borderStrong: 'rgba(255, 255, 255, 0.15)',
  divider: 'rgba(255, 255, 255, 0.07)',
  text: '#F8FAFC',
  textMuted: '#A7B4C9',
  textDim: '#8B98B0',
  rose: '#FB7185',
  roseSoft: 'rgba(244, 63, 94, 0.16)',
  roseBorder: 'rgba(251, 113, 133, 0.36)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.14)',
  dangerBorder: 'rgba(239, 68, 68, 0.42)'
} as const

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24
} as const

export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 26,
  pill: 999
} as const

export const FONT_FAMILY = 'Space Grotesk' as const

export const TYPE = {
  display: {
    fontFamily: FONT_FAMILY,
    fontSize: 26,
    fontWeight: '800' as const,
    letterSpacing: -0.5
  },
  headline: {
    fontFamily: FONT_FAMILY,
    fontSize: 20,
    fontWeight: '800' as const,
    letterSpacing: -0.3
  },
  title: {
    fontFamily: FONT_FAMILY,
    fontSize: 16,
    fontWeight: '700' as const
  },
  body: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500' as const
  },
  label: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '600' as const
  },
  overline: {
    fontFamily: FONT_FAMILY,
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.9
  }
} as const
