const RULES: Array<[RegExp, string]> = [
  [/tomato/, '番茄'],
  [/egg, whole/, '鸡蛋'],
  [/rice, white|rice, brown/, '米饭'],
  [/broiler or fryers, breast|chicken, broilers or fryers, breast/, '鸡胸肉'],
  [/chicken/, '鸡肉'],
  [/broccoli/, '西兰花'],
  [/apples,/, '苹果'],
  [/banana/, '香蕉'],
  [/spinach/, '菠菜'],
  [/milk,/, '牛奶'],
  [/salmon/, '三文鱼'],
  [/oat/, '燕麦'],
  [/butter/, '黄油'],
  [/tofu/, '豆腐'],
  [/potato/, '土豆'],
  [/cabbage/, '白菜'],
  [/shrimp|prawn/, '虾仁'],
  [/pork/, '猪肉'],
  [/tallow/, '牛油'],
  [/beef/, '牛肉'],
  [/lettuce/, '生菜'],
  [/bread/, '面包'],
  [/noodle/, '面条'],
  [/coffee/, '咖啡'],
  [/tea,/, '茶'],
  [/honey/, '蜂蜜'],
  [/peanut/, '花生'],
  [/carrot/, '胡萝卜'],
  [/cucumber/, '黄瓜'],
  [/onion/, '洋葱'],
  [/eggplant/, '茄子'],
  [/mushroom/, '蘑菇'],
  [/yogurt/, '酸奶'],
  [/cheese/, '奶酪'],
  [/corn,/, '玉米'],
  [/sweet potato/, '红薯'],
  [/grape/, '葡萄'],
  [/orange/, '橙子'],
  [/strawberr/, '草莓'],
  [/watermelon/, '西瓜'],
  [/pear/, '梨'],
  [/peach/, '桃'],
  [/lemon/, '柠檬'],
  [/celery/, '芹菜'],
  [/pumpkin/, '南瓜'],
  [/kelp|seaweed/, '海带'],
  [/soy/, '豆浆'],
]

const DROP = new Set(['生', '熟', '新鲜', '成熟', '普通', '冷冻', '干', '红', '白', '整只', '平均', '未强化'])

export function dinerName(en = '', raw = ''): string {
  const low = en.toLowerCase()
  for (const [rule, name] of RULES) {
    if (rule.test(low)) return name
  }
  const text = raw.replace(/[A-Za-z][A-Za-z0-9'’&.,%-]*/g, '')
  const parts = text.split(/[，,、]/).map((part) => part.replace(/\s+/g, '').trim()).filter(Boolean)
  const kept = parts.filter((part) => !DROP.has(part) && part.length >= 2 && part.length <= 8 && /^[\u4e00-\u9fff]+$/.test(part))
  return kept[0] || '食材'
}

export function isDinerTitle(name: string) {
  return !!name && name.length <= 12 && !/[A-Za-z，,]/.test(name) && name !== '食材'
}
