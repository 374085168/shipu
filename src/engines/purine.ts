import type { Band, Nutrients } from './types'
export type { Band }
import { PortionError } from './portion'

export function purineBand(mgPer100: number | null | undefined): Band {
  if (mgPer100 == null) return 'unknown'
  if (typeof mgPer100 !== 'number' || !Number.isFinite(mgPer100)) return 'unknown'
  if (mgPer100 < 0) throw new PortionError('嘌呤毫克数不能为负')
  if (mgPer100 < 50) return 'low'
  if (mgPer100 <= 150) return 'mid'
  return 'high'
}

export function bandLabel(band: Band): string {
  if (band === 'low') return '较低'
  if (band === 'mid') return '适中'
  if (band === 'high') return '偏高'
  return '未收录'
}

export function bandNote(band: Band): string {
  if (band === 'low') return '每 100 克嘌呤估算低于 50 毫克'
  if (band === 'mid') return '每 100 克嘌呤估算在 50 到 150 毫克'
  if (band === 'high') return '每 100 克嘌呤估算高于 150 毫克'
  return '公开表没有给出可对照的嘌呤数字'
}

export function dailyPurine(items: Nutrients[]): { mg: number; unknown: number } {
  let mg = 0
  let unknown = 0
  for (const item of items) {
    if (item.pur == null) unknown += 1
    else mg += item.pur
  }
  return { mg: Math.round(mg * 10) / 10, unknown }
}

export function purineShare(totalMg: number, ceiling = 400): number {
  if (!Number.isFinite(totalMg) || totalMg < 0) throw new PortionError('嘌呤合计不合法')
  if (ceiling <= 0) throw new PortionError('对照上沿需要大于 0')
  return Math.round((totalMg / ceiling) * 1000) / 1000
}
