import featured from '@/data/featured.json'
import { MOCK_MODE } from '@/config/runtime'
import type { FoodRow } from './food'

const pool = featured as FoodRow[]

export interface VisionHit {
  name: string
  en: string
  foodId: string
  confidence: number
}

export async function recognizePlate(): Promise<{ code: string; hits: VisionHit[]; message: string }> {
  if (MOCK_MODE) {
    const hits = pool.slice(0, 3).map((food, index) => ({
      name: food.name,
      en: food.en,
      foodId: food.id,
      confidence: Math.round((0.86 - index * 0.07) * 100) / 100,
    }))
    return { code: 'OK', hits, message: '离线对照给出了最接近的食材，请再核对克数。' }
  }
  try {
    const res = await uniCloud.callFunction({
      name: 'vision-recognize',
      data: { imageBase64: '' },
    })
    const result = res.result as { code: string; hits: VisionHit[]; message: string }
    return result
  } catch {
    return { code: 'E_VISION', hits: [], message: '识别服务暂时没有响应。' }
  }
}
