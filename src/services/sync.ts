import { mergeLedgers } from '@/engines/portion'
import { MOCK_MODE } from '@/config/runtime'
import { useLedger, type LedgerItem } from '@/stores/ledger'

export async function syncLedger() {
  const ledger = useLedger()
  if (MOCK_MODE) {
    const remote = (uni.getStorageSync('ledger-remote') || []) as LedgerItem[]
    const merged = mergeLedgers(ledger.items, remote)
    ledger.replaceAll(merged.rows)
    uni.setStorageSync('ledger-remote', merged.rows)
    return { code: 'OK', conflicts: merged.conflicts, message: '已在本机合并。' }
  }
  try {
    const res = await uniCloud.callFunction({
      name: 'sync-data',
      data: { rows: ledger.items },
    })
    const result = res.result as { code: string; rows: LedgerItem[]; conflicts: number; message: string }
    if (result.code === 'OK' && Array.isArray(result.rows)) ledger.replaceAll(result.rows)
    return result
  } catch {
    return { code: 'E_NETWORK', conflicts: 0, message: '网络不可用，账本仍留在本机。', rows: ledger.items }
  }
}
