const CAP = 200 * 1024 * 1024

interface FsFile {
  mkdirSync?: (path: string, recursive?: boolean) => void
  writeFileSync: (path: string, data: string, encoding: string) => void
  readFileSync: (path: string, encoding: string) => string
  readdirSync?: (path: string) => string[]
  statSync?: (path: string) => { size: number; lastModifiedTime?: number }
  unlinkSync?: (path: string) => void
}

function host() {
  const wx = (globalThis as { wx?: { env?: { USER_DATA_PATH?: string }; getFileSystemManager?: () => FsFile } }).wx
  return {
    root: wx?.env?.USER_DATA_PATH ? `${wx.env.USER_DATA_PATH}/shipu-cache` : '',
    fs: wx?.getFileSystemManager?.(),
  }
}

function prune(fs: FsFile, root: string) {
  if (!fs.readdirSync || !fs.statSync || !fs.unlinkSync) return
  const names = fs.readdirSync(root) || []
  const rows = names.map((name) => {
    const path = `${root}/${name}`
    const stat = fs.statSync?.(path)
    return { path, size: stat?.size || 0, time: stat?.lastModifiedTime || 0 }
  }).sort((a, b) => a.time - b.time)
  let total = rows.reduce((sum, row) => sum + row.size, 0)
  for (const row of rows) {
    if (total <= CAP) break
    fs.unlinkSync(row.path)
    total -= row.size
  }
}

export function writeTextFile(name: string, text: string) {
  const { fs, root } = host()
  if (!fs || !root) return ''
  try { fs.mkdirSync?.(root, true) } catch { /* already there */ }
  const path = `${root}/${name}`
  fs.writeFileSync(path, text, 'utf8')
  prune(fs, root)
  return path
}

export function readTextFile(name: string) {
  const { fs, root } = host()
  if (!fs || !root) return ''
  try {
    return fs.readFileSync(`${root}/${name}`, 'utf8')
  } catch {
    return ''
  }
}
