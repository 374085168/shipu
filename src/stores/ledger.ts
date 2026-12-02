import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { MealId } from '@/config/product'
import type { Nutrients } from '@/engines/types'
import { MOCK_MODE } from '@/config/runtime'
import { mockLedgerRows } from '@/services/mockDiary'
import { usePrefs } from './prefs'

const KEY = 'ledger-v1'

export interface LedgerItem {
  id: string
  day: string
  meal: MealId
  foodId: string
  name: string
  grams: number
  method: string
  nutrients: Nutrients
  note: string
  updatedAt: number
  deviceId: string
  deleted?: boolean
}

export const useLedger = defineStore('ledger', () => {
  const items = ref<LedgerItem[]>([])

  function hydrate() {
    const saved = uni.getStorageSync(KEY)
    const cleared = uni.getStorageSync('ledger-cleared')
    if (Array.isArray(saved) && saved.length) {
      items.value = saved
      return
    }
    if (cleared) {
      items.value = []
      return
    }
    if (MOCK_MODE) {
      const prefs = usePrefs()
      items.value = mockLedgerRows(prefs.deviceId || 'local')
      persist()
      return
    }
    items.value = []
  }

  function persist() {
    uni.setStorageSync(KEY, items.value)
  }

  const active = computed(() => items.value.filter((item) => !item.deleted))

  function forDay(day: string) {
    return active.value.filter((item) => item.day === day)
  }

  function add(input: Omit<LedgerItem, 'id' | 'updatedAt' | 'deviceId' | 'deleted'>) {
    const prefs = usePrefs()
    const row: LedgerItem = {
      ...input,
      id: `lg-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      updatedAt: Date.now(),
      deviceId: prefs.deviceId,
    }
    items.value.unshift(row)
    persist()
    return row
  }

  function remove(id: string) {
    const row = items.value.find((item) => item.id === id)
    if (!row) return
    row.deleted = true
    row.updatedAt = Date.now()
    persist()
  }

  function replaceAll(next: LedgerItem[]) {
    items.value = next
    persist()
  }

  return { items, active, hydrate, forDay, add, remove, replaceAll, persist }
})
