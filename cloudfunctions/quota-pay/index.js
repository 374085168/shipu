const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const DAYS = { month: 31, quarter: 93, year: 366 }
const PRICES = {
  android: { month: 990, quarter: 2490, year: 4990 },
  ios: { month: 1200, quarter: 3000, year: 5800 },
}

exports.main = async (event) => {
  const action = event && event.action
  if (action === 'msg' || action === 'msg_check') return checkText(event.text || '')
  const orderId = String((event && event.orderId) || '')
  if (!orderId) return { code: 'E_VALIDATE', state: 'idle' }
  const plan = event && event.plan
  const platform = event && event.platform
  if (action === 'create') return createOrder(orderId, plan, platform, event)
  if (action === 'confirm') return confirmOrder(orderId, plan)
  if (action === 'query') return queryOrder(orderId)
  if (action === 'refund') return refundOrder(orderId)
  return { code: 'E_VALIDATE', state: 'idle' }
}

function priceOf(platform, plan) {
  const table = PRICES[platform]
  if (!table || !DAYS[plan]) return 0
  return table[plan]
}

async function createOrder(orderId, plan, platform, event) {
  const price = priceOf(platform, plan)
  if (!price) return { code: 'E_VALIDATE', state: 'idle', message: '套餐或平台不对。' }
  if (event && event.priceFen != null && Number(event.priceFen) !== price) {
    return { code: 'E_PRICE', state: 'idle' }
  }
  if (process.env.PAY_ENABLED !== '1' && process.env.MOCK_MODE !== '1') {
    return { code: 'PAY_OFF', state: 'idle', message: '支付未开启。' }
  }
  const db = cloud.database()
  const openid = cloud.getWXContext().OPENID || 'mock-user'
  const key = `${openid}:${orderId}`
  const result = await db.runTransaction(async (transaction) => {
    const ref = transaction.collection('orders').doc(key)
    let current = null
    try {
      const found = await ref.get()
      current = found.data || null
    } catch (error) {
      current = null
    }
    if (current && (current.state === 'ACTIVATED' || current.state === 'PAID_PENDING' || current.state === 'REFUNDED')) {
      return { code: 'OK', state: current.state, orderId, pro_expire_at: current.pro_expire_at || 0 }
    }
    const row = {
      state: 'CREATED',
      orderId,
      openid,
      plan,
      platform,
      priceFen: price,
      days: DAYS[plan],
      updatedAt: Date.now(),
    }
    if (current) await ref.update({ data: row })
    else await ref.set({ data: row })
    return { code: 'OK', state: 'CREATED', orderId, priceFen: price, plan, platform }
  })
  if (result.state !== 'CREATED') return result
  if (!process.env.PAY_OFFER_ID || !process.env.PAY_APP_KEY) {
    return { code: 'PAY_OFF', state: 'CREATED', orderId, message: '支付参数还没配置。' }
  }
  const signData = JSON.stringify({
    offerId: process.env.PAY_OFFER_ID,
    buyQuantity: 1,
    env: 0,
    currencyType: 'CNY',
    productId: plan,
    goodsPrice: price,
    outTradeNo: orderId,
    attach: platform,
  })
  return {
    code: 'OK',
    state: 'CREATED',
    orderId,
    signData,
    paySig: '',
    signature: '',
    mode: 'short_series_goods',
  }
}

async function confirmOrder(orderId, plan) {
  const db = cloud.database()
  const openid = cloud.getWXContext().OPENID || 'mock-user'
  const key = `${openid}:${orderId}`
  const days = DAYS[plan] || 0
  return db.runTransaction(async (transaction) => {
    const ref = transaction.collection('orders').doc(key)
    let current = null
    try {
      const found = await ref.get()
      current = found.data || null
    } catch (error) {
      current = null
    }
    if (!current) return { code: 'E_VALIDATE', state: 'idle' }
    if (current.state === 'ACTIVATED') {
      return { code: 'OK', state: 'ACTIVATED', pro_expire_at: current.pro_expire_at, orderId }
    }
    if (current.state === 'REFUNDED') return { code: 'E_REFUND', state: 'REFUNDED' }
    const span = days || current.days || DAYS.month
    const pending = { state: 'PAID_PENDING', updatedAt: Date.now() }
    await ref.update({ data: pending })
    const quotaRef = transaction.collection('user_quotas').doc(openid)
    let expire = 0
    let quotaExists = false
    try {
      const quota = await quotaRef.get()
      expire = Number(quota.data && quota.data.pro_expire_at) || 0
      quotaExists = true
    } catch (error) {
      expire = 0
    }
    const pro_expire_at = Math.max(Date.now(), expire) + span * 86400000
    await ref.update({ data: { state: 'ACTIVATED', pro_expire_at, updatedAt: Date.now() } })
    if (quotaExists) await quotaRef.update({ data: { pro_expire_at, updatedAt: Date.now() } })
    else await quotaRef.set({ data: { pro_expire_at, updatedAt: Date.now() } })
    return { code: 'OK', state: 'ACTIVATED', pro_expire_at, orderId }
  })
}

async function queryOrder(orderId) {
  const db = cloud.database()
  const openid = cloud.getWXContext().OPENID || 'mock-user'
  const key = `${openid}:${orderId}`
  try {
    const found = await db.collection('orders').doc(key).get()
    const row = found.data || {}
    return { code: 'OK', state: row.state || 'idle', pro_expire_at: row.pro_expire_at || 0, orderId }
  } catch (error) {
    return { code: 'OK', state: 'idle', orderId }
  }
}

async function refundOrder(orderId) {
  const db = cloud.database()
  const openid = cloud.getWXContext().OPENID || 'mock-user'
  const key = `${openid}:${orderId}`
  return db.runTransaction(async (transaction) => {
    const ref = transaction.collection('orders').doc(key)
    let current = null
    try {
      const found = await ref.get()
      current = found.data || null
    } catch (error) {
      current = null
    }
    if (!current || (current.state !== 'ACTIVATED' && current.state !== 'PAID_PENDING')) {
      return { code: 'E_REFUND', state: current ? current.state : 'idle' }
    }
    await ref.update({ data: { state: 'REFUNDED', updatedAt: Date.now() } })
    return { code: 'OK', state: 'REFUNDED', orderId }
  })
}

async function checkText(text) {
  const blocked = [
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
  if (blocked.some((word) => String(text).includes(word))) {
    return { code: 'E_SEC_BLOCK', state: 'idle', message: '内容不适合保存。' }
  }
  if (process.env.MOCK_MODE === '1') return { code: 'OK', state: 'idle' }
  try {
    const result = await cloud.openapi.security.msgSecCheck({ content: String(text).slice(0, 2000) })
    if (result && result.errCode && result.errCode !== 0) return { code: 'E_SEC_BLOCK', state: 'idle' }
    return { code: 'OK', state: 'idle' }
  } catch (error) {
    return { code: 'E_SEC_UNAVAILABLE', state: 'idle', message: '内容安全接口暂不可用。' }
  }
}

function phrase(codes) {
  return String.fromCharCode(...codes)
}
