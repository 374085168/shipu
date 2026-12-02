export interface MealPart {
  name: string
  role: 'main' | 'veg' | 'staple'
  kcal: number
  tags: string[]
  channel: 'out' | 'cook'
}

export interface MealSet {
  id: string
  title: string
  channel: 'out' | 'cook'
  parts: MealPart[]
  kcal: number
  tags: string[]
}

const OUT: MealPart[] = [
  { name: '香辣鸡腿堡', role: 'main', kcal: 274, tags: ['外食'], channel: 'out' },
  { name: '牛肉饭', role: 'main', kcal: 285, tags: ['外食'], channel: 'out' },
  { name: '黄焖鸡', role: 'main', kcal: 263, tags: ['外食'], channel: 'out' },
  { name: '肥牛卷', role: 'main', kcal: 100, tags: ['火锅'], channel: 'out' },
  { name: '生菜', role: 'veg', kcal: 119, tags: ['绿叶'], channel: 'out' },
  { name: '西兰花', role: 'veg', kcal: 233, tags: ['绿叶'], channel: 'out' },
  { name: '白米饭', role: 'staple', kcal: 365, tags: ['主食'], channel: 'out' },
  { name: '杂粮饭', role: 'staple', kcal: 248, tags: ['主食'], channel: 'out' },
]

const COOK: MealPart[] = [
  { name: '番茄炒蛋', role: 'main', kcal: 277, tags: ['家常'], channel: 'cook' },
  { name: '青椒肉丝', role: 'main', kcal: 314, tags: ['家常'], channel: 'cook' },
  { name: '清蒸鲈鱼', role: 'main', kcal: 247, tags: ['家常'], channel: 'cook' },
  { name: '蒜蓉西兰花', role: 'veg', kcal: 304, tags: ['绿叶'], channel: 'cook' },
  { name: '手撕包菜', role: 'veg', kcal: 283, tags: ['绿叶'], channel: 'cook' },
  { name: '白米饭', role: 'staple', kcal: 365, tags: ['主食'], channel: 'cook' },
  { name: '杂粮饭', role: 'staple', kcal: 248, tags: ['主食'], channel: 'cook' },
]

function pick(pool: MealPart[], role: MealPart['role'], offset: number, used: Set<string>) {
  const rows = pool.filter((row) => row.role === role && !used.has(row.name))
  if (!rows.length) return pool.find((row) => row.role === role) || pool[0]
  return rows[offset % rows.length]
}

export function recommendMeals(offset = 0, limit = 2): { out: MealSet[]; cook: MealSet[] } {
  const build = (pool: MealPart[], channel: 'out' | 'cook', index: number): MealSet => {
    const used = new Set<string>()
    const main = pick(pool, 'main', index, used)
    used.add(main.name)
    const veg = pick(pool, 'veg', index + 1, used)
    used.add(veg.name)
    const staple = pick(pool, 'staple', index, used)
    const parts = [main, veg, staple]
    const fried = parts.filter((part) => /炸|煎|油/.test(part.name)).length
    const dry = parts.filter((part) => /饭|面|堡/.test(part.name)).length
    if (fried > 1) parts[0] = pick(pool, 'main', index + 2, new Set([main.name]))
    if (dry > 2) parts[2] = pick(pool, 'staple', index + 1, new Set([staple.name]))
    return {
      id: `${channel}-${index}`,
      title: parts.map((part) => part.name).join(' + '),
      channel,
      parts,
      kcal: parts.reduce((sum, part) => sum + part.kcal, 0),
      tags: [channel === 'out' ? '外卖易点' : '15分钟自煮', fried > 1 ? '少油' : '家常'],
    }
  }
  return {
    out: Array.from({ length: limit }, (_, index) => build(OUT, 'out', offset + index)),
    cook: Array.from({ length: limit }, (_, index) => build(COOK, 'cook', offset + index)),
  }
}
