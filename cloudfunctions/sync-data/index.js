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
  const action = event && event.action
  if (action === 'get_config') return readConfig()
  if (action === 'claim_invite') return claimInvite(event)
  if (action === 'pull_invite_bonus') return pullInviteBonus(event)
  if (action === 'msg_check' || action === 'wish' || action === 'feedback' || action === 'rename') {
    return writeUgc(action, event)
  }
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  if (!openid && process.env.MOCK_MODE !== '1') return { code: 'E_AUTH', rows: [], conflicts: 0, message: '需要登录态。' }
  const incoming = Array.isArray(event && event.rows) ? event.rows : []
  if (incoming.length > 5000) return { code: 'E_VALIDATE', rows: [], conflicts: 0, message: '一次同步太多了。' }
  const text = incoming.map((row) => `${row && row.name ? row.name : ''} ${row && row.note ? row.note : ''}`).join('\n')
  const checked = await assertClean(text)
  if (checked.code !== 'OK') return { code: checked.code, rows: [], conflicts: 0, message: checked.message || '内容不适合保存。' }
  const db = cloud.database()
  const docId = openid || 'mock-user'
  let remote = []
  try {
    const found = await db.collection('pro_cloud_sync').doc(docId).get()
    remote = (found.data && found.data.rows) || []
  } catch (error) {
    remote = []
  }
  const merged = merge(incoming, remote)
  try {
    await db.collection('pro_cloud_sync').doc(docId).set({
      data: { rows: merged.rows, updatedAt: Date.now(), _openid: openid || '' },
    })
  } catch (error) {
    return { code: 'E_NETWORK', rows: merged.rows, conflicts: merged.conflicts, message: '合并已算完，写回失败，请稍后再试。' }
  }
  return { code: 'OK', rows: merged.rows, conflicts: merged.conflicts, message: '已合并。' }
}

function merge(local, remote) {
  const map = new Map()
  let conflicts = 0
  const put = (row, source) => {
    if (!row || !row.id) return
    const prev = map.get(row.id)
    if (!prev) {
      map.set(row.id, { row, source })
      return
    }
    if (prev.source !== source) conflicts += 1
    map.set(row.id, { row: newer(row, prev.row), source })
  }
  local.forEach((row) => put(row, 'local'))
  remote.forEach((row) => put(row, 'remote'))
  const rows = [...map.values()].map((item) => item.row).sort((a, b) => String(a.id).localeCompare(String(b.id)))
  return { rows, conflicts }
}

async function readConfig() {
  const fallback = {
    enable_ads: false,
    enable_pay: false,
    vision_enabled: true,
    vision_model: 'glm-4.6v-flash',
    notice: '',
    announcement: '',
    daily_vision_quota: 1,
    lucky_free_ad_limit: 2,
    force_min_version: '',
  }
  if (process.env.MOCK_MODE === '1') return { code: 'OK', config: fallback }
  try {
    const found = await cloud.database().collection('remote_config').doc('global').get()
    return { code: 'OK', config: Object.assign({}, fallback, found.data || {}) }
  } catch (error) {
    return { code: 'OK', config: fallback }
  }
}

async function claimInvite(event) {
  const db = cloud.database()
  const openid = cloud.getWXContext().OPENID || ''
  const inviter = String((event && (event.inviter_hash || event.inviter)) || '')
  const invitee = String((event && event.invitee_hash) || openid || 'mock-user')
  if (!inviter || inviter === invitee || inviter === openid) return { code: 'E_VALIDATE', message: '不能领取自己的邀请。' }
  if (process.env.MOCK_MODE === '1') return { code: 'OK', days: 3, message: '演示环境已记下 3 天免广。' }
  const key = `invitee:${invitee}`
  try {
    const found = await db.collection('invite_records').doc(key).get()
    if (found.data) return { code: 'E_VALIDATE', message: '新用户只能绑定一次。' }
  } catch (error) {
    /* first claim */
  }
  const granted = await db.collection('invite_records').where({ inviter, kind: 'grant' }).get()
  const daysSoFar = ((granted.data) || []).reduce((sum, row) => sum + (Number(row.days) || 0), 0)
  if (daysSoFar + 3 > 30) return { code: 'E_VALIDATE', message: '邀请赠送已到 30 天上限。' }
  await db.collection('invite_records').doc(key).set({ data: { inviter, invitee, days: 3, kind: 'bind', createdAt: Date.now() } })
  await db.collection('invite_records').add({ data: { inviter, invitee, days: 3, kind: 'grant', createdAt: Date.now(), pending: true } })
  return { code: 'OK', days: 3 }
}

async function pullInviteBonus(event) {
  const db = cloud.database()
  const hash = String((event && event.inviter_hash) || '')
  if (!hash) return { code: 'E_VALIDATE' }
  if (process.env.MOCK_MODE === '1') return { code: 'OK', days: 0 }
  const found = await db.collection('invite_records').where({ inviter: hash, kind: 'grant', pending: true }).get()
  const rows = found.data || []
  const days = rows.reduce((sum, row) => sum + (Number(row.days) || 0), 0)
  await Promise.all(rows.map((row) => db.collection('invite_records').doc(row._id).update({ data: { pending: false } })))
  return { code: 'OK', days: Math.min(30, days) }
}

async function writeUgc(action, event) {
  const text = String((event && (event.text || event.name || event.note)) || '')
  const checked = await assertClean(text)
  if (checked.code !== 'OK') return checked
  if (action === 'msg_check') return { code: 'OK' }
  const db = cloud.database()
  const openid = cloud.getWXContext().OPENID || ''
  await db.collection(action === 'feedback' ? 'data_feedback' : 'search_misses').add({
    data: { action, text: text.slice(0, 500), openid, createdAt: Date.now() },
  })
  return { code: 'OK' }
}

async function assertClean(text) {
  const value = String(text || '').slice(0, 2500)
  if (!value.trim()) return { code: 'OK' }
  if (BLOCKED.some((word) => value.includes(word))) return { code: 'E_SEC_BLOCK', message: '内容不适合保存。' }
  if (process.env.MOCK_MODE === '1') return { code: 'OK' }
  const chunks = []
  for (let i = 0; i < value.length; i += 2000) chunks.push(value.slice(i, i + 2000))
  try {
    for (const chunk of chunks) {
      const result = await cloud.openapi.security.msgSecCheck({ content: chunk })
      if (result && result.errCode && result.errCode !== 0) return { code: 'E_SEC_BLOCK', message: '内容不适合保存。' }
    }
    return { code: 'OK' }
  } catch (error) {
    return { code: 'E_SEC_UNAVAILABLE', message: '内容安全接口暂不可用。' }
  }
}

function newer(a, b) {
  const at = Number(a.updatedAt) || 0
  const bt = Number(b.updatedAt) || 0
  if (at !== bt) return at > bt ? a : b
  const ad = String(a.deviceId || '')
  const bd = String(b.deviceId || '')
  if (ad !== bd) return ad > bd ? a : b
  return a.deleted ? a : b
}
