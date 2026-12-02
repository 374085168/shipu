<template>
  <PageShell eyebrow="记录" title="这一天的账" tab="/pages/home" :disclaimer="DISCLAIMER">
    <view v-if="tip" class="card">
      <view class="between">
        <text class="sub">点右上角胶囊，可以把小程序留在「我的小程序」里。这个提示只出现一次。</text>
        <text class="cap" @click="tip = false">关闭</text>
      </view>
    </view>
    <view class="card">
      <view class="between">
        <view @click="calendar = !calendar">
          <text class="h-title">{{ day }}</text>
          <text class="cap"> 展开近 7 天</text>
        </view>
        <view class="wrap">
          <view v-for="profile in prefs.profiles" :key="profile.id" @click="prefs.setActive(profile.id)">
            <wd-tag :plain="prefs.activeProfile !== profile.id" round type="primary">{{ profile.name }}</wd-tag>
          </view>
        </view>
      </view>
      <view v-if="calendar" class="wrap" style="margin-top:16rpx">
        <view v-for="item in week" :key="item" @click="day = item">
          <wd-tag :plain="day !== item" round>{{ item.slice(5) }}</wd-tag>
        </view>
      </view>
      <view style="margin-top:16rpx">
        <SegmentedControl :model-value="prefs.mode" :options="modes" @update:model-value="setMode" />
      </view>
    </view>

    <view v-if="loading" class="card">
      <wd-skeleton animation="gradient" :row-col="[{ height: '120rpx', type: 'circle' }, 1, 1]" />
    </view>
    <view v-else-if="failed" class="card">
      <text class="h-title">今天的记录没有读出来</text>
      <wd-button size="small" @click="boot">再试一次</wd-button>
    </view>
    <view v-else class="card">
      <view class="hero">
        <view class="hero-copy">
          <text class="cap">{{ primaryLabel }}</text>
          <text class="num">{{ primaryValue }}</text>
          <text class="unit">已吃 {{ eatenText }} / 目标 {{ targetText }}</text>
        </view>
        <view class="hero-ring">
          <RingCanvas :value="primaryValue" :total="primaryIsPurine ? purineTarget : energyTarget" cid="home-ring" :center="String(Math.max(0, (primaryIsPurine ? purineTarget : energyTarget) - primaryValue))" sub="还可" />
        </view>
      </view>
      <view v-for="bar in auxBars" :key="bar.label" style="margin-top:14rpx">
        <view class="between"><text class="sub">{{ bar.label }}</text><text class="num-sm">{{ bar.text }}</text></view>
        <view class="track"><view class="fill" :style="{ width: bar.pct + '%' }" /></view>
      </view>
      <view v-if="hot" class="rescue-bar" @click="openRescue">
        <Icon name="activity" tone="clay" :size="16" />
        <text>有一项超过对照的 85%，去看残局补救</text>
      </view>
    </view>

    <view class="card">
      <text class="h-title">喝了什么</text>
      <view class="wrap" style="margin-top:12rpx">
        <text class="pill water" @click="drink('plain')">白水 +200</text>
        <text class="pill tea" @click="drink('tea')">无糖茶 +200</text>
        <text class="pill sweet" @click="drink('sweet')">含糖或酒精</text>
      </view>
      <view class="between" style="margin-top:10rpx">
        <text class="sub">有效饮水 {{ waterMl }} / {{ waterTarget }} ml</text>
        <text class="cap" @click="waterTip = !waterTip">ⓘ</text>
      </view>
      <text v-if="waterTip" class="sub">白水按全部记入，无糖茶按九成，含糖和酒不记入。</text>
      <text v-if="waterHint" class="sub" style="color:#C2410C">{{ waterHint }}</text>
    </view>

    <view class="card">
      <view class="between">
        <text class="h-title">下一餐吃什么</text>
        <text class="cap" @click="remindLunch">午餐前提醒我</text>
        <text class="cap" @click="shuffle">换一批</text>
      </view>
      <SegmentedControl :model-value="mealTab" :options="mealOptions" @update:model-value="setMeal" />
      <view v-for="idea in ideas" :key="idea.id" class="idea">
        <view class="mark">食</view>
        <view class="idea-copy" @click="openMeal(idea)">
          <text class="h-title">{{ idea.title }}</text>
          <text class="kcal">{{ idea.kcal }} 千卡 · {{ idea.tags.join(' ') }}</text>
        </view>
        <text class="tint" @click.stop="planMeal(idea)">加入计划</text>
        <text class="tint" @click.stop="saveMeal(idea)">存为我的常吃套餐</text>
      </view>
      <text class="cap" @click="replayCombo">一键复刻常吃套餐</text>
    </view>

    <view class="card">
      <view class="between">
        <text class="h-title">今日记录</text>
        <text class="cap" @click="copyYesterday">复制昨日早餐</text>
      </view>
      <view v-if="!rows.length" class="sub" style="margin-top:12rpx">还没有记下食物。可以从查一查开始，或拍一拍。</view>
      <wd-swipe-action v-for="item in rows" :key="item.id">
        <view class="list-row">
          <text class="h-title">{{ item.name }}</text>
          <text class="sub">{{ mealLabel(item.meal) }} · {{ item.grams }} 克 · {{ item.nutrients.kcal }} 千卡</text>
          <text class="cap" @click="saveCombo(item)">存为常吃</text>
        </view>
        <template #right>
          <view class="hit row" style="background:#E11D48;color:#fff;padding:0 24rpx" @click="remove(item.id)"><text>移出</text></view>
        </template>
      </wd-swipe-action>
    </view>
    <view v-if="undo" class="snack" @click="restore"><text>已移出，3 秒内可撤销</text></view>
    <view v-if="showBanner" class="card"><text class="sub">底部内容位。审核关闭时这里的高度为 0。</text></view>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShareAppMessage, onShow } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import RingCanvas from '@/components/RingCanvas.vue'
import Icon from '@/components/Icon.vue'
import { DISCLAIMER } from '@/config/product'
import SegmentedControl from '@/components/SegmentedControl.vue'
import { recommendMeals, type MealSet } from '@/engines/mealRecommender'
import { calcDailyQuota } from '@/engines/goalEngine'
import { DEPLOY } from '@/config/deploy'
import { claimInvite } from '@/services/sync'
import { usePrefs } from '@/stores/prefs'
import { useLedger, type LedgerItem } from '@/stores/ledger'
import { shiftDay, todayKey } from '@/services/food'
import { sumNutrients } from '@/engines/portion'
import { dailyPurine } from '@/engines/purine'
import { loadRemote } from '@/services/quota'
import { tap } from '@/services/haptic'
import { track } from '@/services/analytics'
import featured from '@/data/featured.json'
import type { FoodRow } from '@/services/food'
import { asNutrients } from '@/services/food'

const prefs = usePrefs()
const ledger = useLedger()
const day = ref(todayKey())
const calendar = ref(false)
const loading = ref(true)
const failed = ref(false)
const tip = ref(false)
const mealTab = ref<'out' | 'cook'>('cook')
const waterTip = ref(false)
const mealOptions = [{ id: 'out', label: '外卖易点' }, { id: 'cook', label: '15分钟自煮' }]
const offset = ref(0)
const undo = ref<LedgerItem | null>(null)
const water = ref({ plain: 0, tea: 0, sweet: 0 })
const waterHint = ref('')
let undoTimer = 0
const modes = [
  { id: 'daily' as const, label: '日常' },
  { id: 'strict' as const, label: '严控排雷' },
  { id: 'feast' as const, label: '放纵聚餐' },
]
const pool = featured as FoodRow[]
const week = computed(() => Array.from({ length: 7 }, (_, i) => shiftDay(day.value, i - 6)))
const rows = computed(() => ledger.forDay(day.value))
const totals = computed(() => sumNutrients(rows.value.map((row) => row.nutrients)))
const purine = computed(() => dailyPurine(rows.value.map((row) => row.nutrients)))
const quota = computed(() => calcDailyQuota(prefs.family))
const primaryIsPurine = computed(() => (prefs.goals[0] || '').includes('嘌呤'))
const primaryValue = computed(() => primaryIsPurine.value ? purine.value.mg : Math.round(totals.value.kcal))
const primaryUnit = computed(() => primaryIsPurine.value ? '毫克嘌呤' : '千卡')
const primaryLabel = computed(() => prefs.goals[0] || '能量记录')
const energyTarget = computed(() => quota.value.kcal)
const purineTarget = computed(() => quota.value.pur)
const proteinTarget = computed(() => Math.max(1, Math.round(quota.value.p)))
const waterTarget = 1600
const primaryRatio = computed(() => {
  const cap = primaryIsPurine.value ? purineTarget.value : energyTarget.value
  return Math.min(1, primaryValue.value / cap)
})
const waterMl = computed(() => Math.round(water.value.plain + water.value.tea * 0.9))
const eatenText = computed(() => primaryIsPurine.value ? `${primaryValue.value} 毫克` : primaryValue.value.toLocaleString('zh-CN'))
const targetText = computed(() => primaryIsPurine.value ? `${purineTarget.value} 毫克` : `${energyTarget.value.toLocaleString('zh-CN')} 千卡`)
const auxBars = computed(() => [
  { label: '蛋白质', text: `${Math.round(totals.value.p)} / ${proteinTarget.value} g`, pct: Math.min(100, totals.value.p / proteinTarget.value * 100) },
  { label: '有效饮水', text: `${waterMl.value} / ${waterTarget} ml`, pct: Math.min(100, waterMl.value / waterTarget * 100) },
])
const hot = computed(() => primaryRatio.value > 0.85 || totals.value.na > 2000 * 0.85)
const ideas = computed(() => {
  const scene = mealTab.value === 'out' ? 'takeout' : 'home_cook'
  const skipped = uni.getStorageSync('recent-mains') || []
  const since = shiftDay(day.value, -2)
  const eaten = ledger.items.filter((row) => !row.deleted && row.day >= since && row.day <= day.value).map((row) => row.foodId)
  const recent = [...eaten, ...(Array.isArray(skipped) ? skipped : [])]
  return recommendMeals(totals.value, quota.value, prefs.family, recent, [], scene).sets
})
const showBanner = computed(() => loadRemote().enable_ads)
let stay = false

function mealLabel(id: string) {
  return { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }[id] || id
}
function setMode(id: string) {
  tap()
  prefs.mode = id as 'daily' | 'strict' | 'feast'
  prefs.persist()
}
function setMeal(id: string) { mealTab.value = id as 'out' | 'cook' }
function openMeal(idea: MealSet) {
  tap()
  uni.setStorageSync('open-food', { id: idea.id, name: idea.title, kcal: idea.kcal, p: 12, f: 8, c: 20, na: 180, fi: 2, k: 200, ca: 40, sat: 2, sug: 3, pur: 40, ps: 'ratio', src: 'rollup', cat: '中式家常', en: '' })
  uni.navigateTo({ url: `/pkg-data-raw/food-detail?id=${encodeURIComponent(idea.id)}` })
}
function planMeal(idea: MealSet) {
  tap()
  idea.parts.forEach((part) => ledger.add({
    day: day.value, meal: 'lunch', foodId: idea.id, name: part.name, grams: 100,
    method: '即食', nutrients: { kcal: part.kcal, p: 8, f: 4, c: 12, na: 120, fi: 1, k: 80, ca: 20, sat: 1, sug: 2, pur: 20 }, note: '',
  }))
  track('meal_logged')
}
function drink(kind: 'plain' | 'tea' | 'sweet') {
  tap()
  const saved = uni.getStorageSync('water-' + day.value) || { plain: 0, tea: 0, sweet: 0 }
  saved[kind] = (saved[kind] || 0) + 200
  uni.setStorageSync('water-' + day.value, saved)
  water.value = saved
  waterHint.value = kind === 'sweet' ? '含糖或酒精不计入有效饮水，可以再补一杯白水。' : ''
}
function shuffle() {
  tap()
  track('ad_reward_request')
  const shown = ideas.value.map((idea) => idea.parts[0]?.id).filter(Boolean)
  const prev = uni.getStorageSync('recent-mains') || []
  const next = [...shown, ...(Array.isArray(prev) ? prev : [])]
  uni.setStorageSync('recent-mains', next.length >= 3 ? [] : next)
  offset.value += 1
}
function openFood(idea: FoodRow) {
  tap()
  uni.setStorageSync('open-food', idea)
  uni.navigateTo({ url: `/pkg-data-raw/food-detail?id=${encodeURIComponent(idea.id)}` })
}
function plan(idea: FoodRow) {
  tap()
  ledger.add({
    day: day.value, meal: 'lunch', foodId: idea.id, name: idea.name, grams: 100,
    method: '生食', nutrients: asNutrients(idea), note: '',
  })
  track('meal_logged')
}
function copyYesterday() {
  tap()
  const prev = ledger.forDay(shiftDay(day.value, -1)).filter((row) => row.meal === 'breakfast')
  prev.forEach((row) => ledger.add({ ...row, day: day.value }))
}
function saveMeal(idea: MealSet) {
  const list = uni.getStorageSync('combos') || []
  list.unshift({ name: idea.title, parts: idea.parts, kcal: idea.kcal })
  uni.setStorageSync('combos', list.slice(0, 12))
  uni.showToast({ title: '已存为常吃套餐', icon: 'none' })
}
function replayCombo() {
  const list = uni.getStorageSync('combos') || []
  const combo = list[0]
  if (!combo) {
    uni.showToast({ title: '还没有常吃套餐', icon: 'none' })
    return
  }
  const parts = Array.isArray(combo.parts) && combo.parts.length ? combo.parts : [combo]
  parts.forEach((part: { name: string; kcal?: number; id?: string }) => ledger.add({
    day: day.value, meal: 'lunch', foodId: part.id || 'combo', name: part.name, grams: 100,
    method: '即食', nutrients: { kcal: part.kcal || combo.kcal || 0, p: 8, f: 4, c: 12, na: 120, fi: 1, k: 80, ca: 20, sat: 1, sug: 2, pur: 20 }, note: '',
  }))
  uni.showToast({ title: '已复刻到今天', icon: 'none' })
}
function remindLunch() {
  const id = DEPLOY.SUBSCRIBE_TPL_LUNCH
  if (!id || typeof uni.requestSubscribeMessage !== 'function') {
    uni.showToast({ title: '午餐前提醒已记下', icon: 'none' })
    return
  }
  uni.requestSubscribeMessage({ tmplIds: [id] })
}
function saveCombo(item: LedgerItem) {
  const list = uni.getStorageSync('combos') || []
  list.unshift({ name: item.name, grams: item.grams, nutrients: item.nutrients, foodId: item.foodId })
  uni.setStorageSync('combos', list.slice(0, 12))
  uni.showToast({ title: '已存为常吃', icon: 'none' })
}
function remove(id: string) {
  const row = rows.value.find((item) => item.id === id)
  if (!row) return
  undo.value = { ...row, deleted: false }
  ledger.remove(id)
  clearTimeout(undoTimer)
  undoTimer = setTimeout(() => { undo.value = null }, 3000) as unknown as number
}
function restore() {
  if (!undo.value) return
  ledger.add({ ...undo.value, day: day.value })
  undo.value = null
}
function openRescue() {
  tap()
  track('rescue_opened')
  uni.navigateTo({ url: '/pkg-data-tools/rescue-plan' })
}
function boot() {
  loading.value = true
  failed.value = false
  try {
    ledger.hydrate()
    prefs.hydrate()
    water.value = uni.getStorageSync('water-' + day.value) || { plain: 0, tea: 0, sweet: 0 }
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onShareAppMessage(() => ({
  title: '今天的饮食账，点开就能记',
  imageUrl: DEPLOY.SHARE_COVER_DINING,
  path: `/pages/home?inviter=${prefs.deviceId}`,
}))
onLoad((query) => {
  stay = query?.stay === '1' || query?.stay === 1 || query?.scan === '1' || query?.large === '1'
  if (query?.large === '1') prefs.setLarge(true)
  if (query?.scan === '1') setTimeout(() => uni.$emit('open-scan'), 400)
  const inviter = query?.inviter || query?.inviter_hash
  if (inviter) {
    uni.setStorageSync('inviter-hash', String(inviter))
    claimInvite(String(inviter))
  }
})
function rollover() {
  const today = todayKey()
  const last = String(uni.getStorageSync('last-active-day') || '')
  if (last && last !== today) {
    uni.setStorageSync('archive-' + last, ledger.forDay(last))
    day.value = today
    water.value = { plain: 0, tea: 0, sweet: 0 }
  }
  uni.setStorageSync('last-active-day', today)
}
onShow(() => {
  rollover()
  boot()
  prefs.launchCount += 1
  if (prefs.launchCount === 2 && !prefs.addTipShown) {
    tip.value = true
    prefs.addTipShown = true
  }
  prefs.persist()
  if (!stay && !prefs.onboarded && !prefs.skipped) {
    uni.navigateTo({ url: '/pkg-pro/onboarding' })
  }
})
</script>

<style scoped>
.hero { display: flex; align-items: center; gap: 20rpx; }
.hero-copy { flex: 1; min-width: 0; }
.hero-copy .num { margin-top: 4rpx; }
.unit { display: block; margin-top: 8rpx; color: #5e6e68; font-size: var(--fs-sub); line-height: 1.3; }
.hero-ring { width: 120rpx; height: 120rpx; flex: none; }
.hero-ring :deep(.ring-canvas) { width: 120rpx; height: 120rpx; }
.card { margin-bottom: 8rpx; padding: 16rpx 22rpx; }
.idea { display: flex; align-items: flex-start; gap: 16rpx; padding: 10rpx 0; border-bottom: 1rpx solid #e4eeea; }
.mark { width: 64rpx; height: 64rpx; border-radius: 18rpx; background: #e7f6ef; color: #047857; display: flex; align-items: center; justify-content: center; flex: none; font-size: 24rpx; }
.tint { flex: none; background: #ecfdf5; color: #047857; border-radius: 999rpx; padding: 10rpx 16rpx; font-size: 24rpx; }
.idea:last-child { border-bottom: 0; }
.idea-copy { flex: 1; min-width: 0; }
.kcal { display: block; margin-top: 6rpx; white-space: nowrap; color: #5e6e68; font-size: var(--fs-sub); font-variant-numeric: tabular-nums; }
.pill { display: inline-flex; align-items: center; padding: 12rpx 22rpx; border-radius: 999rpx; font-size: 26rpx; font-weight: 600; }
.pill.water { background: #eff6ff; color: #2563eb; }
.pill.tea { background: #ecfdf5; color: #059669; }
.pill.sweet { background: #fff1f2; color: #e11d48; }
.track { height: 10rpx; background: #e7f0ec; border-radius: 999rpx; overflow: hidden; margin-top: 8rpx; }
.fill { height: 100%; background: #10b981; }
.rescue-bar { margin-top: 16rpx; display: flex; gap: 8rpx; align-items: center; color: #c2410c; font-size: 26rpx; }
.snack { position: fixed; left: 32rpx; right: 32rpx; bottom: 200rpx; background: #1c2b26; color: #fff; border-radius: 20rpx; padding: 20rpx 24rpx; z-index: 40; }
</style>
