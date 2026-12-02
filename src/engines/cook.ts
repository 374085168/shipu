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
  oil_add_g?: number
  na_add_mg?: number
  src?: string
}

export interface DrinkDelta {
  kcal: number
  sug: number
  f: number
  c: number
}

const SWEETENERS: Record<string, DrinkDelta> = {
  全糖: { sug: 38, c: 38, kcal: 152, f: 0 },
  七分: { sug: 26, c: 26, kcal: 104, f: 0 },
  五分: { sug: 18, c: 18, kcal: 72, f: 0 },
  三分: { sug: 10, c: 10, kcal: 40, f: 0 },
}

const TOPPINGS: Record<string, DrinkDelta> = {
  芝士奶盖: { f: 14, sug: 8, c: 9, kcal: 170 },
  珍珠: { c: 28, sug: 12, f: 0.5, kcal: 118 },
  燕麦奶: { c: 14, f: 3, sug: 5, kcal: 88 },
  厚椰乳: { f: 10, c: 8, sug: 6, kcal: 125 },
}

const ZERO_DELTA: DrinkDelta = { kcal: 0, sug: 0, f: 0, c: 0 }

/** Cooked grams from a raw weighed portion. Rice swells; meat shrinks. */
export function cookedFromRaw(cat: string, rawGrams: number): number {
  if (rawGrams < 0) throw new PortionError('生重不能为负')
  if (cat.includes('谷') || cat.includes('米') || cat.includes('面')) return round1(rawGrams * 2.3)
  if (cat.includes('肉') || cat.includes('鱼') || cat.includes('虾') || cat.includes('禽')) return round1(rawGrams * 0.75)
  return round1(rawGrams)
}

export function edibleFromGross(foodName: string, grossGrams: number): number {
  if (grossGrams < 0) throw new PortionError('毛重不能为负')
  const name = foodName || ''
  if (/虾|蟹|壳/.test(name)) return round1(grossGrams * 0.35)
  if (/排骨|骨/.test(name)) return round1(grossGrams * 0.6)
  if (/坚果|瓜子|花生/.test(name)) return round1(grossGrams * 0.55)
  return round1(grossGrams)
}

export function sweetenerDelta(level: string): DrinkDelta {
  return SWEETENERS[level] || ZERO_DELTA
}

export function toppingDelta(name: string): DrinkDelta {
  return TOPPINGS[name] || ZERO_DELTA
}

export function sweetenerKcal(level: string): number {
  return sweetenerDelta(level).kcal
}

export function toppingKcal(pearl: number, foam: number, oat: number, coconut: number): number {
  return pearl * toppingDelta('珍珠').kcal
    + foam * toppingDelta('芝士奶盖').kcal
    + oat * toppingDelta('燕麦奶').kcal
    + coconut * toppingDelta('厚椰乳').kcal
}

export function addDrinkDelta(base: DrinkDelta, extra: DrinkDelta): DrinkDelta {
  return {
    kcal: round1(base.kcal + extra.kcal),
    sug: round1(base.sug + extra.sug),
    f: round1(base.f + extra.f),
    c: round1(base.c + extra.c),
  }
}

export function findFactor(matrix: CookFactor[], cat: string, method: string): CookFactor | null {
  return matrix.find((row) => row.cat === cat && row.method === method) || null
}

/**
 * Total nutrients for a weighed portion.
 * Yield changes weight only. Raw basis never divides by yield.
 * Cooked basis restores raw grams first: G_raw = G_cooked / yield.
 * Energy is recomputed with Atwater: kcal = round1(p*4 + f*9 + c*4).
 */
export function cookPortion(
  rawPer100: Nutrients,
  factor: CookFactor,
  grams: number,
  basis: 'raw' | 'cooked' = 'raw',
): Nutrients {
  if (!Number.isFinite(factor.yield) || factor.yield <= 0) throw new PortionError('烹饪得率需要大于 0')
  if (!Number.isFinite(grams) || grams < 0) throw new PortionError('份量不能为负')
  const rawGrams = basis === 'cooked' ? grams / factor.yield : grams
  const scale = rawGrams / 100
  const oil = (factor.oil_add_g || 0) * scale
  const salt = (factor.na_add_mg || 0) * scale
  const p = rawPer100.p * factor.p * scale
  const f = rawPer100.f * factor.f * scale + oil
  const c = rawPer100.c * factor.c * scale
  const kcal = round1(p * 4 + f * 9 + c * 4)
  return {
    kcal,
    p: round1(p),
    f: round1(f),
    c: round1(c),
    na: round1(rawPer100.na * factor.na * scale + salt),
    fi: round1(rawPer100.fi * factor.fi * scale),
    k: round1(rawPer100.k * factor.k * scale),
    ca: round1(rawPer100.ca * (factor.p > 0 ? Math.min(factor.k, 1.05) : 1) * scale),
    sat: round1(rawPer100.sat * factor.f * scale),
    sug: round1(rawPer100.sug * factor.c * scale),
    pur: rawPer100.pur == null ? null : round1(rawPer100.pur * factor.pur * scale),
  }
}

/** Nutrients for 100 g raw after retention and seasoning. Yield is not a divisor. */
export function applyCooking(rawPer100: Nutrients, factor: CookFactor): Nutrients {
  return cookPortion(rawPer100, factor, 100, 'raw')
}

export function cookedWeight(rawGrams: number, factor: CookFactor): number {
  if (!Number.isFinite(rawGrams) || rawGrams < 0) throw new PortionError('生重不合法')
  if (factor.yield <= 0) throw new PortionError('烹饪得率需要大于 0')
  return round1(rawGrams * factor.yield)
}
