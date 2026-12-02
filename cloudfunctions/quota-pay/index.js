const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const BONUS = 5

exports.main = async (event) => {
  const action = event && event.action
  const orderId = String((event && event.orderId) || '')
  if (!orderId) return { code: 'E_VALIDATE', state: 'idle' }
  if (process.env.PAY_ENABLED !== '1' && action === 'create') {
    return { code: 'PAY_OFF', state: 'idle', message: '支付未开启。' }
  }
  const db = cloud.database()
  const openid = cloud.getWXContext().OPENID || 'mock-user'
  const key = `${openid}:${orderId}`
  let current = { state: 'idle', bonus: 0, orderId }
  try {
    const found = await db.collection('quota_orders').doc(key).get()
    current = found.data || current
  } catch (error) {
    current = { state: 'idle', bonus: 0, orderId }
  }
  if (action === 'create') {
    current.product_id = (event && event.product_id) || 'pro_month'
    return createOrder(db, key, current, openid)
  }
  if (action === 'refund') return refundOrder(db, key, current)
  if (action === 'msg') return checkText(event.text || '')
  return { code: 'E_VALIDATE', state: current.state }
}

async function createOrder(db, key, current, openid) {
  if (current.state === 'quota_granted') return { code: 'OK', state: 'quota_granted', bonus: 0 }
  const next = { ...current, state: 'creating', openid, updatedAt: Date.now() }
  await db.collection('quota_orders').doc(key).set({ data: next })
  next.state = 'paying'
  await db.collection('quota_orders').doc(key).set({ data: next })
  if (process.env.MOCK_MODE === '1' || process.env.PAY_MOCK === '1') {
    next.state = 'PAID_PENDING'
    next.state = 'ACTIVATED'
    next.pro_expire_at = Date.now() + planDays(eventPlan(current)) * 86400000
    await db.collection('orders').doc(key).set({ data: next })
    return { code: 'OK', state: 'ACTIVATED', pro_expire_at: next.pro_expire_at }
  }
  if (!process.env.PAY_OFFER_ID || !process.env.PAY_APP_KEY) {
    next.state = 'CREATED'
    await db.collection('orders').doc(key).set({ data: next })
    return { code: 'PAY_OFF', state: 'CREATED', message: '支付参数还没配置。' }
  }
  next.state = 'PAID_PENDING'
  next.product_id = eventPlan(current)
  next.offer_id = process.env.PAY_OFFER_ID
  await db.collection('orders').doc(key).set({ data: next })
  return { code: 'OK', state: 'PAID_PENDING', product_id: next.product_id }
}

function eventPlan(current) {
  return current.product_id || 'pro_month'
}

function planDays(product) {
  if (product === 'pro_year') return 365
  if (product === 'pro_quarter') return 90
  return 30
}

async function refundOrder(db, key, current) {
  if (current.state !== 'quota_granted' && current.state !== 'paid') {
    return { code: 'E_REFUND', state: current.state }
  }
  const next = { ...current, state: 'refund_pending', updatedAt: Date.now() }
  await db.collection('quota_orders').doc(key).set({ data: next })
  next.state = 'refunded'
  next.bonus = 0
  await db.collection('quota_orders').doc(key).set({ data: next })
  next.state = 'quota_rolled_back'
  await db.collection('quota_orders').doc(key).set({ data: next })
  return { code: 'OK', state: 'quota_rolled_back', bonus: -BONUS }
}

async function checkText(text) {
  const phrase = (codes) => String.fromCharCode(...codes)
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
