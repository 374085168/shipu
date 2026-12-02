export const PRODUCT_TITLE = '食谱成分小账本 / 轻食嘌呤速查台'
export const PRODUCT_SHORT = '食谱成分小账本'
export const DESK_NAME = '轻食嘌呤速查台'

export const DISCLAIMER =
  '数据整理自海内外公开食物成分标准与品牌公开信息，仅供日常饮食记录与搭配参考，不构成任何医疗或营养方面的专业意见。'

export const GOALS = [
  '低嘌呤饮食参考',
  '低GI控糖搭配',
  '低钠清爽饮食',
  '少油清爽',
  '高蛋白增肌',
  '维持能量',
] as const

export const CATS = [
  '牛肉及制品',
  '猪肉及制品',
  '羊及野味',
  '禽肉及制品',
  '鱼虾蟹贝',
  '蔬菜及制品',
  '水果及果汁',
  '谷物及意面',
  '烘焙食品',
  '豆类及制品',
  '坚果及种子',
  '油脂类',
  '饮料',
  '乳类及蛋制品',
] as const

export const METHODS = [
  '生食', '凉拌', '蒸', '煮', '焯水', '白灼', '炖', '焖', '卤', '烩',
  '烤', '烘焙', '煎', '炒', '炸', '空气炸', '微波', '压力烹',
] as const

export const MEALS = [
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
  { id: 'snack', label: '加餐' },
] as const

export type MealId = (typeof MEALS)[number]['id']
