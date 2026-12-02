import type { UserGoal } from './goalEngine'

export type GoalFlag = 'red' | 'yellow' | 'green'

export interface AdditiveEntry {
  id: string
  name: string
  ins: string
  func: string
  aliases: string[]
  goal_risk?: Partial<Record<UserGoal, GoalFlag>>
  goal_reason?: string
}

export interface AdditiveHit {
  id: string
  name: string
  ins: string
  func: string
  index: number
  token: string
  band?: GoalFlag
  reason?: string
}

interface Alias {
  token: string
  entry: AdditiveEntry
}

const GOAL_KEYS: UserGoal[] = ['低嘌呤饮食参考', '低GI控糖搭配', '低钠清爽饮食', '少油清爽', '高蛋白增肌', '维持能量']

export function goalRiskOf(entry: AdditiveEntry): Record<UserGoal, GoalFlag> {
  if (entry.goal_risk && Object.keys(entry.goal_risk).length) {
    return {
      低嘌呤饮食参考: entry.goal_risk['低嘌呤饮食参考'] || 'green',
      低GI控糖搭配: entry.goal_risk['低GI控糖搭配'] || 'green',
      低钠清爽饮食: entry.goal_risk['低钠清爽饮食'] || 'green',
      少油清爽: entry.goal_risk['少油清爽'] || 'green',
      高蛋白增肌: entry.goal_risk['高蛋白增肌'] || 'green',
      维持能量: entry.goal_risk['维持能量'] || 'green',
    }
  }
  const blob = `${entry.name}${entry.func}${(entry.aliases || []).join('')}`
  const sweet = /糖|糖浆|甜/.test(blob)
  const salty = /钠|盐/.test(blob)
  const sulfur = /硫/.test(blob)
  const risk = {} as Record<UserGoal, GoalFlag>
  for (const key of GOAL_KEYS) {
    if (sweet && key.includes('糖')) risk[key] = 'red'
    else if (salty && key.includes('钠')) risk[key] = 'red'
    else if (sulfur) risk[key] = 'yellow'
    else if (sweet || salty) risk[key] = 'yellow'
    else risk[key] = 'green'
  }
  return risk
}

function flagFor(entry: AdditiveEntry, goals: string[]): { band: GoalFlag; reason: string } {
  const table = goalRiskOf(entry)
  let band: GoalFlag = 'green'
  for (const goal of goals) {
    const direct = (table as Partial<Record<string, GoalFlag>>)[goal]
    const fuzzy = GOAL_KEYS.find((key) => goal.includes(key) || key.includes(goal))
    const flag = direct || (fuzzy ? table[fuzzy] : 'green')
    if (flag === 'red') return { band: 'red', reason: entry.goal_reason || '和当前目标更相关，已放到前面。' }
    if (flag === 'yellow') band = 'yellow'
  }
  return { band, reason: band === 'yellow' ? (entry.goal_reason || '可以留意，但不是这一餐的重点。') : (entry.goal_reason || '') }
}

export function parseAdditives(text: string, dict: AdditiveEntry[], userGoals: string[] = []): AdditiveHit[] {
  if (!text || !text.trim() || !dict.length) return []
  const aliases: Alias[] = []
  const seen = new Set<string>()
  for (const entry of dict) {
    const tokens = [entry.name, entry.ins, ...(entry.aliases || [])]
    for (const token of tokens) {
      const clean = (token || '').trim()
      if (clean.length < 2) continue
      const key = clean.toLowerCase()
      if (seen.has(entry.id + '|' + key)) continue
      seen.add(entry.id + '|' + key)
      aliases.push({ token: clean, entry })
    }
  }
  aliases.sort((a, b) => b.token.length - a.token.length)
  const source = text
  const lower = text.toLowerCase()
  const taken: Array<[number, number]> = []
  const hits: AdditiveHit[] = []
  const overlaps = (start: number, end: number) => taken.some(([s, e]) => start < e && end > s)
  for (const alias of aliases) {
    const needle = alias.token.toLowerCase()
    let from = 0
    while (from < lower.length) {
      const index = lower.indexOf(needle, from)
      if (index < 0) break
      const end = index + needle.length
      if (!overlaps(index, end)) {
        taken.push([index, end])
        hits.push({
          id: alias.entry.id,
          name: alias.entry.name,
          ins: alias.entry.ins,
          func: alias.entry.func,
          index,
          token: source.slice(index, end),
        })
      }
      from = index + needle.length
    }
  }
  hits.sort((a, b) => a.index - b.index || b.token.length - a.token.length)
  const unique: AdditiveHit[] = []
  const placed: Array<[number, number]> = []
  for (const hit of hits) {
    const end = hit.index + hit.token.length
    if (placed.some(([s, e]) => hit.index < e && end > s)) continue
    placed.push([hit.index, end])
    unique.push(hit)
  }
  if (!userGoals.length) return unique
  const ranked = unique.map((hit) => {
    const entry = dict.find((row) => row.id === hit.id) || { id: hit.id, name: hit.name, ins: hit.ins, func: hit.func, aliases: [] }
    const risk = flagFor(entry, userGoals)
    return { ...hit, band: risk.band, reason: risk.reason }
  })
  const order: Record<GoalFlag, number> = { red: 0, yellow: 1, green: 2 }
  ranked.sort((a, b) => order[a.band || 'green'] - order[b.band || 'green'] || a.index - b.index)
  return ranked
}
