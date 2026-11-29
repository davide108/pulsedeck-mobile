const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins')

const PLAYBACK_SERVICE = 'expo.modules.audio.service.AudioControlsService'

module.exports = function withStopAudioServiceOnTaskRemoved(config) {
  return withAndroidManifest(config, (modConfig) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults)
    const service = app.service?.find((s) => s.$?.['android:name'] === PLAYBACK_SERVICE)
    if (service && service.$) {
      service.$['android:stopWithTask'] = 'true'
    } else {
      if (!app.service) app.service = []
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
    return modConfig
  })
}
