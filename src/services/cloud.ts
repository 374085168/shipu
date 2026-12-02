import { DEPLOY } from '@/config/deploy'

interface WxCloud {
  init: (opt: { env?: string; traceUser?: boolean }) => void
  callFunction: (opt: {
    name: string
    data?: unknown
    success?: (res: { result: unknown }) => void
    fail?: (err: unknown) => void
  }) => void
}

function wxHost() {
  return (globalThis as { wx?: { cloud?: WxCloud } }).wx
}

let booted = false

export function initCloud() {
  const wx = wxHost()
  if (!wx?.cloud || booted) return
  wx.cloud.init({ env: DEPLOY.CLOUD_ENV_ID || undefined, traceUser: true })
  booted = true
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isReadOnly(name: string, data: unknown, opts?: { retryReadOnly?: boolean }) {
  if (opts?.retryReadOnly) return true
  const payload = (data || {}) as { action?: string; mode?: string }
  return name === 'get_config' || name === 'barcode' || payload.action === 'get_config' || payload.mode === 'barcode'
}

export async function callCloud<T>(name: string, data?: unknown, opts?: { retryReadOnly?: boolean }): Promise<T> {
  initCloud()
  const run = () => new Promise<T>((resolve, reject) => {
    const wx = wxHost()
    if (!wx?.cloud) {
      reject(new Error('cloud unavailable'))
      return
    }
    wx.cloud.callFunction({
      name,
      data,
      success: (res) => resolve(res.result as T),
      fail: reject,
    })
  })
  try {
    return await run()
  } catch (error) {
    if (!isReadOnly(name, data, opts)) throw error
    await sleep(500)
    return run()
  }
}
