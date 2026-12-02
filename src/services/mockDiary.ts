import type { Nutrients } from '@/engines/types'
import type { MealId } from '@/config/product'
import { shiftDay, todayKey } from '@/services/food'

export interface MockRow {
  id: string
  day: string
  meal: MealId
  foodId: string
  name: string
  grams: number
  method: string
  nutrients: Nutrients
  note: string
  updatedAt: number
  deviceId: string
}

function nutrients(kcal: number, p: number, na = 180, pur = 40): Nutrients {
  return { kcal, p, f: 6, c: 18, na, fi: 2, k: 220, ca: 40, sat: 1.2, sug: 3, pur }
}

const DAYS: Array<Array<{ name: string; meal: MealId; kcal: number; p: number; pur?: number }>> = [
  [
    { name: '番茄炒蛋', meal: 'lunch', kcal: 186, p: 11, pur: 8 },
    { name: '白米饭', meal: 'lunch', kcal: 230, p: 4, pur: 12 },
    { name: '蒜蓉西兰花', meal: 'lunch', kcal: 70, p: 3, pur: 24 },
  ],
  [
    { name: '青椒土豆丝', meal: 'dinner', kcal: 160, p: 3, pur: 14 },
    { name: '黄瓜', meal: 'dinner', kcal: 24, p: 1, pur: 4 },
    { name: '苹果', meal: 'snack', kcal: 78, p: 0, pur: 4 },
  ],
  [
    { name: '宫保鸡丁', meal: 'lunch', kcal: 320, p: 28, pur: 140 },
    { name: '白米饭', meal: 'lunch', kcal: 230, p: 4, pur: 12 },
    { name: '生椰拿铁', meal: 'breakfast', kcal: 140, p: 6, pur: 2 },
  ],
  [
    { name: '清蒸鱼', meal: 'dinner', kcal: 190, p: 26, pur: 180 },
    { name: '蚝油生菜', meal: 'dinner', kcal: 64, p: 2, pur: 8 },
    { name: '香蕉', meal: 'snack', kcal: 90, p: 1, pur: 8 },
  ],
  [
    { name: '牛肉饭', meal: 'lunch', kcal: 540, p: 22, pur: 70 },
    { name: '美式咖啡', meal: 'breakfast', kcal: 8, p: 0, pur: 0 },
    { name: '酸奶', meal: 'snack', kcal: 110, p: 6, pur: 8 },
  ],
  [
    { name: '麻婆豆腐', meal: 'dinner', kcal: 240, p: 16, pur: 90 },
    { name: '白米饭', meal: 'dinner', kcal: 230, p: 4, pur: 12 },
    { name: '菠菜', meal: 'dinner', kcal: 36, p: 3, pur: 40 },
  ],
  [
    { name: '鸡蛋三明治', meal: 'breakfast', kcal: 280, p: 14, pur: 12 },
    { name: '番茄', meal: 'lunch', kcal: 28, p: 1, pur: 6 },
    { name: '鸡胸肉', meal: 'dinner', kcal: 180, p: 32, pur: 150 },
  ],
]

export function mockLedgerRows(deviceId: string): MockRow[] {
  const today = todayKey()
  const rows: MockRow[] = []
  DAYS.forEach((meals, index) => {
    const day = shiftDay(today, index - 6)
    meals.forEach((meal, mealIndex) => {
      rows.push({
        id: `seed-${index}-${mealIndex}`,
        day,
        meal: meal.meal,
        foodId: `seed:${meal.name}`,
        name: meal.name,
        grams: 150,
        method: '即食',
        nutrients: nutrients(meal.kcal, meal.p, 160, meal.pur ?? 20),
        note: '',
        updatedAt: Date.now() - (6 - index) * 86400000,
        deviceId,
      })
    })
  })
  return rows
}
