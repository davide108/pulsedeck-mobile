import Ionicons from '@expo/vector-icons/Ionicons'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import {
  executeWifiPlaylistSync,
  fetchSyncManifest,
  previewWifiPlaylistSync,
  SyncCancelledError,
  type WifiSyncPreview,
  type WifiSyncProgress,
  type WifiSyncSummary
} from '../services/wifiSyncService'
import {
  formatBytes,
  parseManualSyncConnection,
  parseSyncLink,
  type WifiSyncConnection,
  type WifiSyncManifest
} from '../shared/wifiSync'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, THEME } from '../theme/colors'

type ModalStep = 'connect' | 'connecting' | 'preview' | 'importing' | 'done'
type ConnectMode = 'qr' | 'manual'

interface WifiSyncImportModalProps {
  visible: boolean
  onClose: () => void
  onImported?: (summary: WifiSyncSummary) => void
}

export function WifiSyncImportModal({
  visible,
  onClose,
  onImported
}: WifiSyncImportModalProps) {
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const [permission, requestPermission] = useCameraPermissions()

  const [step, setStep] = useState<ModalStep>('connect')
  const [connectMode, setConnectMode] = useState<ConnectMode>('qr')
  const [hostInput, setHostInput] = useState('')
  const [pinInput, setPinInput] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [connection, setConnection] = useState<WifiSyncConnection | null>(null)
  const [manifest, setManifest] = useState<WifiSyncManifest | null>(null)
  const [preview, setPreview] = useState<WifiSyncPreview | null>(null)
  const [progress, setProgress] = useState<WifiSyncProgress | null>(null)
  const [summary, setSummary] = useState<WifiSyncSummary | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const scanLockRef = useRef(false)
  const scanResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const detectedLink = useMemo(() => parseSyncLink(hostInput), [hostInput])

  const abortActiveTask = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
  }, [])

  const clearScanTimer = useCallback(() => {
    if (scanResetTimerRef.current) {
      clearTimeout(scanResetTimerRef.current)
      scanResetTimerRef.current = null
    }
  }, [])

  const resetModalState = useCallback(() => {
    abortActiveTask()
    clearScanTimer()
    scanLockRef.current = false
    setStep('connect')
    setErrorMessage(null)
    setConnection(null)
    setManifest(null)
    setPreview(null)
    setProgress(null)
    setSummary(null)
  }, [abortActiveTask, clearScanTimer])

  useEffect(() => {
    if (!visible) {
      resetModalState()
    }
    return () => {
      abortActiveTask()
      clearScanTimer()
    }
  }, [visible, resetModalState, abortActiveTask, clearScanTimer])

  const handleClose = () => {
    if (step === 'importing') return
    resetModalState()
    onClose()
  }

  const connectAndLoadPreview = useCallback(
    async (conn: WifiSyncConnection) => {
      abortActiveTask()
      const controller = new AbortController()
      abortRef.current = controller

      setConnection(conn)
      setErrorMessage(null)
      setStep('connecting')

      try {
        const fetchedManifest = await fetchSyncManifest(conn, controller.signal)
        if (controller.signal.aborted) return
        const computedPreview = await previewWifiPlaylistSync(fetchedManifest)
        if (controller.signal.aborted) return

        setManifest(fetchedManifest)
        setPreview(computedPreview)
        setStep('preview')
      } catch (err) {
        if (err instanceof SyncCancelledError || controller.signal.aborted) {
          setStep('connect')
          scanLockRef.current = false
          return
        }
        setErrorMessage(err instanceof Error ? err.message : 'Failed to connect to PC.')
        setStep('connect')
        scanLockRef.current = false
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
      }
    },
    [abortActiveTask]
  )

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (scanLockRef.current || step !== 'connect' || connectMode !== 'qr') return
    scanLockRef.current = true

    const parsed = parseSyncLink(result.data)
    if (!parsed) {
      setErrorMessage('That QR code is not a PulseDeck Wi-Fi sync link.')
      clearScanTimer()
      scanResetTimerRef.current = setTimeout(() => {
        scanLockRef.current = false
      }, 1500)
      return
    }

    void connectAndLoadPreview(parsed)
  }

  const handleManualConnect = () => {
    const parsed = parseManualSyncConnection(hostInput, pinInput)
    if (!parsed.ok) {
      setErrorMessage(parsed.error)
      return
    }
    void connectAndLoadPreview(parsed.connection)
  }

  const handleStartImport = async () => {
    if (!connection || !manifest) return
    abortActiveTask()
    const controller = new AbortController()
    abortRef.current = controller

    setErrorMessage(null)
    setProgress({
      phase: 'matching',
      totalTracks: manifest.tracks.length,
      processedTracks: 0,
      matchedCount: 0,
      downloadedCount: 0,
      skippedCount: 0,
      bytesDownloaded: 0,
      totalBytesToDownload: preview?.bytesToDownload ?? 0,
      currentTrackTitle: null
    })
    setStep('importing')

    try {
      const result = await executeWifiPlaylistSync(connection, manifest, {
        signal: controller.signal,
        onProgress: (next) => setProgress(next)
      })
      if (controller.signal.aborted) return
      setSummary(result)
      setStep('done')
    } catch (err) {
      if (err instanceof SyncCancelledError || controller.signal.aborted) {
        setErrorMessage('Sync cancelled.')
        setStep('preview')
        return
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : manifest.sourceType === 'tracks'
            ? 'Song import failed.'
            : 'Playlist import failed.'
      )
      setStep('preview')
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
      }
    }
  }

  const progressRatio = useMemo(() => {
    if (!progress || progress.totalTracks <= 0) return 1
    if (progress.phase === 'finalizing' || progress.phase === 'done') return 1
    const trackRatio = progress.processedTracks / progress.totalTracks
    if (progress.totalBytesToDownload > 0) {
      const byteRatio = Math.min(0.99, progress.bytesDownloaded / progress.totalBytesToDownload)
      return Math.max(trackRatio, byteRatio)
    }
    return trackRatio
  }, [progress])

  const renderCameraScanner = () => {
    if (!permission) {
      return (
        <View style={styles.cameraFallback}>
          <ActivityIndicator size="small" color={palette.glow} />
          <Text style={styles.cameraFallbackText}>Checking camera permission...</Text>
        </View>
      )
    }

    if (!permission.granted) {
      const canAsk = permission.canAskAgain !== false
      return (
        <View style={styles.cameraFallback}>
          <Ionicons name="qr-code-outline" size={34} color={palette.glow} />
          <Text style={styles.cameraFallbackTitle}>Camera Access Needed</Text>
          <Text style={styles.cameraFallbackText}>
            Allow camera access to scan the QR code shown in PulseDeck Desktop, or switch to
            Manual Entry.
          </Text>
          <Pressable
            onPress={() => {
              if (canAsk) {
                void requestPermission()
              } else {
                void Linking.openSettings()
              }
            }}
            style={({ pressed }) => [
              styles.primaryBtn,
              styles.inlineActionBtn,
              { backgroundColor: palette.primary },
              pressed && styles.pressed
            ]}
          >
            <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>
              {canAsk ? 'Allow Camera' : 'Open App Settings'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setErrorMessage(null)
              setConnectMode('manual')
            }}
            style={({ pressed }) => [styles.textLinkBtn, pressed && styles.pressed]}
          >
            <Text style={[styles.textLink, { color: palette.glow }]}>Use Manual Entry Instead</Text>
          </Pressable>
        </View>
      )
    }

    return (
      <View style={styles.cameraWrap}>
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleBarcodeScanned}
        />
        <View pointerEvents="none" style={styles.cameraOverlay}>
          <View style={[styles.reticle, { borderColor: palette.glow }]} />
          <Text style={styles.cameraHint}>
            Point at the QR code in PulseDeck Desktop → Send to Mobile
          </Text>
        </View>
      </View>
    )
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}
      >
        <Pressable
          style={styles.backdrop}
          onPress={step === 'importing' ? undefined : handleClose}
        >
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
                <Text style={styles.title}>Import from PC</Text>
                <Text style={styles.sub}>
                  Sync songs, playlists & Liked Songs over local Wi-Fi
                </Text>
              </View>
              {step !== 'importing' && (
                <Pressable
                  onPress={handleClose}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close Wi-Fi import"
                  style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="close" size={19} color={THEME.textMuted} />
                </Pressable>
              )}
            </View>

            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {errorMessage && (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={16} color={THEME.danger} />
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}

              {step === 'connect' && (
                <View style={styles.section}>
                  <View style={styles.segmentWrap}>
                    <Pressable
                      onPress={() => {
                        setErrorMessage(null)
                        scanLockRef.current = false
                        setConnectMode('qr')
                      }}
                      style={[
                        styles.segmentBtn,
                        connectMode === 'qr' && {
                          backgroundColor: palette.softBg,
                          borderColor: palette.border
                        }
                      ]}
                    >
                      <Ionicons
                        name="qr-code-outline"
                        size={15}
                        color={connectMode === 'qr' ? palette.glow : THEME.textMuted}
                      />
                      <Text
                        style={[
                          styles.segmentText,
                          connectMode === 'qr' && { color: THEME.text }
                        ]}
                      >
                        Scan QR
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setErrorMessage(null)
                        setConnectMode('manual')
                      }}
                      style={[
                        styles.segmentBtn,
                        connectMode === 'manual' && {
                          backgroundColor: palette.softBg,
                          borderColor: palette.border
                        }
                      ]}
                    >
                      <Ionicons
                        name="keypad-outline"
                        size={15}
                        color={connectMode === 'manual' ? palette.glow : THEME.textMuted}
                      />
                      <Text
                        style={[
                          styles.segmentText,
                          connectMode === 'manual' && { color: THEME.text }
                        ]}
                      >
                        Manual
                      </Text>
                    </Pressable>
                  </View>

                  {connectMode === 'qr' ? (
                    renderCameraScanner()
                  ) : (
                    <View style={styles.manualForm}>
                      <View style={styles.fieldGroup}>
                        <Text style={styles.fieldLabel}>PC Host Address or Sync Link</Text>
                        <TextInput
                          value={hostInput}
                          onChangeText={(val) => {
                            setHostInput(val)
                            if (errorMessage) setErrorMessage(null)
                          }}
                          placeholder="192.168.1.42:4546 or /sync?token=..."
                          placeholderTextColor={THEME.textDim}
                          autoCapitalize="none"
                          autoCorrect={false}
                          returnKeyType={detectedLink ? 'go' : 'next'}
                          onSubmitEditing={() => {
                            if (detectedLink) handleManualConnect()
                          }}
                          style={styles.input}
                        />
                      </View>

                      {detectedLink ? (
                        <View
                          style={[
                            styles.linkBadge,
                            { borderColor: palette.border, backgroundColor: palette.softBg }
                          ]}
                        >
                          <Ionicons name="checkmark-circle" size={16} color={palette.glow} />
                          <Text style={styles.linkBadgeText}>
                            Sync link detected — PIN not required
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.fieldGroup}>
                          <Text style={styles.fieldLabel}>4-Digit PIN</Text>
                          <TextInput
                            value={pinInput}
                            onChangeText={(val) => {
                              setPinInput(val.replace(/[^0-9]/g, '').slice(0, 4))
                              if (errorMessage) setErrorMessage(null)
                            }}
                            placeholder="1234"
                            placeholderTextColor={THEME.textDim}
                            keyboardType="number-pad"
                            maxLength={4}
                            returnKeyType="go"
                            onSubmitEditing={handleManualConnect}
                            style={[styles.input, styles.pinInput]}
                          />
                        </View>
                      )}

                      <Pressable
                        onPress={handleManualConnect}
                        style={({ pressed }) => [
                          styles.primaryBtn,
                          { backgroundColor: palette.primary },
                          pressed && styles.pressed
                        ]}
                      >
                        <Ionicons name="wifi-outline" size={18} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>Connect</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )}

              {step === 'connecting' && (
                <View style={styles.centerCard}>
                  <ActivityIndicator size="large" color={palette.glow} />
                  <Text style={styles.centerTitle}>Connecting to PC...</Text>
                  <Text numberOfLines={1} style={styles.centerSub}>
                    {connection?.baseUrl}
                  </Text>
                  <Pressable
                    onPress={() => {
                      abortActiveTask()
                      scanLockRef.current = false
                      setStep('connect')
                    }}
                    style={({ pressed }) => [styles.secondaryBtn, styles.inlineSecondaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.secondaryBtnText}>Cancel</Text>
                  </Pressable>
                </View>
              )}

              {step === 'preview' && manifest && preview && (
                <View style={styles.section}>
                  <View
                    style={[
                      styles.infoCard,
                      { borderColor: palette.border, backgroundColor: THEME.glassPanel }
                    ]}
                  >
                    <View style={styles.infoTitleRow}>
                      <View
                        style={[
                          styles.infoIcon,
                          { backgroundColor: palette.softBg, borderColor: palette.border }
                        ]}
                      >
                        <Ionicons
                          name={
                            manifest.sourceType === 'liked'
                              ? 'heart'
                              : manifest.sourceType === 'tracks'
                                ? 'musical-note'
                                : 'musical-notes'
                          }
                          size={20}
                          color={manifest.sourceType === 'liked' ? THEME.rose : palette.glow}
                        />
                      </View>
                      <View style={styles.infoTextCol}>
                        <Text numberOfLines={2} style={styles.infoTitle}>
                          {manifest.sourceType === 'tracks' && manifest.tracks.length === 1
                            ? manifest.tracks[0]?.title || manifest.playlistName
                            : manifest.playlistName}
                        </Text>
                        <Text numberOfLines={1} style={styles.infoSub}>
                          {manifest.sourceType === 'tracks' && manifest.tracks.length === 1 && manifest.tracks[0]?.artist
                            ? `${manifest.tracks[0].artist} · From ${manifest.hostName}`
                            : `From ${manifest.hostName}`}
                        </Text>
                      </View>
                    </View>

                    {manifest.sourceType === 'liked' && (
                      <View style={styles.likedBadge}>
                        <Ionicons name="heart" size={13} color={THEME.rose} />
                        <Text style={styles.likedBadgeText}>
                          Liked Songs — tracks will also be marked Liked on this phone
                        </Text>
                      </View>
                    )}

                    {manifest.sourceType === 'tracks' && (
                      <View
                        style={[
                          styles.linkBadge,
                          { borderColor: palette.border, backgroundColor: palette.softBg }
                        ]}
                      >
                        <Ionicons name="library-outline" size={14} color={palette.glow} />
                        <Text style={styles.linkBadgeText}>
                          Songs only — added directly to your Library (no playlist created)
                        </Text>
                      </View>
                    )}

                    <View style={styles.statsRow}>
                      <View style={styles.statBox}>
                        <Text style={styles.statValue}>{manifest.tracks.length}</Text>
                        <Text style={styles.statLabel}>
                          {manifest.tracks.length === 1 ? 'Song' : 'Total Tracks'}
                        </Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={styles.statValue}>{preview.matchedCount}</Text>
                        <Text style={styles.statLabel}>On Phone</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={[styles.statValue, { color: palette.glow }]}>
                          {preview.toDownloadCount}
                        </Text>
                        <Text style={styles.statLabel}>
                          To Download ({formatBytes(preview.bytesToDownload)})
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.footerBtns}>
                    <Pressable
                      onPress={() => void handleStartImport()}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        { backgroundColor: palette.primary },
                        pressed && styles.pressed
                      ]}
                    >
                      <Ionicons name="cloud-download-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>
                        {manifest.sourceType === 'tracks'
                          ? manifest.tracks.length === 1
                            ? 'Import 1 Song'
                            : `Import ${manifest.tracks.length} Songs`
                          : manifest.sourceType === 'liked'
                            ? 'Import Liked Songs'
                            : 'Import Playlist'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setErrorMessage(null)
                        scanLockRef.current = false
                        setStep('connect')
                      }}
                      style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.secondaryBtnText}>Back</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {step === 'importing' && progress && (
                <View style={styles.section}>
                  <View style={styles.infoCard}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressTitle}>
                        {progress.phase === 'matching'
                          ? 'Matching local library...'
                          : progress.phase === 'finalizing'
                            ? manifest?.sourceType === 'tracks'
                              ? 'Updating library...'
                              : 'Saving playlist...'
                            : manifest?.sourceType === 'tracks'
                              ? 'Syncing songs...'
                              : 'Syncing tracks...'}
                      </Text>
                      <Text style={[styles.progressCount, { color: palette.glow }]}>
                        {progress.processedTracks} / {progress.totalTracks}
                      </Text>
                    </View>

                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: palette.primary,
                            width: `${Math.round(progressRatio * 100)}%`
                          }
                        ]}
                      />
                    </View>

                    {progress.currentTrackTitle && (
                      <Text numberOfLines={1} style={styles.currentTrack}>
                        {progress.currentTrackTitle}
                      </Text>
                    )}

                    <View style={styles.statsRow}>
                      <View style={styles.statBox}>
                        <Text style={styles.statValue}>{progress.matchedCount}</Text>
                        <Text style={styles.statLabel}>Matched</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={[styles.statValue, { color: palette.glow }]}>
                          {progress.downloadedCount}
                        </Text>
                        <Text style={styles.statLabel}>Downloaded</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={styles.statValue}>{progress.skippedCount}</Text>
                        <Text style={styles.statLabel}>Skipped</Text>
                      </View>
                    </View>

                    {progress.totalBytesToDownload > 0 && (
                      <Text style={styles.bytesSub}>
                        {formatBytes(progress.bytesDownloaded)} /{' '}
                        {formatBytes(progress.totalBytesToDownload)}
                      </Text>
                    )}
                  </View>

                  <Pressable
                    onPress={abortActiveTask}
                    style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.secondaryBtnText}>Cancel Import</Text>
                  </Pressable>
                </View>
              )}

              {step === 'done' && summary && (
                <View style={styles.section}>
                  <View
                    style={[
                      styles.infoCard,
                      { borderColor: palette.border, backgroundColor: THEME.glassPanel }
                    ]}
                  >
                    <View style={styles.doneHeader}>
                      <Ionicons name="checkmark-circle" size={28} color={palette.glow} />
                      <View style={styles.infoTextCol}>
                        <Text style={styles.infoTitle}>
                          {summary.sourceType === 'tracks' ? 'Added to Library' : 'Import Complete'}
                        </Text>
                        <Text numberOfLines={1} style={styles.infoSub}>
                          {summary.sourceType === 'tracks'
                            ? `${summary.totalTracks === 1 ? '1 song' : `${summary.totalTracks} songs`} synced · no playlist created`
                            : summary.playlistName}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.statsRow}>
                      <View style={styles.statBox}>
                        <Text style={styles.statValue}>{summary.matchedCount}</Text>
                        <Text style={styles.statLabel}>Matched</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={[styles.statValue, { color: palette.glow }]}>
                          {summary.downloadedCount}
                        </Text>
                        <Text style={styles.statLabel}>Downloaded</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={styles.statValue}>{summary.skippedCount}</Text>
                        <Text style={styles.statLabel}>Skipped</Text>
                      </View>
                    </View>

                    {summary.sourceType === 'liked' && (
                      <View style={styles.likedBadge}>
                        <Ionicons name="heart" size={13} color={THEME.rose} />
                        <Text style={styles.likedBadgeText}>
                          All imported tracks were also marked as Liked.
                        </Text>
                      </View>
                    )}

                    {!summary.notifiedPc && (
                      <Text style={styles.noteText}>
                        Saved offline on your phone (PC sync window was already closed).
                      </Text>
                    )}

                    {summary.failedTracks.length > 0 && (
                      <View style={styles.failedList}>
                        <Text style={styles.failedHeading}>Skipped tracks:</Text>
                        {summary.failedTracks.slice(0, 5).map((name, idx) => (
                          <Text key={`${name}-${idx}`} numberOfLines={1} style={styles.failedItem}>
                            • {name}
                          </Text>
                        ))}
                        {summary.failedTracks.length > 5 && (
                          <Text style={styles.failedItem}>
                            +{summary.failedTracks.length - 5} more
                          </Text>
                        )}
                      </View>
                    )}
                  </View>

                  <View style={styles.footerBtns}>
                    <Pressable
                      onPress={() => {
                        const finalSummary = summary
                        resetModalState()
                        if (onImported) {
                          onImported(finalSummary)
                        } else {
                          onClose()
                        }
                      }}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        { backgroundColor: palette.primary },
                        pressed && styles.pressed
                      ]}
                    >
                      <Ionicons
                        name={summary.sourceType === 'tracks' || summary.playlistId === null ? 'musical-notes' : 'list'}
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.primaryBtnText}>
                        {summary.sourceType === 'tracks' || summary.playlistId === null
                          ? 'View Library'
                          : 'Open Playlist'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={handleClose}
                      style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.secondaryBtnText}>Done</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  keyboardWrap: {
    flex: 1
  },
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
    maxHeight: '88%',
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
  body: {
    maxHeight: 520
  },
  bodyContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 12
  },
  section: {
    gap: 12
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    backgroundColor: 'rgba(239, 68, 68, 0.14)'
  },
  errorText: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12.5,
    lineHeight: 18
  },
  segmentWrap: {
    flexDirection: 'row',
    gap: 8,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  segmentText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13,
    fontWeight: '600'
  },
  cameraWrap: {
    height: 250,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: '#05060A'
  },
  camera: {
    flex: 1
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(5, 6, 10, 0.25)'
  },
  reticle: {
    width: 150,
    height: 150,
    borderRadius: 20,
    borderWidth: 2,
    backgroundColor: 'transparent'
  },
  cameraHint: {
    marginTop: 14,
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    backgroundColor: 'rgba(9, 10, 15, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    overflow: 'hidden'
  },
  cameraFallback: {
    paddingVertical: 26,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel,
    alignItems: 'center',
    gap: 10
  },
  cameraFallbackTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 15,
    fontWeight: '700'
  },
  cameraFallbackText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18
  },
  inlineActionBtn: {
    paddingHorizontal: 18
  },
  textLinkBtn: {
    paddingVertical: 4
  },
  textLink: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: '600'
  },
  manualForm: {
    gap: 12
  },
  fieldGroup: {
    gap: 6
  },
  fieldLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600'
  },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13.5
  },
  pinInput: {
    letterSpacing: 6,
    fontSize: 18,
    fontWeight: '700'
  },
  linkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1
  },
  linkBadgeText: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '600'
  },
  centerCard: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10
  },
  centerTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 15.5,
    fontWeight: '700'
  },
  centerSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5
  },
  inlineSecondaryBtn: {
    paddingHorizontal: 22,
    marginTop: 6
  },
  infoCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel,
    gap: 12
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  doneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  infoIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  infoTextCol: {
    flex: 1,
    minWidth: 0
  },
  infoTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 16,
    fontWeight: '700'
  },
  infoSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2
  },
  likedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    backgroundColor: THEME.roseSoft
  },
  likedBadgeText: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12,
    fontWeight: '600'
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8
  },
  statBox: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    backgroundColor: 'rgba(9, 10, 15, 0.35)',
    alignItems: 'center'
  },
  statValue: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 16,
    fontWeight: '800'
  },
  statLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 2
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  progressTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14,
    fontWeight: '700'
  },
  progressCount: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '700'
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden'
  },
  progressFill: {
    height: '100%',
    borderRadius: 999
  },
  currentTrack: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5
  },
  bytesSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 11.5,
    textAlign: 'center'
  },
  noteText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12
  },
  failedList: {
    gap: 3
  },
  failedHeading: {
    fontFamily: FONT_FAMILY,
    color: THEME.danger,
    fontSize: 12,
    fontWeight: '700'
  },
  failedItem: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12
  },
  footerBtns: {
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
