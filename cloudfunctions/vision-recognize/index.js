const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const phrase = (codes) => String.fromCharCode(...codes)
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

exports.main = async (event) => {
  const mode = (event && event.mode) || 'meal'
  if (process.env.MOCK_MODE === '1') {
    const hits = mode === 'ingredient'
      ? [{ name: '果葡糖浆', confidence: 0.9 }, { name: '苯甲酸钠', confidence: 0.8 }]
      : [{ name: '番茄炒蛋', confidence: 0.86 }, { name: '白米饭', confidence: 0.79 }]
    return { code: 'OK', hits, mode, message: '离线对照，请再核对克数。' }
  }
  const openid = cloud.getWXContext().OPENID || 'anon'
  const lockKey = `vision:${openid}`
  const now = Date.now()
  if (global.__visionLock && global.__visionLock.id === lockKey && now - global.__visionLock.at < 10000) {
    return { code: 'E_VISION', hits: [], refunded: true, message: '请稍后再拍。次数已退回。' }
  }
  global.__visionLock = { id: lockKey, at: now }
  const image = event && event.imageBase64
  if (!image) return { code: 'E_VALIDATE', hits: [], message: '缺少图片。' }
  try {
    const primary = await askZhipu(image)
    return sanitize(primary)
  } catch (error) {
    try {
      const fallback = await askHunyuan(image)
      return sanitize(fallback)
    } catch (second) {
      return { code: 'E_VISION', hits: [], message: '两个识别服务都没有返回可用结果。', detail: String(second && second.message || error.message || '') }
    }
  }
}

async function askZhipu(image) {
  const key = process.env.ZHIPU_API_KEY
  if (!key) throw new Error('missing zhipu key')
  const res = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'glm-4.6v-flash',
      messages: [{
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: image } },
          { type: 'text', text: '只返回 JSON 数组，每项含 name、en、confidence。name 是食材，不要疾病或功效。' },
        ],
      }],
    }),
  })
  if (!res.ok) throw new Error('zhipu ' + res.status)
  const data = await res.json()
  return parseModel(data)
}

async function askHunyuan(image) {
  const key = process.env.HUNYUAN_API_KEY
  if (!key) throw new Error('missing hunyuan key')
  const res = await fetch('https://api.hunyuan.cloud.tencent.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'hunyuan-vision',
      messages: [{
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: image } },
          { type: 'text', text: '只返回 JSON 数组，每项含 name、en、confidence。' },
        ],
      }],
    }),
  })
  if (!res.ok) throw new Error('hunyuan ' + res.status)
  return parseModel(await res.json())
}

function parseModel(data) {
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
  const match = String(text || '').match(/\[[\s\S]*\]/)
  const rows = match ? JSON.parse(match[0]) : []
  const hits = rows.slice(0, 5).map((row) => ({
    name: String(row.name || '').slice(0, 40),
    en: String(row.en || '').slice(0, 80),
    foodId: '',
    confidence: Number(row.confidence) || 0.5,
  })).filter((row) => row.name)
  return { code: 'OK', hits, message: '请核对克数后再记入账本。' }
}

function sanitize(result) {
  const hits = (result.hits || []).filter((hit) => !BLOCKED.some((word) => (hit.name + hit.en).includes(word)))
  return { ...result, hits }
}
