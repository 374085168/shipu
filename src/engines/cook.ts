import type { Nutrients } from './types'
import { PortionError, round1 } from './portion'

export interface CookFactor {
  cat: string
  method: string
  yield: number
  p: number
  f: number
  c: number
  na: number
  k: number
  pur: number
  fi: number
  src?: string
}

export function findFactor(matrix: CookFactor[], cat: string, method: string): CookFactor | null {
  return matrix.find((row) => row.cat === cat && row.method === method) || null
}

/** Nutrients per 100 g of the cooked dish, given raw per-100 g values. */
export function applyCooking(rawPer100: Nutrients, factor: CookFactor): Nutrients {
  if (!Number.isFinite(factor.yield) || factor.yield <= 0) {
    throw new PortionError('烹饪得率需要大于 0')
  }
  const conv = (value: number, retention: number) => round1((value * retention) / factor.yield)
  return {
    kcal: conv(rawPer100.kcal, energyRetention(factor)),
    p: conv(rawPer100.p, factor.p),
    f: conv(rawPer100.f, factor.f),
    c: conv(rawPer100.c, factor.c),
    na: conv(rawPer100.na, factor.na),
    fi: conv(rawPer100.fi, factor.fi),
    k: conv(rawPer100.k, factor.k),
    ca: conv(rawPer100.ca, factor.p > 0 ? Math.min(factor.k, 1.05) : 1),
    sat: conv(rawPer100.sat, factor.f),
    sug: conv(rawPer100.sug, factor.c),
    pur: rawPer100.pur == null ? null : conv(rawPer100.pur, factor.pur),
  }
}

function energyRetention(factor: CookFactor): number {
  const parts = [factor.p, factor.f, factor.c].filter((n) => Number.isFinite(n))
  if (!parts.length) return 1
  return parts.reduce((s, n) => s + n, 0) / parts.length
}

export function cookedWeight(rawGrams: number, factor: CookFactor): number {
  if (!Number.isFinite(rawGrams) || rawGrams < 0) throw new PortionError('生重不合法')
  if (factor.yield <= 0) throw new PortionError('烹饪得率需要大于 0')
  return round1(rawGrams * factor.yield)
}
