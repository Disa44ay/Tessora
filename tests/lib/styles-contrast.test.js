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
const PAIRS = (t) => [
  ['label', ['bg']], ['label', ['bg-grouped']], ['label', ['bg-cell']],
  ['label-2', ['bg']], ['label-2', ['bg-grouped']], ['label-2', ['bg-cell']], ['label-2', ['bg-elevated']],
  ['label-2', ['bg', 'glass-bg']], ['label-2', ['bg-grouped', 'glass-bg']],
  ['placeholder', ['bg-cell', 'fill-2']], ['placeholder', ['bg-grouped', 'fill-2']],
  ['accent-text', ['bg']], ['accent-text', ['bg-grouped']], ['accent-text', ['bg-cell']], ['accent-text', ['bg-elevated']],
  ['accent-text', ['bg-cell', 'fill-2']], ['accent-text', ['bg-grouped', 'fill-2']],
  ['accent-text', ['bg', 'glass-bg']], ['accent-text', ['bg-grouped', 'glass-bg']],
  ['red-text', ['bg-cell']], ['red-text', ['bg-grouped']], ['red-text', ['bg-cell', 'fill-2']],
  ['on-accent', ['accent-fill']], ['on-accent', ['red-fill']],
  ['label', ['segment-selected']], ['label', ['bg-grouped', 'segment-track']], ['label', ['bg-cell', 'segment-track']],
]

for (const [scheme, t] of [['light', light], ['dark', dark]]) {
  describe(`text contrast, ${scheme} mode (web-build > Verify: 4.5:1 for all text)`, () => {
    for (const [fg, layers] of PAIRS(t)) {
      it(`${fg} on ${layers.join(' + ')}`, () => {
        const bg = flatten(...layers.map((l) => t[l]))
        const text = flatten(...layers.map((l) => t[l]), t[fg])
        expect(ratio(text, bg)).toBeGreaterThanOrEqual(4.5)
      })
    }
  })
}

describe('the stylesheet', () => {
  it('has no manual theme switch (dark-mode > Best practices)', () => {
    expect(css).not.toMatch(/data-theme/)
  })
  it('keeps the MIT notice of the stylesheet it is adapted from', () => {
    expect(css).toMatch(/^\/\*!/)
    expect(css).toMatch(/Permission is hereby granted/)
  })
})
