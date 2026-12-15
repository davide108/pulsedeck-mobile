import { Image } from 'expo-image'
import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { ArtworkThumb } from './ArtworkThumb'

interface ArtworkMosaicProps {
  artworkUris: ReadonlyArray<string | null | undefined>
  seed: string
  size: number
  radius?: number
}

/**
 * Renders a crisp 2x2 cover collage when 4 unique covers are present,
 * or falls back cleanly to a single ArtworkThumb cover / gradient badge.
 */
export const ArtworkMosaic = memo(function ArtworkMosaic({
  artworkUris,
  seed,
  size,
  radius = 12
}: ArtworkMosaicProps) {
  const uniqueUris = useMemo(() => {
    const out: string[] = []
    for (const uri of artworkUris) {
      if (typeof uri === 'string' && uri.trim().length > 0 && !out.includes(uri)) {
        out.push(uri)
        if (out.length === 4) break
      }
    }
    return out
  }, [artworkUris])

  if (uniqueUris.length < 4) {
    return (
      <ArtworkThumb
        artworkUri={uniqueUris[0] ?? null}
        seed={seed}
        size={size}
        radius={radius}
      />
    )
  }

  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: radius }]}>
      <View style={styles.row}>
        <Image
          source={{ uri: uniqueUris[0] }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={uniqueUris[0]}
          transition={0}
          style={styles.cell}
        />
        <View style={styles.vDivider} />
        <Image
          source={{ uri: uniqueUris[1] }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={uniqueUris[1]}
          transition={0}
          style={styles.cell}
        />
      </View>
      <View style={styles.hDivider} />
      <View style={styles.row}>
        <Image
          source={{ uri: uniqueUris[2] }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={uniqueUris[2]}
          transition={0}
          style={styles.cell}
        />
        <View style={styles.vDivider} />
        <Image
          source={{ uri: uniqueUris[3] }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={uniqueUris[3]}
          transition={0}
          style={styles.cell}
        />
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#161926',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.16)'
  },
  row: {
    flex: 1,
    flexDirection: 'row'
  },
  cell: {
    flex: 1,
    height: '100%'
  },
  vDivider: {
    width: 1,
    height: '100%',
    backgroundColor: 'rgba(9, 10, 15, 0.72)'
  },
  hDivider: {
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(9, 10, 15, 0.72)'
  }
})
