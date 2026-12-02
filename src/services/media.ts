type Source = 'camera' | 'album'

export interface PickedImage {
  dataUrl: string
  path: string
}

function wxFs() {
  const host = globalThis as { wx?: { getFileSystemManager?: () => { readFileSync: (path: string, encoding: string) => string } } }
  return host.wx?.getFileSystemManager?.()
}

function explainPermission() {
  uni.showModal({
    title: '需要相机或相册',
    content: '识别需要看一张照片。可以在设置里打开相机或相册权限，也可以先用搜索查。',
    confirmText: '去设置',
    success(res) {
      if (res.confirm) uni.openSetting({})
    },
  })
}

function fileSize(path: string): Promise<number> {
  return new Promise((resolve) => {
    uni.getFileInfo({
      filePath: path,
      success: (res) => resolve(res.size || 0),
      fail: () => resolve(Number.MAX_SAFE_INTEGER),
    })
  })
}

async function compressTo(path: string, limit: number, width: number) {
  let current = path
  let quality = 80
  for (let i = 0; i < 6; i += 1) {
    const compressed = await uni.compressImage({
      src: current,
      quality,
      compressedWidth: Math.min(Math.max(width || 1280, 320), 1280),
    })
    current = compressed.tempFilePath
    const size = await fileSize(current)
    const b64 = readBase64(current)
    if (size <= limit && b64.length <= Math.ceil(limit * 4 / 3)) return current
    quality = Math.max(15, quality - 12)
  }
  return current
}

function chooseMedia(option: UniApp.ChooseMediaOption) {
  return new Promise<UniApp.ChooseMediaSuccessCallbackResult>((resolve, reject) => {
    uni.chooseMedia({ ...option, success: resolve, fail: reject })
  })
}

function readBase64(path: string) {
  const fs = wxFs()
  if (!fs) return ''
  return fs.readFileSync(path, 'base64')
}

export async function pickAndCompressImage(sourceType: Source[]): Promise<PickedImage> {
  let temp = ''
  try {
    const chosen = await chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType,
      sizeType: ['compressed'],
    })
    temp = chosen.tempFiles?.[0]?.tempFilePath || ''
  } catch (error) {
    explainPermission()
    throw error
  }
  if (!temp) {
    explainPermission()
    throw new Error('no image')
  }
  const info = await uni.getImageInfo({ src: temp })
  const path = await compressTo(temp, 220 * 1024, info.width || 1280)
  const b64 = readBase64(path)
  if (!b64 || b64.length > 300 * 1024) {
    const tighter = await compressTo(path, 160 * 1024, Math.round((info.width || 960) * 0.7))
    const again = readBase64(tighter)
    return { path: tighter, dataUrl: `data:image/jpeg;base64,${again}` }
  }
  return { path, dataUrl: `data:image/jpeg;base64,${b64}` }
}

export async function pickTableFrames(sourceType: Source[]): Promise<PickedImage> {
  let files: string[] = []
  try {
    const chosen = await chooseMedia({
      count: 3,
      mediaType: ['image'],
      sourceType,
      sizeType: ['compressed'],
    })
    files = (chosen.tempFiles || []).map((file) => file.tempFilePath).filter(Boolean).slice(0, 3)
  } catch (error) {
    explainPermission()
    throw error
  }
  if (!files.length) {
    explainPermission()
    throw new Error('no frame')
  }
  const packed: string[] = []
  for (const file of files) {
    const info = await uni.getImageInfo({ src: file })
    packed.push(await compressTo(file, 90 * 1024, info.width || 960))
  }
  let chosenPath = packed[0]
  let b64 = readBase64(chosenPath)
  if (packed.length > 1) {
    const sizes = packed.map((path) => readBase64(path))
    const total = sizes.reduce((sum, item) => sum + item.length, 0)
    if (total <= 450 * 1024) {
      chosenPath = packed[0]
      b64 = sizes[0]
    }
  }
  if (b64.length > 300 * 1024) {
    chosenPath = await compressTo(chosenPath, 90 * 1024, 720)
    b64 = readBase64(chosenPath)
  }
  return { path: chosenPath, dataUrl: `data:image/jpeg;base64,${b64}` }
}
