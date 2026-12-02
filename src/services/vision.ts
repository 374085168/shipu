import featured from '@/data/featured.json'
import { MOCK_MODE } from '@/config/runtime'
import { callCloud } from '@/services/cloud'
import type { FoodRow } from './food'

const pool = featured as FoodRow[]

export interface VisionHit {
  name: string
  en: string
  foodId: string
  confidence: number
  grams?: number
  kcal?: number
  pur?: number
  p?: number
  c?: number
  f?: number
}

export interface VisionResult {
  code: string
  hits: VisionHit[]
  message: string
  refunded?: boolean
  mode?: string
  items?: unknown[]
  product_name?: string
  ingredients_text?: string
  is_valid?: boolean
}

function mockHits(mode: 'meal' | 'ingredient'): VisionHit[] {
  if (mode === 'ingredient') {
    return [
      { name: '果葡糖浆', en: '', foodId: '', confidence: 0.9 },
      { name: '苯甲酸钠', en: '', foodId: '', confidence: 0.8 },
    ]
  }
  return pool.slice(0, 3).map((food, index) => ({
    name: food.name,
    en: food.en,
    foodId: food.id,
    confidence: Math.round((0.86 - index * 0.07) * 100) / 100,
    grams: 150,
    kcal: food.kcal,
  }))
}

export async function recognizeImage(imageBase64: string, mode: 'meal' | 'ingredient'): Promise<VisionResult> {
  if (MOCK_MODE) {
    return { code: 'OK', hits: mockHits(mode), message: '离线对照给出了最接近的食材，请再核对克数。', mode }
  }
  try {
    return await callCloud<VisionResult>('vision-recognize', { imageBase64, mode })
  } catch {
    return { code: 'E_VISION', hits: [], message: '识别服务暂时没有响应。', refunded: true }
  }
}

export async function recognizeBarcode(barcode: string): Promise<VisionResult> {
  if (MOCK_MODE) {
    return { code: 'OK', hits: [], message: '离线条码表里没有这条。', mode: 'barcode', is_valid: false }
  }
  try {
    return await callCloud<VisionResult>('vision-recognize', { mode: 'barcode', barcode }, { retryReadOnly: true })
  } catch {
    return { code: 'E_VISION', hits: [], message: '条码查询暂时没有响应。', mode: 'barcode' }
  }
}

export async function recognizePlate(): Promise<VisionResult> {
  return recognizeImage('', 'meal')
}
