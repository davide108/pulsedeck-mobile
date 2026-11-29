import { Ionicons } from '@expo/vector-icons'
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
import { ACCENT_PRESETS } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'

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

  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const accent = ACCENT_PRESETS[accentPreset]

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
      onRequestClose={() => setFoldersModalOpen(false)}
    >
      <Pressable style={styles.backdrop} onPress={() => setFoldersModalOpen(false)}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Music Folders</Text>
              <Text style={styles.sub}>
                Pick one or multiple folders on your phone to index
              </Text>
            </View>
            <Pressable onPress={() => setFoldersModalOpen(false)} hitSlop={10}>
              <Ionicons name="close" size={22} color={THEME.textMuted} />
            </Pressable>
          </View>

          {isScanning && (
            <View style={[styles.scanBar, { borderColor: accent.border, backgroundColor: accent.softBg }]}>
              <ActivityIndicator size="small" color={accent.glow} />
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
                  <View style={[styles.folderIcon, { backgroundColor: accent.softBg }]}>
                    <Ionicons name="folder" size={20} color={accent.glow} />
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
                    style={styles.trashBtn}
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
              style={[styles.primaryBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="folder-open" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Add Music Folder</Text>
            </Pressable>

            {folders.length > 0 && (
              <Pressable
                onPress={() => void rescanAllFolders()}
                disabled={isScanning}
                style={styles.secondaryBtn}
              >
                <Ionicons name="refresh" size={17} color={accent.glow} />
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
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: '#121522',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: THEME.border,
    maxHeight: '80%',
    paddingBottom: 22
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border
  },
  title: {
    color: THEME.text,
    fontSize: 17,
    fontWeight: '700'
  },
  sub: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2
  },
  scanBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1
  },
  scanText: {
    flex: 1,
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
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255,255,255,0.03)'
  },
  folderIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  folderInfo: {
    flex: 1,
    minWidth: 0
  },
  folderName: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '600'
  },
  folderPath: {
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
    backgroundColor: THEME.card
  },
  secondaryBtnText: {
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  }
})
