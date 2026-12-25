import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Task 10 / D67: every text pair reaches 4.5:1 in light and dark (apple-design web-build > Verify).
// The check reads the real tokens from src/styles.css, so a changed colour is tested.
const css = readFileSync('src/styles.css', 'utf8')

function block(re) {
  const m = css.match(re)
  if (!m) throw new Error(`block not found: ${re}`)
  return m[1]
}
function tokens(text) {
  const out = {}
  for (const m of text.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim()
  return out
}
const light = tokens(block(/:root\s*\{([^}]*)\}/))
const dark = { ...light, ...tokens(block(/prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/)) }

function parse(value) {
  const hex = value.match(/^#([0-9a-f]{6})$/i)
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1)
  const rgba = value.match(/^rgba?\(([^)]+)\)$/)
  if (rgba) {
    const p = rgba[1].split(',').map(Number)
    return [p[0], p[1], p[2], p[3] ?? 1]
  }
  throw new Error(`cannot read colour: ${value}`)
}
// Blend colours from the back layer to the front layer (web-build > Verify, step 1).
function flatten(...layers) {
  let base = parse(layers[0])
  for (const layer of layers.slice(1)) {
    const [r, g, b, a] = parse(layer)
    base = [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a), 1]
  }
  return base
}
function luminance([r, g, b]) {
  const lin = (v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
function ratio(fg, bg) {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

// [text colour, [layers behind it, back to front]]
// Porcelain & Sapphire (user, 2026-12-26). The light colours are the guide's; the dark ones were chosen for this app
// because the guide has no dark theme, and are checked here the same way.
const PAIRS = () => [
  ['ink', ['canvas']], ['ink', ['card']], ['ink', ['track']], ['ink', ['slot-fill']],
  ['ink-2', ['canvas']], ['ink-2', ['card']], ['ink-2', ['track']], ['ink-2', ['slot-fill']],
  ['ink-3', ['canvas']], ['ink-3', ['card']], ['ink-3', ['track']], ['ink-3', ['slot-fill']],
  ['sapphire-text', ['canvas']], ['sapphire-text', ['card']], ['sapphire-text', ['card', 'sapphire-wash']],
  ['danger-text', ['canvas']], ['danger-text', ['card']],
  ['on-action', ['action']], ['on-action', ['action-hover']],
  ['on-sapphire', ['sapphire-fill']],
]
// Non-text parts (focus ring, filled controls) need 3:1 against what they sit on (WCAG 1.4.11).
const NON_TEXT = () => [
  ['sapphire-text', ['canvas']], ['sapphire-text', ['card']],
  ['action', ['canvas']], ['action', ['card']],
]

for (const [scheme, t] of [['light', light], ['dark', dark]]) {
  describe(`text contrast, ${scheme} mode (4.5:1 for all text)`, () => {
    for (const [fg, layers] of PAIRS()) {
      it(`${fg} on ${layers.join(' + ')}`, () => {
        const bg = flatten(...layers.map((l) => t[l]))
        const text = flatten(...layers.map((l) => t[l]), t[fg])
        expect(ratio(text, bg)).toBeGreaterThanOrEqual(4.5)
      })
    }
  })
  describe(`non-text contrast, ${scheme} mode (3:1 for the focus ring and filled controls)`, () => {
    for (const [fg, layers] of NON_TEXT()) {
      it(`${fg} on ${layers.join(' + ')}`, () => {
        const bg = flatten(...layers.map((l) => t[l]))
        expect(ratio(flatten(t[fg]), bg)).toBeGreaterThanOrEqual(3)
      })
    }
  })
}

// Guide section 2: these light colours are fixed by the user's design reference.
describe('the light palette matches the style guide (docs/design-reference/01_STYLE_GUIDE.md)', () => {
  it('uses the named colours', () => {
    expect(light).toMatchObject({
      canvas: '#f4f5f7', card: '#ffffff', hairline: '#e2e5eb', track: '#eceef2', backing: '#e5e8ef',
      'slot-fill': '#fafbfd', 'slot-border': '#cbd1dc', action: '#141619', 'action-hover': '#252930',
      ink: '#181b20', 'ink-2': '#4b5262', 'ink-3': '#5f6778', 'sapphire-fill': '#2563eb',
    })
  })
})

describe('the stylesheet', () => {
  it('has no manual theme switch (dark-mode > Best practices)', () => {
    expect(css).not.toMatch(/data-theme/)
  })
  it('keeps the MIT notice of the stylesheet it is adapted from', () => {
    expect(css).toMatch(/^\/\*!/)
    expect(css).toMatch(/Permission is hereby granted/)
  })
})
