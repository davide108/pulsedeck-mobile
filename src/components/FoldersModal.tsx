import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, THEME } from '../theme/colors'

export function FoldersModal() {
  const open = useLibraryStore((s) => s.foldersModalOpen)
  const folders = useLibraryStore((s) => s.folders)
  const isScanning = useLibraryStore((s) => s.isScanning)
  const scanFolderName = useLibraryStore((s) => s.scanFolderName)
  const scannedCount = useLibraryStore((s) => s.scannedCount)
  const setFoldersModalOpen = useLibraryStore((s) => s.setFoldersModalOpen)
  const addFolderAndScan = useLibraryStore((s) => s.addFolderAndScan)
  const rescanAllFolders = useLibraryStore((s) => s.rescanAllFolders)
  const removeMusicFolder = useLibraryStore((s) => s.removeMusicFolder)

  const palette = usePlayerStore((s) => s.resolvedPalette)

  const confirmRemove = (folderId: number, name: string) => {
    Alert.alert(
      'Remove Folder',
      `Remove "${name}" and its indexed tracks from PulseDeck? Your actual files on storage will not be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void removeMusicFolder(folderId)
        }
      ]
    )
  }

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => setFoldersModalOpen(false)}
    >
      <Pressable style={styles.backdrop} onPress={() => setFoldersModalOpen(false)}>
        <Pressable
          style={[
            styles.sheet,
            {
              borderColor: palette.border,
              borderTopColor: THEME.glassHighlight
            }
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <LinearGradient
            colors={[palette.softBg, 'rgba(23, 26, 38, 0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.9, y: 0.7 }}
            pointerEvents="none"
            style={styles.sheetGlow}
          />

          <View style={styles.grabberWrap}>
            <View style={styles.grabber} />
          </View>

          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>Music Folders</Text>
              <Text style={styles.sub}>
                Pick one or multiple folders on your phone to index
              </Text>
            </View>
            <Pressable
              onPress={() => setFoldersModalOpen(false)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close music folders"
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
            >
              <Ionicons name="close" size={19} color={THEME.textMuted} />
            </Pressable>
          </View>

          {isScanning && (
            <View
              style={[
                styles.scanBar,
                { borderColor: palette.border, backgroundColor: palette.softBg }
              ]}
            >
              <ActivityIndicator size="small" color={palette.glow} />
              <Text numberOfLines={1} style={styles.scanText}>
                Scanning {scanFolderName ?? 'folder'} ({scannedCount} files)...
              </Text>
            </View>
          )}

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {folders.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="folder-open-outline" size={34} color={THEME.textDim} />
                <Text style={styles.emptyText}>
                  No folders added yet. Tap below to pick your Music or Downloads folders.
                </Text>
              </View>
            ) : (
              folders.map((folder) => (
                <View key={folder.id} style={styles.folderCard}>
                  <View
                    style={[
                      styles.folderIcon,
                      { backgroundColor: palette.softBg, borderColor: palette.border }
                    ]}
                  >
                    <Ionicons name="folder" size={20} color={palette.glow} />
                  </View>
                  <View style={styles.folderInfo}>
                    <Text numberOfLines={1} style={styles.folderName}>
                      {folder.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.folderPath}>
                      {folder.displayPath} · {folder.trackCount} track
                      {folder.trackCount === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => confirmRemove(folder.id, folder.name)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.trashBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                  </Pressable>
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => void addFolderAndScan()}
              disabled={isScanning}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: palette.primary },
                pressed && styles.pressed
              ]}
            >
              <Ionicons name="folder-open" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Add Music Folder</Text>
            </Pressable>

            {folders.length > 0 && (
              <Pressable
                onPress={() => void rescanAllFolders()}
                disabled={isScanning}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
              >
                <Ionicons name="refresh" size={17} color={palette.glow} />
                <Text style={styles.secondaryBtnText}>Rescan All Folders</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 5, 10, 0.72)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: THEME.glassElevated,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    maxHeight: '80%',
    paddingBottom: 22,
    overflow: 'hidden'
  },
  sheetGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 150
  },
  grabberWrap: {
    alignItems: 'center',
    paddingTop: 10
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.22)'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border
  },
  headerText: {
    flex: 1,
    minWidth: 0
  },
  title: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 17,
    fontWeight: '700'
  },
  sub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.glassPanel,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  pressed: {
    opacity: 0.72
  },
  scanBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1
  },
  scanText: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '600'
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: 320
  },
  empty: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8
  },
  emptyText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19
  },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    marginBottom: 8,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel
  },
  folderIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  folderInfo: {
    flex: 1,
    minWidth: 0
  },
  folderName: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14,
    fontWeight: '600'
  },
  folderPath: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2
  },
  trashBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center'
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700'
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel
  },
  secondaryBtnText: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  }
})
