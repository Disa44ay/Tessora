import { describe, expect, it } from 'vitest'
import { shouldShowFolderPromptHint, shouldShowHomeScreenHint } from '../../src/lib/platform.js'

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1',
  iphoneFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15',
  iphoneEdge: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/126.2592.87 Version/16.0 Mobile/15E148 Safari/604.1',
  ipadOldSafari: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  windowsChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
}

const env = (userAgent, extra = {}) => ({ userAgent, maxTouchPoints: 0, standalone: false, displayStandalone: false, ...extra })

describe('shouldShowHomeScreenHint', () => {
  it.each([
    ['iPhone Safari tab', env(UA.iphoneSafari, { maxTouchPoints: 5 }), true],
    ['iPad Safari, mobile user agent', env(UA.ipadOldSafari, { maxTouchPoints: 5 }), true],
    ['iPad Safari reporting itself as a Mac, with touch', env(UA.macSafari, { maxTouchPoints: 5 }), true],
    ['iPhone installed app (navigator.standalone)', env(UA.iphoneSafari, { maxTouchPoints: 5, standalone: true }), false],
    ['iPhone installed app (display-mode standalone)', env(UA.iphoneSafari, { maxTouchPoints: 5, displayStandalone: true }), false],
    ['iPhone Chrome', env(UA.iphoneChrome, { maxTouchPoints: 5 }), false],
    ['iPhone Firefox', env(UA.iphoneFirefox, { maxTouchPoints: 5 }), false],
    ['iPhone Edge', env(UA.iphoneEdge, { maxTouchPoints: 5 }), false],
    ['real Mac, no touch', env(UA.macSafari), false],
    ['Android Chrome', env(UA.androidChrome, { maxTouchPoints: 5 }), false],
    ['Windows Chrome', env(UA.windowsChrome), false],
    ['nothing known', undefined, false],
  ])('%s', (_name, input, expected) => {
    expect(shouldShowHomeScreenHint(input)).toBe(expected)
  })
})

// D67 (user, 2026-12-13): Android asks twice when a folder is chosen, so a line says so, on Android only.
describe('shouldShowFolderPromptHint', () => {
  it.each([
    ['Android Chrome with a folder picker', { userAgent: UA.androidChrome, hasDirectoryPicker: true }, true],
    ['Android without a folder picker', { userAgent: UA.androidChrome, hasDirectoryPicker: false }, false],
    ['Windows Chrome with a folder picker', { userAgent: UA.windowsChrome, hasDirectoryPicker: true }, false],
    ['iPhone Safari', { userAgent: UA.iphoneSafari, hasDirectoryPicker: false }, false],
    ['nothing known', undefined, false],
  ])('%s', (_name, input, expected) => {
    expect(shouldShowFolderPromptHint(input)).toBe(expected)
  })
})
