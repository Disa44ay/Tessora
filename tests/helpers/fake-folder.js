// A stand-in for a folder the user picked: enough of the File System Access API for the backup code.
export function fakeFolder() {
  const files = new Map()
  let clock = 1000
  const notFound = () => Object.assign(new Error('gone'), { name: 'NotFoundError' })
  const folder = {
    files,
    permission: 'granted',
    fail: null,
    ghosts: [], // names that are listed but gone when read, like a file removed by a sync tool
    put(name, text) {
      files.set(name, { text, lastModified: ++clock })
    },
    json: (name = 'tessora-backup.json') => JSON.parse(files.get(name).text),
    isSameEntry: async (other) => other === folder,
    queryPermission: async () => folder.permission,
    requestPermission: async () => (folder.permission = 'granted'),
    async getFileHandle(name, { create } = {}) {
      if (!files.has(name) && !create) throw notFound()
      return {
        getFile: async () => ({ text: async () => files.get(name).text, lastModified: files.get(name).lastModified }),
        createWritable: async () => {
          if (folder.fail) throw folder.fail
          let buffer = ''
          return { write: async (t) => (buffer += t), close: async () => folder.put(name, buffer) }
        },
      }
    },
    async removeEntry(name) {
      if (!files.has(name)) throw notFound() // like the real API
      files.delete(name)
    },
    async *values() {
      for (const name of [...files.keys(), ...folder.ghosts]) yield { kind: 'file', name }
    },
  }
  return folder
}
