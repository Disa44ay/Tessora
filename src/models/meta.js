import { db } from './schema.js'

export async function getMeta(key) {
  const row = await db.meta.get(key)
  return row?.value
}

export async function setMeta(key, value) {
  await db.meta.put({ key, value })
}
