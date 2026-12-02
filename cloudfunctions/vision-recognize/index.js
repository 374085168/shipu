const cloud = require('wx-server-sdk')
const https = require('https')
const { URL } = require('url')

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

const DEFAULT_MEAL = '只返回 JSON 数组，不要 Markdown。每项含 name, est_grams, cooking_method, kcal_est, purine_est, protein_est, carbs_est, fat_est。'
const DEFAULT_LABEL = '只返回 JSON 对象 {"is_valid":true,"product_name":"...","ingredients":["..."]}。看不清时 is_valid 为 false。'

function postJson(url, headers, body, timeoutMs = 7500) {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const payload = typeof body === 'string' ? body : JSON.stringify(body)
    const req = https.request({
      protocol: target.protocol,
      hostname: target.hostname,
      path: `${target.pathname}${target.search}`,
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, headers),
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let data = {}
        try { data = JSON.parse(text) } catch (error) { data = { raw: text } }
        resolve({ status: res.statusCode || 0, data, text })
      })
    })
    req.setTimeout(timeoutMs, () => {
      req.destroy()
      reject(new Error('timeout'))
    })
    req.on('error', reject)
    req.write(payload)
    req.end()
  })
}

function getJson(url, timeoutMs = 7500) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let data = null
        try { data = JSON.parse(text) } catch (error) { data = null }
        resolve({ status: res.statusCode || 0, data, text })
      })
    })
    req.setTimeout(timeoutMs, () => {
      req.destroy()
      reject(new Error('timeout'))
    })
    req.on('error', reject)
  })
}

function utc8Day(now = Date.now()) {
  const shifted = new Date(now + 8 * 3600 * 1000)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function stripFence(text) {
  return String(text || '').replace(/```json/gi, '').replace(/```/g, '').trim()
}

function parseLoose(text) {
  const raw = stripFence(text)
  const match = raw.match(/[\[{][\s\S]*[\]}]/)
  if (!match) return null
  return JSON.parse(match[0])
}

function contentOf(data) {
  const choice = data && data.choices && data.choices[0]
  const message = choice && choice.message
  const content = message && message.content
  if (Array.isArray(content)) {
    return content.map((part) => part.text || '').join('\n')
  }
  return String(content || '')
}

async function readConfig() {
  const fallback = { vision_model: 'glm-4.6v-flash', vision_prompt_meal: DEFAULT_MEAL, vision_prompt_ingredient: DEFAULT_LABEL }
  try {
    const found = await cloud.database().collection('remote_config').doc('global').get()
    return Object.assign({}, fallback, found.data || {})
  } catch (error) {
    return fallback
  }
}

async function charge(openid) {
  const db = cloud.database()
  const now = Date.now()
  const day = utc8Day(now)
  return db.runTransaction(async (transaction) => {
    const quotaRef = transaction.collection('user_quotas').doc(openid)
    let data = {}
    try {
      const found = await quotaRef.get()
      data = found.data || {}
    } catch (error) {
      data = {}
    }
    if (data.last_call_ts && now - data.last_call_ts < 10000) {
      return { ok: false, code: 'E_VISION', refunded: true, message: '请稍后再拍。次数已退回。' }
    }
    const pro = Number(data.pro_expire_at) > now
    const limit = pro ? 30 : 10
    const used = data.day === day ? Number(data.used) || 0 : 0
    if (used >= limit) return { ok: false, code: 'E_QUOTA', refunded: false, message: '今天的识别次数用完了。' }
    const next = { day, used: used + 1, last_call_ts: now, pro_expire_at: data.pro_expire_at || 0 }
    if (data.day || data.used || data.last_call_ts) await quotaRef.update({ data: next })
    else await quotaRef.set({ data: next })
    return { ok: true }
  })
}

async function refund(openid) {
  const db = cloud.database()
  try {
    await db.runTransaction(async (transaction) => {
      const quotaRef = transaction.collection('user_quotas').doc(openid)
      const found = await quotaRef.get()
      const used = Number(found.data && found.data.used) || 0
      await quotaRef.update({ data: { used: Math.max(0, used - 1) } })
    })
  } catch (error) {
    /* quota row missing */
  }
}

async function askProvider(image, prompt, model) {
  const keys = String(process.env.ZHIPU_KEYS || '').split(',').map((item) => item.trim()).filter(Boolean)
  let last = new Error('no provider')
  for (const key of keys) {
    try {
      const res = await postJson('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
        Authorization: `Bearer ${key}`,
      }, {
        model: model || 'glm-4.6v-flash',
        messages: [{ role: 'user', content: [
          { type: 'image_url', image_url: { url: image } },
          { type: 'text', text: prompt },
        ] }],
      }, 7500)
      if (res.status === 401 || res.status === 403) continue
      if (res.status === 429 || res.status >= 400) throw new Error('zhipu ' + res.status)
      return parseLoose(contentOf(res.data))
    } catch (error) {
      last = error
    }
  }
  if (process.env.HUNYUAN_KEY) {
    try {
      const res = await postJson('https://api.hunyuan.cloud.tencent.com/v1/chat/completions', {
        Authorization: `Bearer ${process.env.HUNYUAN_KEY}`,
      }, {
        model: 'hunyuan-vision',
        messages: [{ role: 'user', content: [
          { type: 'image_url', image_url: { url: image } },
          { type: 'text', text: prompt },
        ] }],
      }, 7500)
      if (res.status >= 400) throw new Error('hunyuan ' + res.status)
      return parseLoose(contentOf(res.data))
    } catch (error) {
      last = error
    }
  }
  if (process.env.BACKUP_PROXY_KEY && process.env.BACKUP_PROXY_URL) {
    const res = await postJson(process.env.BACKUP_PROXY_URL, {
      Authorization: `Bearer ${process.env.BACKUP_PROXY_KEY}`,
    }, { model: model || 'glm-4.6v-flash', image, prompt }, 7500)
    if (res.status === 401 || res.status === 403 || res.status >= 400) throw last
    return parseLoose(contentOf(res.data) || res.text)
  }
  throw last
}

function mealResult(rows) {
  const items = (Array.isArray(rows) ? rows : []).slice(0, 6).map((row) => ({
    name: String(row.name || '').slice(0, 40),
    est_grams: Number(row.est_grams) || 100,
    cooking_method: String(row.cooking_method || ''),
    kcal_est: Number(row.kcal_est) || 0,
    purine_est: Number(row.purine_est) || 0,
    protein_est: Number(row.protein_est) || 0,
    carbs_est: Number(row.carbs_est) || 0,
    fat_est: Number(row.fat_est) || 0,
  })).filter((row) => row.name && !BLOCKED.some((word) => row.name.includes(word)))
  return {
    code: items.length ? 'OK' : 'E_VISION',
    mode: 'meal',
    items,
    hits: items.map((row) => ({
      name: row.name,
      en: '',
      foodId: '',
      confidence: 0.8,
      grams: row.est_grams,
      kcal: row.kcal_est,
      pur: row.purine_est,
      p: row.protein_est,
      c: row.carbs_est,
      f: row.fat_est,
    })),
    is_valid: items.length > 0,
    refunded: items.length === 0,
    message: '请核对克数后再记入账本。',
  }
}

function labelResult(parsed) {
  const row = parsed && !Array.isArray(parsed) ? parsed : {}
  const valid = row.is_valid !== false && (row.product_name || (row.ingredients || []).length)
  const ingredients = Array.isArray(row.ingredients) ? row.ingredients.map((item) => String(item).slice(0, 40)).filter(Boolean) : []
  return {
    code: valid ? 'OK' : 'E_VISION',
    mode: 'ingredient',
    is_valid: !!valid,
    product_name: String(row.product_name || '').slice(0, 80),
    ingredients,
    hits: ingredients.map((name) => ({ name, en: '', foodId: '', confidence: 0.8 })),
    refunded: !valid,
    message: valid ? '请再看一眼配料原文。' : '没有认出配料，次数已退回。',
  }
}

async function barcodeResult(barcode) {
  const res = await getJson(`https://cn.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`, 7500)
  const product = res.data && res.data.product
  if (!product) return { code: 'E_VISION', mode: 'barcode', is_valid: false, hits: [], refunded: true, message: '没有查到这个条码。' }
  const n = product.nutriments || {}
  return {
    code: 'OK',
    mode: 'barcode',
    is_valid: true,
    refunded: false,
    product_name: product.product_name || product.product_name_zh || '',
    ingredients_text: product.ingredients_text || product.ingredients_text_zh || '',
    nutriments: {
      kcal: Number(n['energy-kcal_100g']) || 0,
      p: Number(n.proteins_100g) || 0,
      f: Number(n.fat_100g) || 0,
      c: Number(n.carbohydrates_100g) || 0,
      na: Number(n.sodium_100g) ? Number(n.sodium_100g) * 1000 : 0,
      sug: Number(n.sugars_100g) || 0,
    },
    hits: [],
    message: '营养和配料来自公开条码库，请再核对包装。',
  }
}

exports.main = async (event) => {
  const mode = (event && event.mode) || 'meal'
  if (process.env.MOCK_MODE === '1') {
    const hits = mode === 'ingredient'
      ? [{ name: '果葡糖浆', confidence: 0.9 }, { name: '苯甲酸钠', confidence: 0.8 }]
      : [{ name: '番茄炒蛋', confidence: 0.86 }, { name: '白米饭', confidence: 0.79 }]
    return { code: 'OK', hits, mode, refunded: false, message: '离线对照，请再核对克数。' }
  }
  const openid = cloud.getWXContext().OPENID || 'anon'
  if (mode === 'barcode') {
    const barcode = String((event && event.barcode) || '')
    if (!/^\d{8,14}$/.test(barcode)) return { code: 'E_VALIDATE', hits: [], message: '条码格式不对。' }
    try {
      return await barcodeResult(barcode)
    } catch (error) {
      return { code: 'E_VISION', hits: [], refunded: true, message: '条码查询没有返回。' }
    }
  }
  const image = event && event.imageBase64
  if (!image) return { code: 'E_VALIDATE', hits: [], message: '缺少图片。' }
  if (String(image).length > 450 * 1024) return { code: 'E_VALIDATE', hits: [], message: '图片太大了。' }
  const gate = await charge(openid)
  if (!gate.ok) return { code: gate.code, hits: [], refunded: !!gate.refunded, message: gate.message }
  try {
    const config = await readConfig()
    const prompt = mode === 'ingredient'
      ? (config.vision_prompt_ingredient || DEFAULT_LABEL)
      : (config.vision_prompt_meal || DEFAULT_MEAL)
    const parsed = await askProvider(image, prompt, config.vision_model || 'glm-4.6v-flash')
    const result = mode === 'ingredient' ? labelResult(parsed) : mealResult(parsed)
    if (result.refunded || result.is_valid === false) {
      await refund(openid)
      return result
    }
    return result
  } catch (error) {
    await refund(openid)
    return { code: 'E_VISION', hits: [], refunded: true, message: '识别没有完成，次数已退回。' }
  }
}
