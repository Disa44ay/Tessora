import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { pathToFileURL } from 'node:url'

// Total gzipped size in bytes of every .js and .css file under dir.
export function measure(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new Error(`Folder not found: ${dir}. Run "npm run build" first.`)
  }
  let total = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !/\.(js|css)$/.test(entry.name)) continue
    const file = path.join(entry.parentPath, entry.name)
    total += zlib.gzipSync(fs.readFileSync(file)).length
  }
  return total
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? 'dist'
  try {
    const bytes = measure(dir)
    console.log(`${dir}: ${bytes} bytes gzipped (${(bytes / 1024).toFixed(1)} KiB) of JS and CSS`)
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
