import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { measure } from '../../scripts/size.js'

const gz = (text) => zlib.gzipSync(Buffer.from(text)).length

let dir
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'size-test-'))
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('measure', () => {
  it('sums the gzipped size of .js and .css files only', () => {
    const js = 'console.log("hello ".repeat(50))'
    const css = 'body{margin:0}'.repeat(20)
    fs.writeFileSync(path.join(dir, 'a.js'), js)
    fs.writeFileSync(path.join(dir, 'a.css'), css)
    fs.writeFileSync(path.join(dir, 'a.png'), 'x'.repeat(5000))
    fs.writeFileSync(path.join(dir, 'a.html'), '<p>x</p>')
    expect(measure(dir)).toBe(gz(js) + gz(css))
  })

  it('includes nested files such as assets/', () => {
    const js = 'export const x = 1'
    fs.mkdirSync(path.join(dir, 'assets'))
    fs.writeFileSync(path.join(dir, 'assets', 'index-abc.js'), js)
    expect(measure(dir)).toBe(gz(js))
  })

  it('counts an empty file as its gzip header size, not 0', () => {
    fs.writeFileSync(path.join(dir, 'empty.js'), '')
    expect(measure(dir)).toBe(gz(''))
    expect(measure(dir)).toBeGreaterThan(0)
  })

  it('throws when the folder is missing', () => {
    expect(() => measure(path.join(dir, 'nope'))).toThrow(/not found/i)
  })
})

describe('command line', () => {
  it('exits non-zero and writes to stderr when the folder is missing', () => {
    const r = spawnSync(process.execPath, ['scripts/size.js', path.join(dir, 'nope')], { encoding: 'utf8' })
    expect(r.status).not.toBe(0)
    expect(r.stderr).toMatch(/not found/i)
  })

  it('prints the size and exits 0 for an existing folder', () => {
    fs.writeFileSync(path.join(dir, 'a.js'), 'let a = 1')
    const r = spawnSync(process.execPath, ['scripts/size.js', dir], { encoding: 'utf8' })
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/\d+ bytes/)
  })
})
