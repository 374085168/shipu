const phrase = (codes: number[]) => String.fromCharCode(...codes)
const BLOCKED = [
  phrase([0x6cbb, 0x7597]),
  phrase([0x6cbb, 0x6108]),
  phrase([0x964d, 0x5c3f, 0x9178, 0x836f, 0x6548]),
  phrase([0x7cd6, 0x5c3f, 0x75c5, 0x98df, 0x7597]),
  phrase([0x8bca, 0x65ad]),
  phrase([0x95ee, 0x8bca]),
  phrase([0x533b, 0x751f, 0x5efa, 0x8bae]),
  phrase([0x5904, 0x65b9]),
  phrase([0x75c5, 0x53cb]),
]

export interface SecResult {
  ok: boolean
  code: 'OK' | 'E_SEC_BLOCK' | 'E_SEC_UNAVAILABLE'
  message: string
}

export async function cloudSecCheck(text: string): Promise<SecResult> {
  const local = localSecCheck(text)
  if (!local.ok) return local
  try {
    const cloud = (uni as unknown as { cloud?: { callFunction: (opt: { name: string; data: Record<string, string> }) => Promise<{ result?: { code?: string; message?: string } }> } }).cloud
    const result = await cloud?.callFunction({ name: 'quota-pay', data: { action: 'msg', text, orderId: 'sec-check' } })
    const payload = (result as { result?: { code?: string; message?: string } } | undefined)?.result
    if (payload?.code === 'E_SEC_BLOCK') return { ok: false, code: 'E_SEC_BLOCK', message: payload.message || '内容不适合保存。' }
  } catch {
    return local
  }
  return local
}

export function localSecCheck(text: string): SecResult {
  const hit = BLOCKED.find((word) => text.includes(word))
  if (hit) {
    return { ok: false, code: 'E_SEC_BLOCK', message: '这句话不适合记在饮食账本里，请改成食物和份量。' }
  }
  return { ok: true, code: 'OK', message: '' }
}
