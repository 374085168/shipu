export interface Nutrients {
  kcal: number
  p: number
  f: number
  c: number
  na: number
  fi: number
  k: number
  ca: number
  sat: number
  sug: number
  pur: number | null
}

export interface LedgerStamp {
  id: string
  updatedAt: number
  deviceId: string
  deleted?: boolean
}

export type Band = 'low' | 'mid' | 'high' | 'unknown'
