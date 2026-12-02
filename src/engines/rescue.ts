import type { Nutrients } from './types'
import { PortionError } from './portion'

export interface DayLog {
  items: number
  totals: Nutrients
  vegetableGrams: number
  drinkGrams: number
}

export interface ImbalanceHit {
  id: string
  title: string
}

export const REFERENCE = {
  kcalLow: 1600,
  kcalHigh: 2400,
  proteinLow: 50,
  proteinHigh: 120,
  fatHigh: 78,
  satHigh: 22,
  carbLow: 180,
  sugarHigh: 50,
  sodiumHigh: 2000,
  fiberLow: 25,
  purineHigh: 400,
  calciumLow: 600,
  potassiumLow: 2000,
  vegetableLow: 200,
  drinkLow: 400,
}

const TITLES: Record<string, string> = {
  energy_low: '能量记录偏低',
  energy_high: '能量记录偏高',
  protein_low: '蛋白质记录偏低',
  protein_high: '蛋白质记录偏高',
  fat_high: '脂肪记录偏高',
  sat_high: '饱和脂肪记录偏高',
  carb_low: '碳水化合物记录偏低',
  sugar_high: '糖记录偏高',
  sodium_high: '钠记录偏高',
  fiber_low: '膳食纤维记录偏低',
  purine_high: '嘌呤记录偏高',
  calcium_low: '钙记录偏低',
  potassium_low: '钾记录偏低',
  vegetable_low: '蔬菜份量偏少',
  fluid_low: '饮品记录偏少',
}

export function detectImbalances(day: DayLog): ImbalanceHit[] {
  if (!day || day.items <= 0) return []
  const t = day.totals
  const hits: string[] = []
  if (t.kcal < REFERENCE.kcalLow) hits.push('energy_low')
  if (t.kcal > REFERENCE.kcalHigh) hits.push('energy_high')
  if (t.p < REFERENCE.proteinLow) hits.push('protein_low')
  if (t.p > REFERENCE.proteinHigh) hits.push('protein_high')
  if (t.f > REFERENCE.fatHigh) hits.push('fat_high')
  if (t.sat > REFERENCE.satHigh) hits.push('sat_high')
  if (t.c < REFERENCE.carbLow) hits.push('carb_low')
  if (t.sug > REFERENCE.sugarHigh) hits.push('sugar_high')
  if (t.na > REFERENCE.sodiumHigh) hits.push('sodium_high')
  if (t.fi < REFERENCE.fiberLow) hits.push('fiber_low')
  if (t.pur != null && t.pur > REFERENCE.purineHigh) hits.push('purine_high')
  if (t.ca < REFERENCE.calciumLow) hits.push('calcium_low')
  if (t.k < REFERENCE.potassiumLow) hits.push('potassium_low')
  if (day.vegetableGrams < REFERENCE.vegetableLow) hits.push('vegetable_low')
  if (day.drinkGrams < REFERENCE.drinkLow) hits.push('fluid_low')
  return hits.map((id) => ({ id, title: TITLES[id] }))
}

export function offsetsFor<T extends { type: string }>(type: string, pool: T[]): T[] {
  if (!TITLES[type]) throw new PortionError('没有这种结构类型')
  return pool.filter((row) => row.type === type)
}

export function exercisesFor<T extends { type: string }>(type: string, pool: T[]): T[] {
  if (!TITLES[type]) throw new PortionError('没有这种结构类型')
  return pool.filter((row) => row.type === type)
}

export function imbalanceTitle(id: string): string {
  return TITLES[id] || '结构记录'
}

export function waterPlan(overPurineMg: number, overSodiumMg: number) {
  const cups = Math.ceil(Math.max(0, overPurineMg) / 50) + Math.ceil(Math.max(0, overSodiumMg) / 500)
  const ml = Math.min(1200, cups * 200)
  const now = new Date()
  const stamp = (hours: number) => {
    const next = new Date(now.getTime() + hours * 3600 * 1000)
    return `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`
  }
  const share = ml <= 0 ? [] : [Math.round(ml * 0.4), Math.round(ml * 0.4), ml - Math.round(ml * 0.4) * 2]
  return {
    ml,
    marks: share.filter((part) => part > 0).map((part, index) => ({
      ml: part,
      at: stamp(index === 0 ? 0 : index === 1 ? 2 : 4),
      label: index === 0 ? '现在' : index === 1 ? '两小时后' : '睡前',
    })),
  }
}

export function metMinutes(extraKcal: number, weightKg: number, met = 3.0) {
  const weight = weightKg > 0 ? weightKg : 60
  const perMinute = (met * 3.5 * weight) / 200
  if (perMinute <= 0) return 0
  return Math.max(1, Math.round(Math.max(0, extraKcal) / perMinute))
}
