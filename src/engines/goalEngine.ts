import { purineBand, type Band } from './purine'

export interface GoalFood {
  kcal: number
  p: number
  f: number
  c: number
  na: number
  sug: number
  pur: number | null
}

export function focusKeys(goal = ''): Array<keyof GoalFood> {
  if (goal.includes('嘌呤')) return ['pur', 'sug']
  if (goal.includes('糖') || goal.includes('GI')) return ['sug', 'c']
  if (goal.includes('钠')) return ['na', 'kcal']
  if (goal.includes('油')) return ['f', 'kcal']
  if (goal.includes('蛋白')) return ['p', 'kcal']
  return ['kcal', 'p']
}

export function focusLabel(key: keyof GoalFood, food: GoalFood): string {
  if (key === 'pur') return `嘌呤 ${food.pur ?? '—'}`
  if (key === 'sug') return `糖 ${food.sug}`
  if (key === 'c') return `碳水 ${food.c}`
  if (key === 'na') return `钠 ${Math.round(food.na)}`
  if (key === 'f') return `脂肪 ${food.f}`
  if (key === 'p') return `蛋白 ${food.p}`
  return `热量 ${Math.round(food.kcal)}`
}

export function goalBand(goal: string, food: GoalFood): Band {
  const key = focusKeys(goal)[0]
  if (key === 'pur') return purineBand(food.pur)
  const value = Number(food[key] ?? 0)
  if (key === 'kcal') return value < 80 ? 'low' : value <= 180 ? 'mid' : 'high'
  if (key === 'sug') return value < 5 ? 'low' : value <= 12 ? 'mid' : 'high'
  if (key === 'na') return value < 120 ? 'low' : value <= 400 ? 'mid' : 'high'
  if (key === 'f') return value < 5 ? 'low' : value <= 15 ? 'mid' : 'high'
  if (key === 'p') return value >= 15 ? 'low' : value >= 8 ? 'mid' : 'high'
  return 'unknown'
}
