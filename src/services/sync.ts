import { mergeLedgers } from '@/engines/portion'
import { callCloud } from '@/services/cloud'
import { useLedger, type LedgerItem } from '@/stores/ledger'
import { usePrefs } from '@/stores/prefs'

export async function syncLedger(isPro = false) {
  const ledger = useLedger()
  if (isPro !== true) {
    const remote = (uni.getStorageSync('ledger-remote') || []) as LedgerItem[]
    const merged = mergeLedgers(ledger.items, remote)
    ledger.replaceAll(merged.rows)
    uni.setStorageSync('ledger-remote', merged.rows)
    return { code: 'OK', conflicts: merged.conflicts, message: '已在本机合并。' }
  }
  try {
    const res = await callCloud<{ code: string; rows: LedgerItem[]; conflicts: number; message: string }>('sync-data', {
      action: 'sync_ledger',
      rows: ledger.items,
    })
    if (res.code === 'OK' && Array.isArray(res.rows)) ledger.replaceAll(res.rows)
    return res
  } catch {
    return { code: 'E_NETWORK', conflicts: 0, message: '网络不可用，账本仍留在本机。', rows: ledger.items }
  }
}

export async function pullRemoteConfig() {
  try {
    const res = await callCloud<{ code: string; config?: Record<string, unknown> }>('sync-data', { action: 'get_config' }, { retryReadOnly: true })
    if (res?.config) uni.setStorageSync('remote-config', res.config)
    return res
  } catch {
    return { code: 'E_NETWORK' }
  }
}

export async function claimInvite(inviter: string) {
  const prefs = usePrefs()
  const mine = prefs.deviceId
  if (!inviter || inviter === mine) return { code: 'E_VALIDATE' }
  if (uni.getStorageSync('invite-claimed')) return { code: 'E_VALIDATE', message: '这份邀请已经领过。' }
  try {
    const res = await callCloud<{ code: string; days?: number }>('sync-data', {
      action: 'claim_invite',
      inviter_hash: inviter,
      invitee_hash: mine,
    })
    if (res.code === 'OK' && res.days) {
      const base = Math.max(Date.now(), prefs.adFreeUntil)
      prefs.adFreeUntil = base + res.days * 86400000
      prefs.persist()
      uni.setStorageSync('invite-claimed', 1)
    }
    return res
  } catch {
    return { code: 'E_NETWORK' }
  }
}

export async function pullInviteBonus() {
  const prefs = usePrefs()
  if (uni.getStorageSync('invite-bonus-pulled')) return { code: 'OK', days: 0 }
  try {
    const res = await callCloud<{ code: string; days?: number }>('sync-data', {
      action: 'pull_invite_bonus',
      inviter_hash: prefs.deviceId,
    })
    if (res.code === 'OK' && res.days) {
      const base = Math.max(Date.now(), prefs.adFreeUntil)
      prefs.adFreeUntil = base + res.days * 86400000
      prefs.persist()
      uni.setStorageSync('invite-bonus-pulled', 1)
    }
    return res
  } catch {
    return { code: 'E_NETWORK' }
  }
}

export async function checkCloudText(text: string) {
  return callCloud<{ code: string; message?: string }>('sync-data', { action: 'msg_check', text })
}
