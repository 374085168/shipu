import { describe, expect, it } from 'vitest'
import { parseAdditives } from './additive'
import { expandToken, nearMisses, searchFoods } from './search'
import { applyCooking, cookedFromRaw, cookedWeight, edibleFromGross, findFactor, sweetenerKcal, toppingKcal, type CookFactor } from './cook'
import { focusKeys, focusLabel, goalBand } from './goalEngine'
import { recommendMeals } from './mealRecommender'
import { dishesUsing, ingredientsOf, scorePlate } from './mealGraph'
import { atwaterGap, mergeLedgers, scalePer100, sumNutrients } from './portion'
import { PortionError } from './portion'
import { bandLabel, bandNote, dailyPurine, purineBand, purineShare } from './purine'
import { detectImbalances, exercisesFor, imbalanceTitle, metMinutes, offsetsFor, REFERENCE, waterPlan } from './rescue'
import type { Nutrients } from './types'

const base: Nutrients = {
  kcal: 200, p: 20, f: 10, c: 5, na: 40, fi: 2, k: 300, ca: 20, sat: 3, sug: 1, pur: 100,
}

const factor: CookFactor = {
  cat: '牛肉及制品', method: '煮', yield: 0.8, p: 0.9, f: 1.2, c: 1, na: 0.7, k: 0.6, pur: 0.5, fi: 1,
}

describe('portion', () => {
  it('scales zero grams to zeros and keeps purine null', () => {
    const scaled = scalePer100({ ...base, pur: null }, 0)
    expect(scaled.kcal).toBe(0)
    expect(scaled.pur).toBeNull()
  })
  it('scales a half portion', () => {
    expect(scalePer100(base, 50).kcal).toBe(100)
    expect(scalePer100(base, 50).pur).toBe(50)
  })
  it('rejects negative grams', () => {
    expect(() => scalePer100(base, -1)).toThrow(PortionError)
  })
  it('rejects NaN and infinity', () => {
    expect(() => scalePer100(base, Number.NaN)).toThrow(PortionError)
    expect(() => scalePer100(base, Number.POSITIVE_INFINITY)).toThrow(PortionError)
  })
  it('accepts the 5000 gram boundary and rejects just over', () => {
    expect(scalePer100(base, 5000).p).toBe(1000)
    expect(() => scalePer100(base, 5000.1)).toThrow(/5000/)
  })
  it('sums known purine and leaves unknown when every item lacks it', () => {
    const mixed = sumNutrients([base, { ...base, pur: null, kcal: 10 }])
    expect(mixed.pur).toBe(100)
    expect(mixed.kcal).toBe(210)
    expect(sumNutrients([{ ...base, pur: null }]).pur).toBeNull()
    expect(sumNutrients([]).kcal).toBe(0)
  })
  it('reports the Atwater gap', () => {
    expect(atwaterGap(base)).toBe(200 - (20 * 4 + 10 * 9 + 5 * 4))
  })
  it('merges by newer stamp and counts cross-device conflicts', () => {
    const older = { id: 'a', updatedAt: 1, deviceId: 'phone' }
    const newer = { id: 'a', updatedAt: 2, deviceId: 'pad', deleted: true }
    const merged = mergeLedgers([older], [newer])
    expect(merged.conflicts).toBe(1)
    expect(merged.rows[0].deleted).toBe(true)
  })
  it('breaks timestamp ties with device id', () => {
    const left = { id: 'b', updatedAt: 5, deviceId: 'aaa' }
    const right = { id: 'b', updatedAt: 5, deviceId: 'zzz' }
    expect(mergeLedgers([left], [right]).rows[0].deviceId).toBe('zzz')
  })
  it('keeps an older tombstone from being revived by a stale copy', () => {
    const tomb = { id: 'c', updatedAt: 9, deviceId: 'a', deleted: true }
    const stale = { id: 'c', updatedAt: 3, deviceId: 'b' }
    expect(mergeLedgers([tomb], [stale]).rows[0].deleted).toBe(true)
  })
})

describe('cook', () => {
  const matrix = [factor, { ...factor, method: '蒸', yield: 0.9 }]
  it('finds a factor and returns null when missing', () => {
    expect(findFactor(matrix, '牛肉及制品', '蒸')?.yield).toBe(0.9)
    expect(findFactor(matrix, '饮料', '炸')).toBeNull()
  })
  it('rejects a zero yield', () => {
    expect(() => applyCooking(base, { ...factor, yield: 0 })).toThrow(PortionError)
  })
  it('lets fat retention above 1 raise fat per cooked 100 g', () => {
    const cooked = applyCooking(base, factor)
    expect(cooked.f).toBeGreaterThan(base.f)
    expect(cooked.pur).toBeLessThan(base.pur || 0)
  })
  it('computes cooked weight and rejects bad raw weight', () => {
    expect(cookedWeight(100, factor)).toBe(80)
    expect(() => cookedWeight(-2, factor)).toThrow(PortionError)
  })
})

describe('purine bands', () => {
  it('classifies boundaries', () => {
    expect(purineBand(null)).toBe('unknown')
    expect(purineBand(Number.NaN)).toBe('unknown')
    expect(purineBand(0)).toBe('low')
    expect(purineBand(49.9)).toBe('low')
    expect(purineBand(50)).toBe('mid')
    expect(purineBand(150)).toBe('mid')
    expect(purineBand(150.1)).toBe('high')
  })
  it('rejects a negative purine figure', () => {
    expect(() => purineBand(-0.1)).toThrow(PortionError)
  })
  it('labels every band', () => {
    expect(bandLabel('low')).toBe('较低')
    expect(bandLabel('mid')).toBe('适中')
    expect(bandLabel('high')).toBe('偏高')
    expect(bandLabel('unknown')).toBe('未收录')
    expect(bandNote('low')).toMatch(/50/)
    expect(bandNote('mid')).toMatch(/150/)
    expect(bandNote('high')).toMatch(/150/)
    expect(bandNote('unknown')).toMatch(/没有/)
  })
  it('sums the day and ignores unknown rows', () => {
    const day = dailyPurine([base, { ...base, pur: null }])
    expect(day.mg).toBe(100)
    expect(day.unknown).toBe(1)
  })
  it('compares against the bookkeeping ceiling', () => {
    expect(purineShare(200)).toBe(0.5)
    expect(() => purineShare(1, 0)).toThrow(PortionError)
    expect(() => purineShare(-1)).toThrow(PortionError)
  })
})

describe('meal graph', () => {
  const edges = [
    { dish: 'd1', ing: 'i1', g: 40, name: '番茄', en: 'Tomato' },
    { dish: 'd1', ing: 'i2', g: 0, name: '忽略', en: 'Skip' },
    { dish: 'd2', ing: 'i1', g: 10, name: '番茄', en: 'Tomato' },
    { dish: 'd3', ing: 'i9', g: 5, name: '米饭', en: 'Rice' },
  ]
  it('lists positive-weight ingredients', () => {
    expect(ingredientsOf(edges, 'd1')).toHaveLength(1)
  })
  it('returns no dishes for a blank query or zero limit', () => {
    expect(dishesUsing(edges, '  ', 5)).toEqual([])
    expect(dishesUsing(edges, '番茄', 0)).toEqual([])
  })
  it('dedupes dishes and respects the limit', () => {
    expect(dishesUsing(edges, 'tomato', 1)).toHaveLength(1)
    expect(dishesUsing(edges, 'i1', 5).map((e) => e.dish)).toEqual(['d1', 'd2'])
  })
  it('scores an empty plate and a fatty plate', () => {
    expect(scorePlate([]).note).toMatch(/没有/)
    const fatty = scorePlate([{
      grams: 100,
      cat: '油脂类',
      nutrients: { ...base, f: 40, p: 1, c: 1, kcal: 370, pur: 2 },
    }])
    expect(fatty.fatKcalShare).toBeGreaterThan(45)
    const veg = scorePlate([{
      grams: 200,
      cat: '蔬菜及制品',
      nutrients: { ...base, f: 0.2, p: 2, c: 6, kcal: 30, pur: 10 },
    }])
    expect(veg.vegetableGrams).toBe(200)
  })
})

describe('rescue', () => {
  const zero: Nutrients = { kcal: 0, p: 0, f: 0, c: 0, na: 0, fi: 0, k: 0, ca: 0, sat: 0, sug: 0, pur: 0 }
  it('stays quiet when nothing was logged', () => {
    expect(detectImbalances({ items: 0, totals: zero, vegetableGrams: 0, drinkGrams: 0 })).toEqual([])
  })
  it.each([
    ['energy_low', { kcal: 1000 }],
    ['energy_high', { kcal: 3000 }],
    ['protein_low', { p: 10, kcal: 2000 }],
    ['protein_high', { p: 180, kcal: 2000 }],
    ['fat_high', { f: 100, kcal: 2000 }],
    ['sat_high', { sat: 40, kcal: 2000 }],
    ['carb_low', { c: 40, kcal: 2000 }],
    ['sugar_high', { sug: 80, kcal: 2000 }],
    ['sodium_high', { na: 3200, kcal: 2000 }],
    ['fiber_low', { fi: 5, kcal: 2000 }],
    ['purine_high', { pur: 800, kcal: 2000 }],
    ['calcium_low', { ca: 100, kcal: 2000 }],
    ['potassium_low', { k: 400, kcal: 2000 }],
  ] as const)('flags %s', (id, patch) => {
    const totals = { ...zero, kcal: 2000, p: 70, f: 60, c: 250, na: 1500, fi: 30, k: 3000, ca: 800, sat: 10, sug: 20, pur: 200, ...patch }
    const hits = detectImbalances({
      items: 2,
      totals,
      vegetableGrams: id === 'vegetable_low' ? 10 : 300,
      drinkGrams: id === 'fluid_low' ? 0 : 800,
    })
    expect(hits.map((h) => h.id)).toContain(id)
  })
  it('flags vegetables and drinks separately', () => {
    const totals = { ...zero, kcal: 2000, p: 70, f: 60, c: 250, na: 1500, fi: 30, k: 3000, ca: 800, sat: 10, sug: 20, pur: 200 }
    const hits = detectImbalances({ items: 1, totals, vegetableGrams: 10, drinkGrams: 0 })
    expect(hits.map((h) => h.id)).toEqual(expect.arrayContaining(['vegetable_low', 'fluid_low']))
  })
  it('filters offsets and rejects an unknown type', () => {
    const pool = [{ type: 'fiber_low', id: 'a' }, { type: 'sodium_high', id: 'b' }]
    expect(offsetsFor('fiber_low', pool)).toHaveLength(1)
    expect(exercisesFor('sodium_high', pool)).toHaveLength(1)
    expect(() => offsetsFor('nope', pool)).toThrow(PortionError)
    expect(REFERENCE.purineHigh).toBe(400)
    expect(imbalanceTitle('fiber_low')).toMatch(/纤维/)
    expect(imbalanceTitle('missing')).toBe('结构记录')
  })
})

describe('search', () => {
  const rows = [
    { id: '1', name: '番茄', py: 'fq', kcal: 19, pur: 8 },
    { id: '2', name: '土豆', py: 'td', kcal: 77, pur: 15 },
    { id: '3', name: '米饭', py: 'mf', kcal: 116, pur: 18 },
  ]
  it('expands synonyms and matches pinyin initials', () => {
    expect(expandToken('西红柿')).toContain('番茄')
    expect(searchFoods(rows, 'fq').map((r) => r.id)).toEqual(['1'])
    expect(searchFoods(rows, '番茄 米饭')).toEqual([])
    expect(searchFoods(rows, '  ', 5)).toEqual([])
    expect(nearMisses(rows, '米')).toHaveLength(1)
    expect(nearMisses(rows, '')).toEqual([])
  })
})

describe('additives', () => {
  const dict = [
    { id: 'a', name: '柠檬酸', ins: '330', func: '酸度调节', aliases: ['citric acid'] },
    { id: 'b', name: '柠檬酸钠', ins: '331', func: '酸度调节', aliases: ['sodium citrate'] },
    { id: 'c', name: '二氧化硫', ins: '220', func: '防腐', aliases: ['E220'] },
  ]
  it('returns nothing for blank text or an empty dictionary', () => {
    expect(parseAdditives('  ', dict)).toEqual([])
    expect(parseAdditives('柠檬酸', [])).toEqual([])
  })
  it('prefers the longer name inside an overlap', () => {
    const hits = parseAdditives('配料：柠檬酸钠、水', dict)
    expect(hits.map((h) => h.name)).toEqual(['柠檬酸钠'])
  })
  it('matches an English alias and an E number without double counting', () => {
    const hits = parseAdditives('citric acid, E220', dict)
    expect(hits.map((h) => h.id)).toEqual(['a', 'c'])
  })
  it('counts two separate occurrences', () => {
    const hits = parseAdditives('柠檬酸；再加柠檬酸', dict)
    expect(hits).toHaveLength(2)
  })
})

describe('china portions and goals', () => {
  it('converts raw rice and meat and rejects a negative raw weight', () => {
    expect(cookedFromRaw('谷物及意面', 100)).toBe(230)
    expect(cookedFromRaw('禽肉及制品', 100)).toBe(75)
    expect(cookedFromRaw('蔬菜及制品', 80)).toBe(80)
    expect(() => cookedFromRaw('谷物及意面', -1)).toThrow(PortionError)
  })
  it('separates shell and bone from edible weight', () => {
    expect(edibleFromGross('小龙虾', 100)).toBe(35)
    expect(edibleFromGross('排骨', 100)).toBe(60)
    expect(edibleFromGross('花生', 100)).toBe(55)
    expect(edibleFromGross('豆腐', 100)).toBe(100)
    expect(() => edibleFromGross('虾', -1)).toThrow(PortionError)
  })
  it('adds drink sweetness and toppings', () => {
    expect(sweetenerKcal('全糖')).toBe(46)
    expect(sweetenerKcal('七分')).toBe(32)
    expect(sweetenerKcal('五分')).toBe(23)
    expect(sweetenerKcal('三分')).toBe(14)
    expect(sweetenerKcal('无糖')).toBe(0)
    expect(toppingKcal(1, 1, 1, 1)).toBe(215)
  })
  it('switches the headline metric with the active goal', () => {
    const food = { ...base, sug: 8, na: 200 }
    expect(focusKeys('低嘌呤饮食参考')).toEqual(['pur', 'sug'])
    expect(focusKeys('低GI控糖搭配')[0]).toBe('sug')
    expect(focusKeys('低钠清爽饮食')[0]).toBe('na')
    expect(focusKeys('少油清爽')[0]).toBe('f')
    expect(focusKeys('高蛋白增肌')[0]).toBe('p')
    expect(focusKeys('')[0]).toBe('kcal')
    expect(goalBand('低嘌呤饮食参考', food)).toBe('mid')
    expect(goalBand('低GI控糖搭配', { ...food, sug: 2 })).toBe('low')
    expect(goalBand('低GI控糖搭配', { ...food, sug: 20 })).toBe('high')
    expect(goalBand('低钠清爽饮食', { ...food, na: 50 })).toBe('low')
    expect(goalBand('低钠清爽饮食', { ...food, na: 800 })).toBe('high')
    expect(goalBand('少油清爽', { ...food, f: 20 })).toBe('high')
    expect(goalBand('高蛋白增肌', { ...food, p: 20 })).toBe('low')
    expect(goalBand('维持能量', { ...food, kcal: 100 })).toBe('mid')
    expect(focusLabel('pur', food)).toContain('嘌呤')
    expect(focusLabel('kcal', food)).toContain('热量')
  })
  it('builds a plate without doubling the same role', () => {
    const meals = recommendMeals(0, 2)
    expect(meals.cook[0].parts).toHaveLength(3)
    expect(meals.out[1].kcal).toBeGreaterThan(0)
    expect(meals.cook[0].title).toContain('+')
  })
  it('sizes water and a short walk from the surplus', () => {
    const plan = waterPlan(100, 500)
    expect(plan.ml).toBe(600)
    expect(plan.marks).toHaveLength(3)
    expect(waterPlan(0, 0).ml).toBe(0)
    expect(waterPlan(5000, 5000).ml).toBe(1200)
    expect(metMinutes(100, 60)).toBeGreaterThan(1)
    expect(metMinutes(0, 0)).toBe(1)
  })
})
