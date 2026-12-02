import { purineBand, type Band } from './purine'

export type UserGoal =
  | '低嘌呤饮食参考'
  | '低GI控糖搭配'
  | '低钠清爽饮食'
  | '少油清爽'
  | '高蛋白增肌'
  | '维持能量'

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active'
export type GoalMode = 'daily' | 'strict' | 'feast'

export interface FamilyProfile {
  id: string
  name: string
  gender: 'male' | 'female'
  age: number
  height: number
  weight: number
  activity: ActivityLevel
  goals: UserGoal[]
  avoids: string[]
  mode: GoalMode
}

export interface GoalFood {
  kcal: number
  p: number
  f: number
  c: number
  na: number
  sug: number
  pur: number | null
}

export interface DailyQuota {
  kcal: number
  p: number
  f: number
  c: number
  na: number
  fi: number
  pur: number
  sug: number
}

const ACTIVITY: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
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

export function getPriorityMetrics(goals: string[]): Array<keyof GoalFood> {
  const keys: Array<keyof GoalFood> = []
  for (const goal of goals) {
    for (const key of focusKeys(goal)) {
      if (!keys.includes(key)) keys.push(key)
    }
  }
  return keys.length ? keys : ['kcal', 'p']
}

/** Worst band across the active goals, so a low-purine food can still read high on sugar or sodium. */
export function evaluateFoodBand(nutrients: GoalFood, goals: string[]): Band {
  if (!goals.length) return goalBand('', nutrients)
  const bands = goals.map((goal) => goalBand(goal, nutrients))
  if (bands.includes('high')) return 'high'
  if (bands.includes('mid')) return 'mid'
  if (bands.includes('low')) return 'low'
  return 'unknown'
}

function hasGoal(goals: string[], token: string) {
  return goals.some((goal) => goal.includes(token))
}

/** Mifflin-St Jeor BMR, activity TDEE, then seven bookkeeping caps. Strict mode caps purine at 150 mg. */
export function calcDailyQuota(profile: FamilyProfile): DailyQuota {
  const sex = profile.gender === 'male' ? 5 : -161
  const weight = profile.weight > 0 ? profile.weight : 60
  const height = profile.height > 0 ? profile.height : 165
  const age = profile.age > 0 ? profile.age : 30
  const bmr = 10 * weight + 6.25 * height - 5 * age + sex
  const factor = ACTIVITY[profile.activity] ?? ACTIVITY.light
  let kcal = bmr * factor
  const goals = profile.goals || []
  if (hasGoal(goals, '增肌') || hasGoal(goals, '蛋白')) kcal *= 1.12
  if (hasGoal(goals, '少油') || hasGoal(goals, '减脂')) kcal *= 0.85
  if (profile.mode === 'feast') kcal *= 1.1
  if (profile.mode === 'strict') kcal *= 0.95
  const kcalTarget = Math.max(800, Math.round(kcal))
  const p = Math.round(weight * (hasGoal(goals, '蛋白') || hasGoal(goals, '增肌') ? 1.6 : 1.2) * 10) / 10
  const f = Math.round(weight * (hasGoal(goals, '少油') ? 0.6 : 0.9) * 10) / 10
  let c = Math.max(0, Math.round((kcalTarget - p * 4 - f * 9) / 4))
  if (hasGoal(goals, '糖') || hasGoal(goals, 'GI')) c = Math.round(c * 0.85)
  const na = hasGoal(goals, '钠') ? 1500 : 2000
  const fi = 25
  let pur = 400
  if (hasGoal(goals, '嘌呤')) pur = 300
  if (profile.mode === 'strict') pur = 150
  else if (profile.mode === 'feast') pur = 600
  const sug = hasGoal(goals, '糖') || hasGoal(goals, 'GI') ? 25 : 50
  return { kcal: kcalTarget, p, f, c, na, fi, pur, sug }
}
