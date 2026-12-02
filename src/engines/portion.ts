import type { LedgerStamp, Nutrients } from './types'

export class PortionError extends Error {
  readonly code = 'E_PORTION'
  constructor(message: string) {
    super(message)
    this.name = 'PortionError'
  }
}

export function round1(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 10) / 10
}

export function assertGrams(grams: number): void {
  if (typeof grams !== 'number' || !Number.isFinite(grams)) {
    throw new PortionError('份量需要是有限数字')
  }
  if (grams < 0) throw new PortionError('份量不能为负')
  if (grams > 5000) throw new PortionError('单次份量请不超过 5000 克')
}

export function emptyNutrients(): Nutrients {
  return { kcal: 0, p: 0, f: 0, c: 0, na: 0, fi: 0, k: 0, ca: 0, sat: 0, sug: 0, pur: 0 }
}

export function scalePer100(per: Nutrients, grams: number): Nutrients {
  assertGrams(grams)
  const ratio = grams / 100
  const n = (v: number) => round1(v * ratio)
  return {
    kcal: n(per.kcal),
    p: n(per.p),
    f: n(per.f),
    c: n(per.c),
    na: n(per.na),
    fi: n(per.fi),
    k: n(per.k),
    ca: n(per.ca),
    sat: n(per.sat),
    sug: n(per.sug),
    pur: per.pur == null ? null : n(per.pur),
  }
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  const total = emptyNutrients()
  let purKnown = false
  for (const item of list) {
    total.kcal = round1(total.kcal + item.kcal)
    total.p = round1(total.p + item.p)
    total.f = round1(total.f + item.f)
    total.c = round1(total.c + item.c)
    total.na = round1(total.na + item.na)
    total.fi = round1(total.fi + item.fi)
    total.k = round1(total.k + item.k)
    total.ca = round1(total.ca + item.ca)
    total.sat = round1(total.sat + item.sat)
    total.sug = round1(total.sug + item.sug)
    if (item.pur != null) {
      purKnown = true
      total.pur = round1((total.pur || 0) + item.pur)
    }
  }
  if (!purKnown) total.pur = null
  return total
}

export function atwaterGap(n: Nutrients): number {
  const expected = n.p * 4 + n.f * 9 + n.c * 4
  return round1(n.kcal - expected)
}

export interface MergeResult<T> {
  rows: T[]
  conflicts: number
}

/** Deterministic offline merge. Newer updatedAt wins; equal time breaks on deviceId. */
export function mergeLedgers<T extends LedgerStamp>(local: T[], remote: T[]): MergeResult<T> {
  const map = new Map<string, { row: T; from: 'local' | 'remote' }>()
  let conflicts = 0
  const put = (row: T, from: 'local' | 'remote') => {
    const prev = map.get(row.id)
    if (!prev) {
      map.set(row.id, { row, from })
      return
    }
    if (prev.from !== from) conflicts += 1
    const newer = compareStamp(row, prev.row) >= 0 ? row : prev.row
    map.set(row.id, { row: newer, from })
  }
  local.forEach((row) => put(row, 'local'))
  remote.forEach((row) => put(row, 'remote'))
  const rows = [...map.values()].map((x) => x.row).sort((a, b) => a.id.localeCompare(b.id))
  return { rows, conflicts }
}

export function compareStamp(a: LedgerStamp, b: LedgerStamp): number {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt - b.updatedAt
  if (a.deviceId !== b.deviceId) return a.deviceId < b.deviceId ? -1 : 1
  return (a.deleted ? 1 : 0) - (b.deleted ? 1 : 0)
}
