export interface SearchHit {
  id: string
  name: string
  py: string
  kcal: number
  pur: number
}

const PAIRS: Array<[string, string]> = [
  ['番茄', '西红柿'],
  ['土豆', '马铃薯'],
  ['土豆', '洋芋'],
  ['花椰菜', '花菜'],
  ['花椰菜', '菜花'],
  ['全麦吐司', '全麦土司'],
  ['西兰花', '青花菜'],
  ['青菜', '小白菜'],
  ['肯德基', 'kfc'],
  ['麦当劳', 'm记'],
  ['可乐', '肥宅水'],
  ['经期', '大姨妈'],
]

export function expandToken(token: string): string[] {
  const clean = token.trim().toLowerCase()
  if (!clean) return []
  const extra = new Set<string>([clean])
  for (const [a, b] of PAIRS) {
    if (clean.includes(a) || a.includes(clean)) extra.add(b)
    if (clean.includes(b) || b.includes(clean)) extra.add(a)
  }
  return [...extra]
}

export function searchFoods(rows: SearchHit[], query: string, limit = 40): SearchHit[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean).map(expandToken)
  if (!tokens.length || limit <= 0) return []
  const out: SearchHit[] = []
  for (const row of rows) {
    const name = row.name.toLowerCase()
    const py = (row.py || '').toLowerCase()
    const ok = tokens.every((group) => group.some((token) => name.includes(token) || (py && (py.includes(token) || token.includes(py) && py.length >= 2))))
    if (!ok) continue
    out.push(row)
    if (out.length >= limit) break
  }
  return out
}

export function nearMisses(rows: SearchHit[], query: string): SearchHit[] {
  const token = query.trim().toLowerCase().slice(0, 1)
  if (!token) return []
  return rows.filter((row) => row.name.toLowerCase().includes(token) || row.py.toLowerCase().startsWith(token)).slice(0, 3)
}
