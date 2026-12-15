import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue
} from 'react-native-reanimated'
import { AlphabetRail } from '../components/AlphabetRail'
import { ArtworkThumb } from '../components/ArtworkThumb'
import { TrackRow } from '../components/TrackRow'
import { useBottomChromeInset } from '../hooks/useBottomChromeInset'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { buildAlphabetIndexMap } from '../shared/alphabetIndex'
import {
  normalizeArtistKey,
  parseArtistList,
  pickPreferredArtistDisplayName
} from '../shared/artists'
import { formatCollectionDuration } from '../shared/format'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import { buildShuffleOrder } from '../shared/playbackOrder'
import type { MobileTrack } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, RADIUS, THEME, TYPE } from '../theme/colors'

interface GroupItem {
  key: string
  name: string
  artist?: string
  tracks: MobileTrack[]
  artworkUri: string | null
}

/**
 * Artists & Albums directory with circular artist rows, 2-column album art grid,
 * A–Z fast-scroll rail, and collapsing artwork detail hero.
 */
export function BrowseScreen() {
  const { width: windowWidth } = useWindowDimensions()
  const reducedMotion = useReducedMotion()
  const tracks = useLibraryStore((s) => s.tracks)
  const subTab = useLibraryStore((s) => s.browseSubTab)
  const selectedArtist = useLibraryStore((s) => s.selectedArtist)
  const selectedAlbum = useLibraryStore((s) => s.selectedAlbum)
  const setBrowseSubTab = useLibraryStore((s) => s.setBrowseSubTab)
  const selectArtist = useLibraryStore((s) => s.selectArtist)
  const selectAlbum = useLibraryStore((s) => s.selectAlbum)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)

  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const bottomInset = useBottomChromeInset()

  const [browseSearch, setBrowseSearch] = useState('')
  const groupListRef = useRef<FlatList<GroupItem>>(null)
  const detailScrollY = useSharedValue(0)
  const reducedMotionSV = useSharedValue(reducedMotion ? 1 : 0)

  useEffect(() => {
    reducedMotionSV.value = reducedMotion ? 1 : 0
  }, [reducedMotion, reducedMotionSV])

  useEffect(() => {
    detailScrollY.value = 0
  }, [selectedArtist, selectedAlbum, subTab, detailScrollY])

  const detailScrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      detailScrollY.value = event.contentOffset.y
    }
  })

  const stickyTitleStyle = useAnimatedStyle(() => {
    if (reducedMotionSV.value === 1) {
      return {
        opacity: detailScrollY.value > 72 ? 1 : 0,
        transform: [{ translateY: 0 }]
      }
    }
    return {
      opacity: interpolate(detailScrollY.value, [56, 92], [0, 1], Extrapolation.CLAMP),
      transform: [
        {
          translateY: interpolate(detailScrollY.value, [56, 92], [6, 0], Extrapolation.CLAMP)
        }
      ]
    }
  })

  const artistGroups = useMemo<GroupItem[]>(() => {
    const map = new Map<string, GroupItem>()
    for (const track of tracks) {
      const names = parseArtistList(track.artist)
      for (const name of names) {
        const key = normalizeArtistKey(name)
        const existing = map.get(key)
        if (!existing) {
          map.set(key, {
            key,
            name,
            tracks: [track],
            artworkUri: track.artworkUri
          })
        } else {
          existing.name = pickPreferredArtistDisplayName(existing.name, name)
          existing.tracks.push(track)
          if (!existing.artworkUri && track.artworkUri) {
            existing.artworkUri = track.artworkUri
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [tracks])

  const albumGroups = useMemo<GroupItem[]>(() => {
    const map = new Map<string, GroupItem>()
    for (const track of tracks) {
      const albumName = track.album.trim() || 'Local Library'
      const key = albumName.toLocaleLowerCase()
      const existing = map.get(key)
      if (!existing) {
        map.set(key, {
          key,
          name: albumName,
          artist: track.albumArtist?.trim() || track.artist,
          tracks: [track],
          artworkUri: track.artworkUri
        })
      } else {
        existing.tracks.push(track)
        if (!existing.artworkUri && track.artworkUri) {
          existing.artworkUri = track.artworkUri
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [tracks])

  const activeSelection =
    subTab === 'artists' && selectedArtist
      ? artistGroups.find(
          (g) => normalizeArtistKey(g.name) === normalizeArtistKey(selectedArtist)
        ) ?? null
      : subTab === 'albums' && selectedAlbum
        ? albumGroups.find(
            (g) => g.key === selectedAlbum.trim().toLocaleLowerCase()
          ) ?? null
        : null

  const baseListData = subTab === 'artists' ? artistGroups : albumGroups
  const filteredGroups = useMemo(() => {
    const q = browseSearch.trim().toLowerCase()
    if (!q) return baseListData
    return baseListData.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.artist ? g.artist.toLowerCase().includes(q) : false)
    )
  }, [baseListData, browseSearch])

  const showRail = !browseSearch.trim() && filteredGroups.length >= 25
  const groupAlphabetMap = useMemo(
    () => (showRail ? buildAlphabetIndexMap(filteredGroups, (g) => g.name) : {}),
    [filteredGroups, showRail]
  )

  const handleRailJump = useCallback(
    (itemIdx: number) => {
      const targetIdx = subTab === 'albums' ? Math.floor(itemIdx / 2) : itemIdx
      groupListRef.current?.scrollToIndex({
        index: targetIdx,
        animated: !reducedMotion
      })
    },
    [reducedMotion, subTab]
  )

  if (activeSelection) {
    const groupTracks = activeSelection.tracks
    const totalDurationSec = groupTracks.reduce((sum, t) => sum + (t.duration || 0), 0)
    const durationText = formatCollectionDuration(totalDurationSec)
    const heroElement = (
      <View style={[styles.groupBanner, { borderColor: palette.border }]}>
        <LinearGradient
          colors={[palette.softBg, 'rgba(17, 19, 28, 0.25)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.heroArtShadow, { shadowColor: palette.primary }]}>
          <ArtworkThumb
            artworkUri={activeSelection.artworkUri}
            seed={activeSelection.name}
            size={76}
            radius={subTab === 'artists' ? 38 : 16}
          />
        </View>
        <View style={styles.groupBannerText}>
          <Text numberOfLines={2} style={styles.groupTitle}>
            {activeSelection.name}
          </Text>
          {subTab === 'albums' && activeSelection.artist ? (
            <Text numberOfLines={1} style={styles.groupArtistSub}>
              {activeSelection.artist}
            </Text>
          ) : null}
          <Text style={styles.groupSub}>
            {groupTracks.length} track{groupTracks.length === 1 ? '' : 's'}
            {durationText ? ` · ${durationText}` : ''}
          </Text>
        </View>
      </View>
    )

    return (
      <View style={styles.root}>
        <View style={styles.drillHeader}>
          <Pressable
            onPress={() => {
              triggerLightHaptic()
              if (subTab === 'artists') selectArtist(null)
              else selectAlbum(null)
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Back to ${subTab === 'artists' ? 'Artists' : 'Albums'}`}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <Ionicons name="chevron-back" size={20} color={THEME.text} />
            <Text style={styles.backLabel}>
              {subTab === 'artists' ? 'Artists' : 'Albums'}
            </Text>
          </Pressable>

          <Animated.Text
            numberOfLines={1}
            style={[styles.stickyTitle, stickyTitleStyle]}
          >
            {activeSelection.name}
          </Animated.Text>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                if (groupTracks.length === 0) return
                triggerLightHaptic()
                if (usePlayerStore.getState().shuffle) usePlayerStore.getState().toggleShuffle()
                void playTrack(groupTracks[0], groupTracks)
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Play ${activeSelection.name}`}
              style={({ pressed }) => [
                styles.pillBtn,
                { backgroundColor: palette.primary },
                pressed && styles.pressed
              ]}
            >
              <Ionicons name="play" size={14} color={palette.onPrimary} />
              <Text style={[styles.pillBtnText, { color: palette.onPrimary }]}>Play</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (groupTracks.length === 0) return
                triggerLightHaptic()
                const order = buildShuffleOrder(groupTracks)
                const first = groupTracks.find((t) => t.id === order[0]) ?? groupTracks[0]
                if (!usePlayerStore.getState().shuffle) usePlayerStore.getState().toggleShuffle()
                void playTrack(first, groupTracks)
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Shuffle ${activeSelection.name}`}
              style={({ pressed }) => [styles.pillBtnSecondary, pressed && styles.pressed]}
            >
              <Ionicons name="shuffle" size={14} color={palette.glow} />
            </Pressable>
          </View>
        </View>

        <Animated.FlatList
          data={groupTracks}
          keyExtractor={(item) => String(item.id)}
          ListHeaderComponent={heroElement}
          onScroll={detailScrollHandler}
          scrollEventThrottle={16}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={item.id === activeTrackId}
              isPlaying={item.id === activeTrackId && isPlaying}
              accentPreset={accentPreset}
              palette={palette}
              onPress={() => void playTrack(item, groupTracks)}
              onToggleLike={() => void toggleTrackLike(item.id)}
              onMorePress={() => setActionTrack(item)}
            />
          )}
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset }]}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          removeClippedSubviews={Platform.OS === 'android'}
        />
      </View>
    )
  }

  const horizontalPad = showRail ? 42 : 28
  const albumTileWidth = Math.max(120, Math.floor((windowWidth - horizontalPad - 12) / 2))
  const albumArtSize = albumTileWidth - 20

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Browse</Text>
        <View style={styles.segmented} accessibilityRole="tablist">
          <Pressable
            onPress={() => {
              if (subTab !== 'artists') {
                triggerSelectionHaptic()
                setBrowseSearch('')
                setBrowseSubTab('artists')
              }
            }}
            accessibilityRole="tab"
            accessibilityLabel={`Artists, ${artistGroups.length}`}
            accessibilityState={{ selected: subTab === 'artists' }}
            style={[
              styles.segBtn,
              subTab === 'artists' && {
                backgroundColor: palette.softBg,
                borderColor: palette.border
              }
            ]}
          >
            <Text style={[styles.segText, subTab === 'artists' && { color: palette.glow }]}>
              Artists ({artistGroups.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (subTab !== 'albums') {
                triggerSelectionHaptic()
                setBrowseSearch('')
                setBrowseSubTab('albums')
              }
            }}
            accessibilityRole="tab"
            accessibilityLabel={`Albums, ${albumGroups.length}`}
            accessibilityState={{ selected: subTab === 'albums' }}
            style={[
              styles.segBtn,
              subTab === 'albums' && {
                backgroundColor: palette.softBg,
                borderColor: palette.border
              }
            ]}
          >
            <Text style={[styles.segText, subTab === 'albums' && { color: palette.glow }]}>
              Albums ({albumGroups.length})
            </Text>
          </Pressable>
        </View>

        {baseListData.length > 0 && (
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color={THEME.textDim} />
            <TextInput
              value={browseSearch}
              onChangeText={setBrowseSearch}
              placeholder={subTab === 'artists' ? 'Search artists...' : 'Search albums...'}
              placeholderTextColor={THEME.textDim}
              style={styles.searchInput}
              returnKeyType="search"
            />
            {browseSearch.length > 0 && (
              <Pressable
                onPress={() => setBrowseSearch('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear browse search"
              >
                <Ionicons name="close-circle" size={18} color={THEME.textMuted} />
              </Pressable>
            )}
          </View>
        )}
      </View>

      <View style={styles.listHost}>
        <FlatList
          ref={groupListRef}
          key={subTab}
          numColumns={subTab === 'albums' ? 2 : 1}
          data={filteredGroups}
          keyExtractor={(item) => item.key}
          columnWrapperStyle={
            subTab === 'albums'
              ? [styles.albumGridRow, showRail && styles.albumGridRowRailPad]
              : undefined
          }
          onScrollToIndexFailed={(info) => {
            groupListRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: false
            })
          }}
          renderItem={({ item }) =>
            subTab === 'albums' ? (
              <Pressable
                onPress={() => selectAlbum(item.name)}
                accessibilityRole="button"
                accessibilityLabel={`${item.name} by ${item.artist ?? 'Various Artists'}, ${item.tracks.length} track${item.tracks.length === 1 ? '' : 's'}`}
                style={({ pressed }) => [
                  styles.albumCard,
                  { width: albumTileWidth },
                  pressed && styles.albumCardPressed
                ]}
              >
                <ArtworkThumb
                  artworkUri={item.artworkUri}
                  seed={item.name}
                  size={albumArtSize}
                  radius={RADIUS.md}
                />
                <View style={styles.albumCardMeta}>
                  <Text numberOfLines={1} style={styles.albumCardTitle}>
                    {item.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.albumCardSub}>
                    {item.artist ? `${item.artist} · ` : ''}
                    {item.tracks.length} {item.tracks.length === 1 ? 'track' : 'tracks'}
                  </Text>
                </View>
              </Pressable>
            ) : (
              <View style={[styles.groupOuter, showRail && styles.groupOuterRailPad]}>
                <Pressable
                  onPress={() => selectArtist(item.name)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${item.tracks.length} track${item.tracks.length === 1 ? '' : 's'}`}
                  style={({ pressed }) => [styles.groupRow, pressed && styles.groupRowPressed]}
                >
                  <ArtworkThumb
                    artworkUri={item.artworkUri}
                    seed={item.name}
                    size={48}
                    radius={24}
                  />
                  <View style={styles.groupMeta}>
                    <Text numberOfLines={1} style={styles.groupName}>
                      {item.name}
                    </Text>
                    <Text style={styles.groupCount}>
                      {item.tracks.length} track{item.tracks.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={THEME.textDim} />
                </Pressable>
                <View style={styles.groupDivider} />
              </View>
            )
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset }]}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {baseListData.length > 0 && browseSearch.trim()
                  ? `No ${subTab} match "${browseSearch.trim()}"`
                  : 'Scan your music in Library or Settings first.'}
              </Text>
            </View>
          }
        />

        {showRail && (
          <AlphabetRail
            indexMap={groupAlphabetMap}
            palette={palette}
            bottomInset={bottomInset}
            onSelectIndex={handleRailJump}
          />
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10
  },
  screenTitle: {
    color: THEME.text,
    ...TYPE.display
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    padding: 4,
    gap: 4
  },
  segBtn: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  segText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    paddingVertical: 0
  },
  listHost: {
    flex: 1,
    position: 'relative'
  },
  groupOuter: {
    marginHorizontal: 10
  },
  groupOuterRailPad: {
    marginRight: 26
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: RADIUS.md
  },
  groupRowPressed: {
    backgroundColor: THEME.glassPanelPressed
  },
  groupDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 70,
    marginRight: 10,
    backgroundColor: THEME.divider
  },
  albumGridRow: {
    paddingHorizontal: 14,
    gap: 12,
    marginBottom: 12
  },
  albumGridRowRailPad: {
    paddingRight: 28
  },
  albumCard: {
    padding: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel,
    gap: 8
  },
  albumCardPressed: {
    backgroundColor: THEME.glassPanelPressed
  },
  albumCardMeta: {
    gap: 2
  },
  albumCardTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '700'
  },
  albumCardSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11.5,
    fontVariant: ['tabular-nums']
  },
  pressed: {
    opacity: 0.75
  },
  groupMeta: {
    flex: 1,
    minWidth: 0
  },
  groupName: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14.5,
    fontWeight: '600'
  },
  groupCount: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums']
  },
  drillHeader: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingRight: 4
  },
  backLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14,
    fontWeight: '600'
  },
  stickyTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center'
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999
  },
  pillBtnText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700'
  },
  pillBtnSecondary: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    alignItems: 'center',
    justifyContent: 'center'
  },
  groupBanner: {
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: 10,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden'
  },
  heroArtShadow: {
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8
  },
  groupBannerText: {
    flex: 1,
    minWidth: 0
  },
  groupTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3
  },
  groupArtistSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 2
  },
  groupSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 3,
    fontVariant: ['tabular-nums']
  },
  listContent: {
    paddingBottom: 20
  },
  empty: {
    paddingVertical: 60,
    paddingHorizontal: 24,
    alignItems: 'center'
  },
  emptyText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13.5,
    textAlign: 'center'
  }
})
