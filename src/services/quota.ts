import { DEFAULT_REMOTE, MOCK_MODE, type RemoteConfig } from '@/config/runtime'

export type PayState =
  | 'idle'
  | 'creating'
  | 'paying'
  | 'paid'
  | 'quota_granted'
  | 'pay_fail'
  | 'refund_pending'
  | 'refunded'
  | 'quota_rolled_back'

const KEY = 'quota-v1'

export interface QuotaState {
  day: string
  used: number
  bonus: number
  pay: PayState
  orderId: string
}

function blank(day: string): QuotaState {
  return { day, used: 0, bonus: 0, pay: 'idle', orderId: '' }
}

export function readQuota(day: string): QuotaState {
  const saved = uni.getStorageSync(KEY) as QuotaState | ''
  if (!saved || saved.day !== day) return blank(day)
  return saved
}

function write(state: QuotaState) {
  uni.setStorageSync(KEY, state)
}

export function quotaLeft(state: QuotaState, config: RemoteConfig) {
  return Math.max(0, config.daily_vision_quota + state.bonus - state.used)
}

export function consumeVision(day: string, config: RemoteConfig) {
  const state = readQuota(day)
  if (quotaLeft(state, config) <= 0) return { ok: false, code: 'E_QUOTA' as const, state }
  state.used += 1
  write(state)
  return { ok: true, code: 'OK' as const, state }
}

export async function purchaseQuota(day: string, config: RemoteConfig) {
  if (!config.enable_pay && !MOCK_MODE) return { ok: false, code: 'PAY_OFF' as const, state: readQuota(day) }
  let state = readQuota(day)
  state.pay = 'creating'
  state.orderId = `ord-${Date.now().toString(36)}`
  write(state)
  state.pay = 'paying'
  write(state)
  if (MOCK_MODE) {
    state.pay = 'paid'
    state.bonus += 5
    state.pay = 'quota_granted'
    write(state)
    return { ok: true, code: 'OK' as const, state }
  }
  try {
    const res = await uniCloud.callFunction({
      name: 'quota-pay',
      data: { action: 'create', orderId: state.orderId, day },
    })
    const result = res.result as { code: string; state: PayState; bonus?: number }
    if (result.code !== 'OK') {
      state.pay = 'pay_fail'
      write(state)
      return { ok: false, code: result.code, state }
    }
    state.pay = 'quota_granted'
    state.bonus += result.bonus || 5
    write(state)
    return { ok: true, code: 'OK' as const, state }
  } catch {
    state.pay = 'pay_fail'
    write(state)
    return { ok: false, code: 'E_NETWORK' as const, state }
  }
}

export async function refundQuota(day: string) {
  const state = readQuota(day)
  if (state.pay !== 'quota_granted' && state.pay !== 'paid') {
    return { ok: false, code: 'E_REFUND' as const, state }
  }
  state.pay = 'refund_pending'
  write(state)
  if (state.bonus >= 5) state.bonus -= 5
  state.pay = 'refunded'
  write(state)
  state.pay = 'quota_rolled_back'
  write(state)
  if (!MOCK_MODE) {
    try {
      await uniCloud.callFunction({ name: 'quota-pay', data: { action: 'refund', orderId: state.orderId } })
    } catch {
      return { ok: false, code: 'E_NETWORK' as const, state }
    }
  }
  return { ok: true, code: 'OK' as const, state }
}

export function loadRemote(): RemoteConfig {
  const saved = uni.getStorageSync('remote-config') as RemoteConfig | ''
  return saved && typeof saved === 'object' ? { ...DEFAULT_REMOTE, ...saved } : { ...DEFAULT_REMOTE }
}
