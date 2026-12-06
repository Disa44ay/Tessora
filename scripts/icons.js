import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { pathToFileURL } from 'node:url'

function chunk(type, data) {
  const typeAndData = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(zlib.crc32(typeAndData))
  return Buffer.concat([length, typeAndData, crc])
}

// A plain single-colour square PNG (8-bit RGB). Placeholder icons until the real design (ROADMAP Task 10).
export function makePng(size, [r, g, b]) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // colour type: RGB
  const row = Buffer.alloc(1 + size * 3) // filter byte 0, then pixels
  for (let x = 0; x < size; x++) row.set([r, g, b], 1 + x * 3)
  const raw = Buffer.concat(Array.from({ length: size }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const GREY = [200, 200, 200]
const ICONS = { 'pwa-192x192.png': 192, 'pwa-512x512.png': 512, 'apple-touch-icon.png': 180 }

export function writeIcons(dir) {
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, size] of Object.entries(ICONS)) {
    fs.writeFileSync(path.join(dir, name), makePng(size, GREY))
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? 'public'
  writeIcons(dir)
  console.log(`Wrote ${Object.keys(ICONS).join(', ')} to ${dir}`)
}
