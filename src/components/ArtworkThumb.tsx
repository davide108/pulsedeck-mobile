import Ionicons from '@expo/vector-icons/Ionicons'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { memo } from 'react'
import { StyleSheet, View } from 'react-native'

const GRADIENT_POOL: ReadonlyArray<[string, string]> = [
  ['#4F46E5', '#0EA5E9'],
  ['#EC4899', '#8B5CF6'],
  ['#10B981', '#0284C7'],
  ['#F59E0B', '#EF4444'],
  ['#6366F1', '#A855F7'],
  ['#14B8A6', '#6366F1']
]

function hashString(input: string): number {
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

interface ArtworkThumbProps {
  artworkUri: string | null | undefined
  seed: string
  size: number
  radius?: number
  iconSize?: number
}

export const ArtworkThumb = memo(function ArtworkThumb({
  artworkUri,
  seed,
  size,
  radius = 12,
  iconSize
}: ArtworkThumbProps) {
  if (artworkUri) {
    return (
      <Image
        source={{ uri: artworkUri }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={artworkUri}
        transition={0}
        style={[
          styles.image,
          { width: size, height: size, borderRadius: radius }
        ]}
      />
    )
  }

  const pair = GRADIENT_POOL[hashString(seed) % GRADIENT_POOL.length]
  const resolvedIcon = iconSize ?? Math.max(16, Math.round(size * 0.42))

  return (
    <LinearGradient
      colors={pair}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.fallback, { width: size, height: size, borderRadius: radius }]}
    >
      <View style={styles.innerGlow}>
        <Ionicons name="musical-notes" size={resolvedIcon} color="rgba(255,255,255,0.92)" />
      </View>
    </LinearGradient>
  )
})

const styles = StyleSheet.create({
  image: {
    backgroundColor: '#161926',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)'
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.16)'
  },
  innerGlow: {
    alignItems: 'center',
    justifyContent: 'center'
  }
})
