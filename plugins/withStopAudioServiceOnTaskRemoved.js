const fs = require('fs')
const path = require('path')
const {
  withAndroidManifest,
  withDangerousMod,
  withMainActivity,
  AndroidConfig
} = require('expo/config-plugins')

const PLAYBACK_SERVICE = 'expo.modules.audio.service.AudioControlsService'
const CLEANUP_SERVICE = '.TaskCleanupService'

const TASK_CLEANUP_SERVICE_KT = `package com.pulsedeck.mobile

import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.IBinder
import android.os.Process
import expo.modules.audio.service.AudioControlsService

class TaskCleanupService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    try {
      stopService(Intent(this, AudioControlsService::class.java))
    } catch (_: Exception) {
    }
    try {
      val nm = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager
      nm?.cancelAll()
    } catch (_: Exception) {
    }
    stopSelf()
    Process.killProcess(Process.myPid())
  }
}
`

module.exports = function withStopAudioServiceOnTaskRemoved(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults)
    if (!app.service) app.service = []

    const playbackService = app.service.find(
      (s) => s.$?.['android:name'] === PLAYBACK_SERVICE
    )
    if (playbackService && playbackService.$) {
      playbackService.$['android:stopWithTask'] = 'true'
    } else {
      app.service.push({
        $: {
          'android:name': PLAYBACK_SERVICE,
          'android:exported': 'false',
          'android:foregroundServiceType': 'mediaPlayback',
          'android:stopWithTask': 'true'
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'androidx.media3.session.MediaSessionService' } }]
          }
        ]
      })
    }

    const cleanupService = app.service.find(
      (s) => s.$?.['android:name'] === CLEANUP_SERVICE
    )
    if (!cleanupService) {
      app.service.push({
        $: {
          'android:name': CLEANUP_SERVICE,
          'android:exported': 'false',
          'android:stopWithTask': 'false'
        }
      })
    }

    return modConfig
  })

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const pkgDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'pulsedeck',
        'mobile'
      )
      fs.mkdirSync(pkgDir, { recursive: true })
      fs.writeFileSync(path.join(pkgDir, 'TaskCleanupService.kt'), TASK_CLEANUP_SERVICE_KT, 'utf8')
      return modConfig
    }
  ])

  config = withMainActivity(config, (modConfig) => {
    let contents = modConfig.modResults.contents
    const startStmt =
      '    try { startService(android.content.Intent(this, TaskCleanupService::class.java)) } catch (_: Exception) {}'
    if (!contents.includes('TaskCleanupService::class.java')) {
      if (contents.includes('super.onCreate(null)')) {
        contents = contents.replace(
          'super.onCreate(null)',
          `super.onCreate(null)\n${startStmt}`
        )
      } else if (contents.includes('super.onCreate(savedInstanceState)')) {
        contents = contents.replace(
          'super.onCreate(savedInstanceState)',
          `super.onCreate(savedInstanceState)\n${startStmt}`
        )
      }
      modConfig.modResults.contents = contents
    }
    return modConfig
  })

  return config
}
