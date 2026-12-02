import { callCloud } from '@/services/cloud'
import { MOCK_MODE } from '@/config/runtime'

export type PayPlan = 'month' | 'quarter' | 'year'
export type PayPlatform = 'android' | 'ios'

const DAYS: Record<PayPlan, number> = { month: 31, quarter: 93, year: 366 }

export interface PayTicket {
  ok: boolean
  code: string
  proExpireAt?: number
  state?: string
  orderId?: string
}

interface PayOrder {
  code: string
  state?: string
  orderId?: string
  pro_expire_at?: number
  signData?: string
  paySig?: string
  signature?: string
  message?: string
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function virtualPay(order: PayOrder) {
  const wx = (globalThis as { wx?: { requestVirtualPayment?: (opt: Record<string, unknown>) => void } }).wx
  if (typeof wx?.requestVirtualPayment !== 'function') {
    uni.showModal({ title: '请升级微信', content: '请升级微信至最新版本后开通', showCancel: false })
    return Promise.resolve('unsupported' as const)
  }
  return new Promise<'ok' | 'cancel' | 'fail'>((resolve) => {
    wx.requestVirtualPayment?.({
      signData: order.signData,
      paySig: order.paySig,
      signature: order.signature,
      mode: 'short_series_goods',
      success: () => resolve('ok'),
      fail: (err: { errMsg?: string }) => {
        const message = String(err?.errMsg || '')
        if (message.includes('cancel') || message.includes('取消')) {
          uni.showToast({ title: '已取消', icon: 'none' })
          resolve('cancel')
          return
        }
        resolve('fail')
      },
    })
  })
}

export async function confirmMembership(orderId: string): Promise<PayTicket> {
  let wait = 400
  for (let i = 0; i < 3; i += 1) {
    try {
      const found = await callCloud<PayOrder>('quota-pay', { action: 'query', orderId })
      if (found.state === 'ACTIVATED' && found.pro_expire_at) {
        return { ok: true, code: 'OK', state: found.state, proExpireAt: found.pro_expire_at, orderId }
      }
    } catch {
      /* next backoff */
    }
    await sleep(wait)
    wait *= 2
  }
  return { ok: false, code: 'PENDING' }
}

export async function startMembershipPay(plan: PayPlan, platform: PayPlatform): Promise<PayTicket> {
  const days = DAYS[plan]
  if (MOCK_MODE) {
    return { ok: true, code: 'OK', proExpireAt: Date.now() + days * 86400000, state: 'ACTIVATED', orderId: `mock-${plan}` }
  }
  const wx = (globalThis as { wx?: { requestVirtualPayment?: unknown } }).wx
  if (typeof wx?.requestVirtualPayment !== 'function') {
    uni.showModal({ title: '请升级微信', content: '请升级微信至最新版本后开通', showCancel: false })
    return { ok: false, code: 'UPGRADE' }
  }
  const orderId = `ord-${Date.now().toString(36)}`
  let created: PayOrder
  try {
    created = await callCloud<PayOrder>('quota-pay', { action: 'create', plan, platform, orderId })
  } catch {
    return { ok: false, code: 'E_NETWORK' }
  }
  if (created.code !== 'OK') return { ok: false, code: created.code, state: created.state }
  const paid = await virtualPay(created)
  if (paid === 'cancel') return { ok: false, code: 'CANCEL' }
  if (paid === 'unsupported') return { ok: false, code: 'UPGRADE' }
  if (paid === 'ok') {
    try {
      await callCloud('quota-pay', { action: 'confirm', orderId, plan, platform })
    } catch {
      /* query still confirms */
    }
  }
  const confirmed = await confirmMembership(orderId)
  return { ...confirmed, orderId }
}
