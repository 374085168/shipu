import type { Nutrients } from './types'
import { round1, sumNutrients } from './portion'

export interface GraphEdge {
  dish: string
  ing: string
  g: number
  name: string
  en?: string
}

export interface PlateItem {
  grams: number
  cat: string
  nutrients: Nutrients
}

export interface PlateScore {
  kcal: number
  proteinKcalShare: number
  fatKcalShare: number
  carbKcalShare: number
  pur: number | null
  vegetableGrams: number
  items: number
  note: string
}

export function ingredientsOf(edges: GraphEdge[], dishId: string): GraphEdge[] {
  return edges.filter((edge) => edge.dish === dishId && edge.g > 0)
}

export function dishesUsing(edges: GraphEdge[], token: string, limit: number): GraphEdge[] {
  const q = token.trim().toLowerCase()
  if (!q || limit <= 0) return []
  const hits = edges.filter((edge) => {
    return edge.ing.toLowerCase() === q || edge.name.toLowerCase().includes(q) || (edge.en || '').toLowerCase().includes(q)
  })
  const seen = new Set<string>()
  const out: GraphEdge[] = []
  for (const edge of hits) {
    if (seen.has(edge.dish)) continue
    seen.add(edge.dish)
    out.push(edge)
    if (out.length >= limit) break
  }
  return out
}

export function scorePlate(items: PlateItem[]): PlateScore {
  const active = items.filter((item) => item.grams > 0)
  const total = sumNutrients(active.map((item) => item.nutrients))
  const atwater = total.p * 4 + total.f * 9 + total.c * 4
  const share = (part: number) => (atwater <= 0 ? 0 : round1((part / atwater) * 100))
  const vegetableGrams = round1(
    active.filter((item) => item.cat === '蔬菜及制品').reduce((sum, item) => sum + item.grams, 0),
  )
  let note = '这一餐的结构已按可食重量加总。'
  if (!active.length) note = '还没有放进任何食物。'
  else if (share(total.f * 9) >= 45) note = '脂肪提供的能量占比偏高，可以看一看蔬菜和主食的克数。'
  else if (vegetableGrams >= 150) note = '蔬菜克数已经比较可见。'
  return {
    kcal: total.kcal,
    proteinKcalShare: share(total.p * 4),
    fatKcalShare: share(total.f * 9),
    carbKcalShare: share(total.c * 4),
    pur: total.pur,
    vegetableGrams,
    items: active.length,
    note,
  }
}
