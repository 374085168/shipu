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
          <view v-for="profile in prefs.profiles" :key="profile.id" @click="prefs.activeProfile = profile.id; prefs.persist()">
            <wd-tag :plain="prefs.activeProfile !== profile.id" round type="primary">{{ profile.name }}</wd-tag>
          </view>
        </view>
      </view>
      <view v-if="calendar" class="wrap" style="margin-top:16rpx">
        <view v-for="item in week" :key="item" @click="day = item">
          <wd-tag :plain="day !== item" round>{{ item.slice(5) }}</wd-tag>
        </view>
      </view>
      <view class="wrap" style="margin-top:16rpx">
        <view v-for="item in modes" :key="item.id" @click="setMode(item.id)">
          <wd-tag :plain="prefs.mode !== item.id" round type="primary">{{ item.label }}</wd-tag>
        </view>
        <view @click="prefs.setLarge(!prefs.largeText)">
          <wd-tag :plain="!prefs.largeText" round>大字 {{ prefs.largeText ? '开' : '关' }}</wd-tag>
        </view>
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
          <text class="unit">{{ primaryUnit }}</text>
        </view>
        <view class="hero-ring">
          <RingCanvas :value="primaryRatio * 2000" :total="2000" cid="home-ring" />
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
        <wd-button size="small" @click="drink('plain')">白水 +200</wd-button>
        <wd-button size="small" plain @click="drink('tea')">无糖茶 +200</wd-button>
        <wd-button size="small" plain @click="drink('sweet')">含糖或酒精</wd-button>
      </view>
      <text class="sub" style="display:block;margin-top:10rpx">有效饮水 {{ waterMl }} ml。白水按 100% 记，无糖茶按 90%，含糖和酒精不计入。</text>
      <text v-if="waterHint" class="sub" style="color:#C2410C">{{ waterHint }}</text>
    </view>

    <view class="card">
      <view class="between">
        <text class="h-title">下一餐吃什么</text>
        <text class="cap" @click="shuffle">换一批</text>
      </view>
      <view class="wrap" style="margin:12rpx 0">
        <view @click="mealTab = 'out'"><wd-tag :plain="mealTab !== 'out'" round type="primary">外食</wd-tag></view>
        <view @click="mealTab = 'cook'"><wd-tag :plain="mealTab !== 'cook'" round type="primary">15 分钟自煮</wd-tag></view>
      </view>
      <view v-if="!ideas.length" class="sub">这一批是空的。</view>
      <view v-for="idea in ideas" :key="idea.id" class="idea">
        <view class="idea-copy" @click="openFood(idea)">
          <text class="h-title">{{ idea.name }}</text>
          <text class="kcal">{{ Math.round(idea.kcal) }} 千卡 / 100 克</text>
        </view>
        <wd-button size="small" plain @click.stop="plan(idea)">加入计划</wd-button>
      </view>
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
import { onLoad, onShow } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import RingCanvas from '@/components/RingCanvas.vue'
import Icon from '@/components/Icon.vue'
import { DISCLAIMER } from '@/config/product'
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
const primaryIsPurine = computed(() => prefs.goals[0] === '低嘌呤饮食参考')
const primaryValue = computed(() => primaryIsPurine.value ? purine.value.mg : Math.round(totals.value.kcal))
const primaryUnit = computed(() => primaryIsPurine.value ? '毫克嘌呤' : '千卡')
const primaryLabel = computed(() => prefs.goals[0] || '能量记录')
const primaryRatio = computed(() => {
  const cap = primaryIsPurine.value ? 400 : 2000
  return Math.min(1, primaryValue.value / cap)
})
const waterMl = computed(() => Math.round(water.value.plain + water.value.tea * 0.9))
const auxBars = computed(() => [
  { label: '蛋白质', text: `${totals.value.p} g`, pct: Math.min(100, totals.value.p / 80 * 100) },
  { label: '有效饮水', text: `${waterMl.value} ml`, pct: Math.min(100, waterMl.value / 1600 * 100) },
])
const hot = computed(() => primaryRatio.value > 0.85 || totals.value.na > 2000 * 0.85)
const ideas = computed(() => pool.slice(offset.value, offset.value + 2))
const showBanner = computed(() => loadRemote().enable_ads)
let stay = false

function mealLabel(id: string) {
  return { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }[id] || id
}
function setMode(id: 'daily' | 'strict' | 'feast') {
  tap()
  prefs.mode = id
  prefs.persist()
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
  offset.value = (offset.value + 2) % Math.max(2, pool.length)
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
onLoad((query) => {
  stay = query?.stay === '1' || query?.stay === 1 || query?.scan === '1' || query?.large === '1'
  if (query?.large === '1') prefs.setLarge(true)
  if (query?.scan === '1') setTimeout(() => uni.$emit('open-scan'), 400)
})
onShow(() => {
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
.idea:last-child { border-bottom: 0; }
.idea-copy { flex: 1; min-width: 0; }
.kcal { display: block; margin-top: 6rpx; white-space: nowrap; color: #5e6e68; font-size: var(--fs-sub); font-variant-numeric: tabular-nums; }
.track { height: 10rpx; background: #e7f0ec; border-radius: 999rpx; overflow: hidden; margin-top: 8rpx; }
.fill { height: 100%; background: #10b981; }
.rescue-bar { margin-top: 16rpx; display: flex; gap: 8rpx; align-items: center; color: #c2410c; font-size: 26rpx; }
.snack { position: fixed; left: 32rpx; right: 32rpx; bottom: 200rpx; background: #1c2b26; color: #fff; border-radius: 20rpx; padding: 20rpx 24rpx; z-index: 40; }
</style>
