const fs = require('fs')
const path = require('path')
const {
  withAndroidManifest,
  withDangerousMod,
  AndroidConfig
} = require('expo/config-plugins')

const NETWORK_SECURITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
`

module.exports = function withLocalNetworkCleartext(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults)
    if (!app.$) app.$ = {}
    app.$['android:usesCleartextTraffic'] = 'true'
    app.$['android:networkSecurityConfig'] = '@xml/network_security_config'
    return modConfig
  })

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const xmlDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml'
      )
      fs.mkdirSync(xmlDir, { recursive: true })
      fs.writeFileSync(
        path.join(xmlDir, 'network_security_config.xml'),
        NETWORK_SECURITY_CONFIG_XML,
        'utf8'
      )
      return modConfig
    }
  ])

  return config
}
