import type { Nutrients } from '@/engines/types'

export interface FoodRow {
  id: string
  name: string
  en: string
  cat: string
  kcal: number
  p: number
  f: number
  c: number
  na: number
  fi: number
  k: number
  ca: number
  sat: number
  sug: number
  pur: number | null
  ps: 'published' | 'ratio'
  src: string
  group?: string
  ings?: Array<{ name: string; en: string; g: number }>
  brand?: string
  brandId?: string
  serving?: string
  unit?: string
  short?: string
  sourceLine?: string
}

export function asNutrients(food: FoodRow): Nutrients {
  return {
    kcal: food.kcal,
    p: food.p,
    f: food.f,
    c: food.c,
    na: food.na,
    fi: food.fi,
    k: food.k,
    ca: food.ca,
    sat: food.sat,
    sug: food.sug,
    pur: food.pur,
  }
}

export function sourceLabel(_src: string, ps?: string) {
  const base = '参考国家标准食物成分表与品牌公开营养标示整理'
  if (ps === 'ratio') return `${base}，嘌呤为类别系数估算`
  if (ps === 'published') return `${base}，嘌呤为公开测定对照值`
  return base
}

export function todayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
  return parts
}

export function shiftDay(day: string, delta: number) {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, d || 1)
  date.setDate(date.getDate() + delta)
  return todayKey(date)
}
