import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { makePng, writeIcons } from '../../scripts/icons.js'

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

describe('makePng', () => {
  it.each([180, 192, 512])('makes a valid %i x %i PNG', (size) => {
    const png = makePng(size, [200, 200, 200])
    expect(png.subarray(0, 8).equals(SIGNATURE)).toBe(true)
    expect(png.readUInt32BE(16)).toBe(size) // width
    expect(png.readUInt32BE(20)).toBe(size) // height
    expect(png[24]).toBe(8) // bit depth
    expect(png[25]).toBe(2) // colour type: RGB
  })

  it('has pixel data of the right length and colour', () => {
    const size = 4
    const png = makePng(size, [10, 20, 30])
    const idatStart = png.indexOf('IDAT') + 4
    const idatLength = png.readUInt32BE(png.indexOf('IDAT') - 4)
    const raw = zlib.inflateSync(png.subarray(idatStart, idatStart + idatLength))
    expect(raw.length).toBe(size * (1 + size * 3))
    expect([...raw.subarray(0, 4)]).toEqual([0, 10, 20, 30]) // filter byte, then first pixel
  })

  it('ends with an IEND chunk', () => {
    const png = makePng(8, [0, 0, 0])
    expect(png.subarray(png.length - 8, png.length - 4).toString('latin1')).toBe('IEND')
  })

  it('has correct checksums on every chunk', () => {
    const png = makePng(16, [1, 2, 3])
    let offset = 8
    while (offset < png.length) {
      const length = png.readUInt32BE(offset)
      const body = png.subarray(offset + 4, offset + 8 + length)
      expect(png.readUInt32BE(offset + 8 + length)).toBe(zlib.crc32(body))
      offset += 12 + length
    }
  })
})

describe('writeIcons', () => {
  let dir
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icons-test-'))
  })
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('writes the three icons the install needs', () => {
    writeIcons(dir)
    const dims = (name) => {
      const png = fs.readFileSync(path.join(dir, name))
      return [png.readUInt32BE(16), png.readUInt32BE(20)]
    }
    expect(dims('pwa-192x192.png')).toEqual([192, 192])
    expect(dims('pwa-512x512.png')).toEqual([512, 512])
    expect(dims('apple-touch-icon.png')).toEqual([180, 180])
  })
})
