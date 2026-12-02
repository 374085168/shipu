import type { DailyQuota, FamilyProfile } from './goalEngine'
import type { Nutrients } from './types'

export interface MealPart {
  id: string
  name: string
  role: 'main' | 'veg' | 'staple'
  kcal: number
  p: number
  f: number
  c: number
  na: number
  pur: number
  tags: string[]
  channel: 'out' | 'cook'
  texture: 'steam' | 'oil' | 'dry' | 'fresh'
}

export interface MealSet {
  id: string
  title: string
  channel: 'out' | 'cook'
  parts: MealPart[]
  kcal: number
  tags: string[]
}

export interface GraphDish {
  id: string
  name: string
  role: MealPart['role']
  kcal: number
  p?: number
  f?: number
  c?: number
  na?: number
  pur?: number
  tags?: string[]
  channel?: 'out' | 'cook'
  texture?: MealPart['texture']
}

export interface MealPlan {
  out: MealSet[]
  cook: MealSet[]
  sets: MealSet[]
}

const OUT: MealPart[] = [
  { id: 'out-chicken', name: '黄焖鸡', role: 'main', kcal: 263, p: 22, f: 12, c: 14, na: 480, pur: 120, tags: ['外食'], channel: 'out', texture: 'fresh' },
  { id: 'out-beef-rice', name: '牛肉饭', role: 'main', kcal: 285, p: 18, f: 10, c: 32, na: 520, pur: 110, tags: ['外食'], channel: 'out', texture: 'dry' },
  { id: 'out-burger', name: '香辣鸡腿堡', role: 'main', kcal: 274, p: 14, f: 12, c: 28, na: 640, pur: 90, tags: ['外食'], channel: 'out', texture: 'dry' },
  { id: 'out-roll', name: '肥牛卷', role: 'main', kcal: 180, p: 16, f: 12, c: 2, na: 420, pur: 220, tags: ['火锅'], channel: 'out', texture: 'fresh' },
  { id: 'out-lettuce', name: '蒜蓉生菜', role: 'veg', kcal: 86, p: 2, f: 4, c: 8, na: 180, pur: 20, tags: ['绿叶'], channel: 'out', texture: 'fresh' },
  { id: 'out-broccoli', name: '白灼西兰花', role: 'veg', kcal: 92, p: 4, f: 3, c: 8, na: 160, pur: 40, tags: ['绿叶'], channel: 'out', texture: 'steam' },
  { id: 'out-rice', name: '白米饭', role: 'staple', kcal: 174, p: 4, f: 0.4, c: 38, na: 2, pur: 18, tags: ['主食'], channel: 'out', texture: 'dry' },
  { id: 'out-mix', name: '杂粮饭', role: 'staple', kcal: 168, p: 5, f: 1.2, c: 34, na: 6, pur: 22, tags: ['主食'], channel: 'out', texture: 'dry' },
]

const COOK: MealPart[] = [
  { id: 'cook-egg', name: '番茄炒蛋', role: 'main', kcal: 196, p: 12, f: 12, c: 8, na: 320, pur: 30, tags: ['家常'], channel: 'cook', texture: 'fresh' },
  { id: 'cook-pork', name: '青椒肉丝', role: 'main', kcal: 214, p: 16, f: 12, c: 8, na: 380, pur: 90, tags: ['家常'], channel: 'cook', texture: 'fresh' },
  { id: 'cook-fish', name: '清蒸鲈鱼', role: 'main', kcal: 142, p: 22, f: 4, c: 1, na: 220, pur: 140, tags: ['家常'], channel: 'cook', texture: 'steam' },
  { id: 'cook-broc', name: '蒜蓉西兰花', role: 'veg', kcal: 96, p: 4, f: 4, c: 8, na: 210, pur: 36, tags: ['绿叶'], channel: 'cook', texture: 'fresh' },
  { id: 'cook-cabbage', name: '手撕包菜', role: 'veg', kcal: 88, p: 2, f: 4, c: 10, na: 240, pur: 18, tags: ['绿叶'], channel: 'cook', texture: 'fresh' },
  { id: 'cook-rice', name: '白米饭', role: 'staple', kcal: 174, p: 4, f: 0.4, c: 38, na: 2, pur: 18, tags: ['主食'], channel: 'cook', texture: 'dry' },
  { id: 'cook-mix', name: '杂粮饭', role: 'staple', kcal: 168, p: 5, f: 1.2, c: 34, na: 6, pur: 22, tags: ['主食'], channel: 'cook', texture: 'dry' },
]

function legacyPick(pool: MealPart[], role: MealPart['role'], offset: number, used: Set<string>) {
  const rows = pool.filter((row) => row.role === role && !used.has(row.name))
  if (!rows.length) return pool.find((row) => row.role === role) || pool[0]
  return rows[offset % rows.length]
}

function legacyBuild(pool: MealPart[], channel: 'out' | 'cook', index: number): MealSet {
  const used = new Set<string>()
  const main = legacyPick(pool, 'main', index, used)
  used.add(main.name)
  const veg = legacyPick(pool, 'veg', index + 1, used)
  used.add(veg.name)
  const staple = legacyPick(pool, 'staple', index, used)
  const parts = [main, veg, staple]
  const fried = parts.filter((part) => /炸|煎|油/.test(part.name)).length
  const dry = parts.filter((part) => /饭|面|堡/.test(part.name)).length
  if (fried > 1) parts[0] = legacyPick(pool, 'main', index + 2, new Set([main.name]))
  if (dry > 2) parts[2] = legacyPick(pool, 'staple', index + 1, new Set([staple.name]))
  return {
    id: `${channel}-${index}`,
    title: parts.map((part) => part.name).join(' + '),
    channel,
    parts,
    kcal: parts.reduce((sum, part) => sum + part.kcal, 0),
    tags: [channel === 'out' ? '外卖易点' : '15分钟自煮', fried > 1 ? '少油' : '家常'],
  }
}

function legacyMeals(offset: number, limit: number): { out: MealSet[]; cook: MealSet[] } {
  return {
    out: Array.from({ length: limit }, (_, index) => legacyBuild(OUT, 'out', offset + index)),
    cook: Array.from({ length: limit }, (_, index) => legacyBuild(COOK, 'cook', offset + index)),
  }
}

function isRawName(name: string) {
  return /^(生)?(番茄|鸡蛋|牛肉|猪肉|米饭|西兰花|生菜)$/.test(name) || name.startsWith('生')
}

function asPart(dish: GraphDish, scene: 'takeout' | 'home_cook'): MealPart | null {
  if (!dish.name || isRawName(dish.name)) return null
  const channel = dish.channel || (scene === 'takeout' ? 'out' : 'cook')
  return {
    id: dish.id || dish.name,
    name: dish.name,
    role: dish.role,
    kcal: dish.kcal || 0,
    p: dish.p || 0,
    f: dish.f || 0,
    c: dish.c || 0,
    na: dish.na || 0,
    pur: dish.pur || 0,
    tags: dish.tags || [],
    channel,
    texture: dish.texture || 'fresh',
  }
}

function blocked(parts: MealPart[]) {
  const steam = parts.filter((part) => part.texture === 'steam').length
  const oil = parts.filter((part) => part.texture === 'oil').length
  const dry = parts.filter((part) => part.texture === 'dry').length
  return steam >= 2 || oil >= 2 || dry >= 2
}

function mealScore(parts: MealPart[], consumed: Nutrients, quota: DailyQuota) {
  const kcal = parts.reduce((sum, part) => sum + part.kcal, 0)
  const gap = Math.max(250, (quota.kcal || 0) - (consumed.kcal || 0))
  const fill = 1 - Math.min(1, Math.abs(kcal - gap) / gap)
  const pur = parts.reduce((sum, part) => sum + part.pur, 0)
  const safety = pur > (quota.pur || 400) * 0.45 ? 0.25 : 1
  const flavor = new Set(parts.map((part) => part.tags[0] || part.role)).size / 3
  return 0.45 * fill + 0.3 * safety + 0.25 * flavor
}

function rankMeals(
  consumed: Nutrients,
  quota: DailyQuota,
  profile: Pick<FamilyProfile, 'avoids' | 'goals' | 'mode'> | undefined,
  recentDishIds: string[],
  graphPool: GraphDish[],
  scene: 'takeout' | 'home_cook',
): MealSet[] {
  const channel = scene === 'takeout' ? 'out' : 'cook'
  const base = channel === 'out' ? OUT : COOK
  const extra = graphPool.map((dish) => asPart(dish, scene)).filter((row): row is MealPart => !!row && row.channel === channel)
  const pool = [...base, ...extra].filter((row) => !isRawName(row.name))
  const avoids = (profile && profile.avoids) || []
  const recent = new Set(recentDishIds || [])
  const ok = (row: MealPart) => !avoids.some((tag) => tag && row.name.includes(tag)) && !recent.has(row.id)
  const mains = pool.filter((row) => row.role === 'main' && ok(row))
  const vegs = pool.filter((row) => row.role === 'veg' && ok(row))
  const staples = pool.filter((row) => row.role === 'staple' && ok(row))
  const found: MealSet[] = []
  for (const main of mains) {
    for (const veg of vegs) {
      for (const staple of staples) {
        const parts = [main, veg, staple]
        if (blocked(parts)) continue
        const kcal = parts.reduce((sum, part) => sum + part.kcal, 0)
        found.push({
          id: parts.map((part) => part.id).join('+'),
          title: parts.map((part) => part.name).join(' + '),
          channel,
          parts,
          kcal,
          tags: [scene === 'takeout' ? '外卖易点' : '15分钟自煮', '一套'],
        })
      }
    }
  }
  found.sort((a, b) => mealScore(b.parts, consumed, quota) - mealScore(a.parts, consumed, quota))
  const unique: MealSet[] = []
  const seen = new Set<string>()
  for (const meal of found) {
    if (seen.has(meal.id)) continue
    seen.add(meal.id)
    unique.push(meal)
    if (unique.length === 3) break
  }
  return unique
}

const EMPTY: Nutrients = { kcal: 0, p: 0, f: 0, c: 0, na: 0, fi: 0, k: 0, ca: 0, sat: 0, sug: 0, pur: 0 }
const OPEN_QUOTA: DailyQuota = { kcal: 1800, p: 90, f: 60, c: 220, na: 2000, fi: 25, pur: 400, sug: 50 }

export function recommendMeals(
  consumed: Nutrients | number = 0,
  quota: DailyQuota | number = 2,
  profile?: Pick<FamilyProfile, 'avoids' | 'goals' | 'mode'>,
  recentDishIds: string[] = [],
  graphPool: GraphDish[] = [],
  scene: 'takeout' | 'home_cook' = 'home_cook',
): MealPlan {
  if (typeof consumed === 'number') {
    const limit = typeof quota === 'number' ? quota : 2
    const legacy = legacyMeals(consumed, limit)
    return { ...legacy, sets: legacy.cook }
  }
  const cap = typeof quota === 'number' ? OPEN_QUOTA : quota
  const sets = rankMeals(consumed || EMPTY, cap, profile, recentDishIds, graphPool, scene)
  return {
    out: scene === 'takeout' ? sets : rankMeals(consumed || EMPTY, cap, profile, recentDishIds, graphPool, 'takeout'),
    cook: scene === 'home_cook' ? sets : rankMeals(consumed || EMPTY, cap, profile, recentDishIds, graphPool, 'home_cook'),
    sets,
  }
}
