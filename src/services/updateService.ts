import { APP_VERSION, compareSemver } from '../shared/semver'
import type { UpdateCheckState } from '../shared/types'

export const GITHUB_RELEASES_URL = 'https://github.com/davide108/pulsedeck-mobile/releases'
const GITHUB_LATEST_API = 'https://api.github.com/repos/davide108/pulsedeck-mobile/releases/latest'

interface GithubReleaseAsset {
  name?: string
  browser_download_url?: string
}

interface GithubLatestResponse {
  tag_name?: string
  html_url?: string
  body?: string
  assets?: GithubReleaseAsset[]
}

export async function checkForGithubUpdate(githubToken?: string): Promise<UpdateCheckState> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)

  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': `PulseDeckMobile/${APP_VERSION}`
    }
    const cleanToken = githubToken?.trim()
    if (cleanToken) {
      headers.Authorization = `Bearer ${cleanToken}`
    }

    const res = await fetch(GITHUB_LATEST_API, {
      headers,
      signal: controller.signal
    })

    if (res.status === 404 || res.status === 401 || res.status === 403) {
      return {
        status: 'private-repo',
        latestVersion: null,
        downloadUrl: null,
        releaseUrl: GITHUB_RELEASES_URL,
        notes: null,
        message: cleanToken
          ? 'Could not read release with that GitHub token (check repo scope).'
          : 'This repo is currently private. Open Releases in your signed-in browser or add a GitHub token below.'
      }
    }

    if (!res.ok) {
      return {
        status: 'error',
        latestVersion: null,
        downloadUrl: null,
        releaseUrl: GITHUB_RELEASES_URL,
        notes: null,
        message: `GitHub returned HTTP ${res.status}`
      }
    }

    const data = (await res.json()) as GithubLatestResponse
    const rawTag = data.tag_name ?? ''
    const latestVersion = rawTag.replace(/^v/i, '')
    const releaseUrl = data.html_url || GITHUB_RELEASES_URL
    const apkAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'))
    const downloadUrl = apkAsset?.browser_download_url ?? releaseUrl

    if (compareSemver(latestVersion, APP_VERSION) > 0) {
      return {
        status: 'available',
        latestVersion,
        downloadUrl,
        releaseUrl,
        notes: data.body?.trim() || null,
        message: `PulseDeck Mobile v${latestVersion} is available!`
      }
    }

    return {
      status: 'up-to-date',
      latestVersion: latestVersion || APP_VERSION,
      downloadUrl,
      releaseUrl,
      notes: null,
      message: `You're up to date (v${APP_VERSION}).`
    }
  } catch (err) {
    return {
      status: 'error',
      latestVersion: null,
      downloadUrl: null,
      releaseUrl: GITHUB_RELEASES_URL,
      notes: null,
      message: err instanceof Error ? err.message : 'Network error checking GitHub updates.'
    }
  } finally {
    clearTimeout(timer)
  }
}
