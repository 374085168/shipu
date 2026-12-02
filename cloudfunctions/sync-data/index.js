const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  if (!openid && process.env.MOCK_MODE !== '1') return { code: 'E_AUTH', rows: [], conflicts: 0, message: '需要登录态。' }
  const incoming = Array.isArray(event && event.rows) ? event.rows : []
  if (incoming.length > 5000) return { code: 'E_VALIDATE', rows: [], conflicts: 0, message: '一次同步太多了。' }
  const db = cloud.database()
  const docId = openid || 'mock-user'
  let remote = []
  try {
    const found = await db.collection('ledger_sync').doc(docId).get()
    remote = (found.data && found.data.rows) || []
  } catch (error) {
    remote = []
  }
  const merged = merge(incoming, remote)
  try {
    await db.collection('ledger_sync').doc(docId).set({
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

function newer(a, b) {
  const at = Number(a.updatedAt) || 0
  const bt = Number(b.updatedAt) || 0
  if (at !== bt) return at > bt ? a : b
  const ad = String(a.deviceId || '')
  const bd = String(b.deviceId || '')
  if (ad !== bd) return ad > bd ? a : b
  return a.deleted ? a : b
}
