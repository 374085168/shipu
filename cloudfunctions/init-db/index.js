const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const COLLECTIONS = [
  'remote_config',
  'user_quotas',
  'orders',
  'invite_records',
  'pro_cloud_sync',
  'data_feedback',
  'search_misses',
]

const SEED = {
  enable_ads: false,
  enable_pay: false,
  vision_enabled: true,
  daily_vision_quota: 3,
  lucky_free_ad_limit: 2,
  vision_model: 'glm-4.6v-flash',
  vision_prompt_meal: '只返回 JSON 数组，不要 Markdown。每项含 name, est_grams, cooking_method, kcal_est, purine_est, protein_est, carbs_est, fat_est。name 是菜名或食材名。',
  vision_prompt_ingredient: '只返回 JSON 对象 {"is_valid":true,"product_name":"...","ingredients":["..."]}。看不清时 is_valid 为 false。',
  announcement: '',
  force_min_version: '',
  disclaimer_version: '2026-12',
}

exports.main = async () => {
  const db = cloud.database()
  const created = []
  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name)
      created.push(name)
    } catch (error) {
      created.push(name + ':exists')
    }
  }
  let seeded = false
  try {
    await db.collection('remote_config').doc('global').get()
  } catch (error) {
    await db.collection('remote_config').doc('global').set({ data: SEED })
    seeded = true
  }
  return { code: 'OK', collections: created, seeded }
}
