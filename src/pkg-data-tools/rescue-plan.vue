<template>
  <PageShell eyebrow="残局" title="吃超了也还能补" back :disclaimer="DISCLAIMER">
    <view class="card">
      <text class="h-title">先别责怪这一餐</text>
      <text class="sub">下面只是把记录往对照区间挪一挪：两道对冲、几杯水、一段很短的活动。</text>
    </view>
    <view v-if="loading" class="card"><wd-skeleton animation="gradient" :row-col="[1,1]" /></view>
    <view v-else>
      <view class="card">
        <text class="h-title">可以换上的两道</text>
        <view v-for="item in offsets" :key="item.id" class="offset">
          <view class="offset-copy">
            <text class="h-title">{{ item.name }}</text>
            <text class="sub">拿来对冲这一餐。每 100 克约 {{ Math.round(item.kcal) }} 千卡，钠 {{ Math.round(item.na) }} 毫克。</text>
          </view>
          <view class="offset-action">
            <wd-button size="small" @click="add(item)">入计划</wd-button>
          </view>
        </view>
      </view>
      <view class="card">
        <text class="h-title">补水 {{ planMl }} ml</text>
        <view v-if="!marks.length" class="sub">这一餐的水和钠还在对照区间里。</view>
        <view v-for="(mark, index) in marks" :key="mark.at" class="between" @click="toggleMark(index)">
          <text class="h-title">{{ checked[index] ? '已喝' : '待喝' }} {{ mark.ml }} ml</text>
          <text class="sub">{{ mark.label }} · {{ mark.at }}</text>
        </view>
      </view>
      <view class="card">
        <text class="h-title">按 {{ weight }} kg 估算的活动</text>
        <view v-for="move in moves" :key="move.id" class="list-row" @click="chosen = move.id">
          <view class="between"><text class="h-title">{{ move.title }}</text><text class="num-sm">{{ move.minutes }} 分钟</text></view>
          <text class="sub">大约 {{ mets(move.minutes) }} 千卡活动量 · {{ move.detail }}</text>
        </view>
      </view>
      <view class="pad"><wd-button block plain @click="sub">订阅残局喝水提醒</wd-button></view>
      <text class="sub" style="padding:0 32rpx">{{ subMsg }}</text>
    </view>
  </PageShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER } from '@/config/product'
import rescue from './data/rescue.json'
import featured from '@/data/featured.json'
import { useLedger } from '@/stores/ledger'
import { usePrefs } from '@/stores/prefs'
import { todayKey } from '@/services/food'
import { track } from '@/services/analytics'
import { calcDailyQuota } from '@/engines/goalEngine'
import { detectImbalances, rescueQuota, waterPlan } from '@/engines/rescue'
import { sumNutrients } from '@/engines/portion'
import { DEPLOY } from '@/config/deploy'
import type { Nutrients } from '@/engines/types'

interface Offset { id: string; name: string; why: string; type: string; kcal: number; p: number; f: number; c: number; na: number; fi?: number; k?: number; ca?: number; sat?: number; sug?: number; pur: number }
interface Move { id: string; title: string; minutes: number; detail: string; type: string }
const ledger = useLedger()
const prefs = usePrefs()
const loading = ref(true)
const chosen = ref('')
const subMsg = ref('')
const weight = ref(60)
const offsets = ref<Offset[]>([])
const moves = ref<Move[]>([])
const planMl = ref(0)
const marks = ref<Array<{ ml: number; at: string; label: string }>>([])
const checked = ref<boolean[]>([])
function mets(minutes: number) {
  return Math.round(3.5 * weight.value * (minutes / 60))
}
function add(item: Offset) {
  const nutrients: Nutrients = { kcal: item.kcal, p: item.p, f: item.f, c: item.c, na: item.na, fi: item.fi || 0, k: item.k || 0, ca: item.ca || 0, sat: item.sat || 0, sug: item.sug || 0, pur: item.pur }
  ledger.add({ day: todayKey(), meal: 'snack', foodId: item.id, name: item.name, grams: 100, method: '生食', nutrients, note: '' })
  uni.showToast({ title: '已放入计划', icon: 'none' })
}
function toggleMark(index: number) {
  const mark = marks.value[index]
  if (!mark) return
  const day = todayKey()
  const saved = uni.getStorageSync('water-' + day) || { plain: 0, tea: 0, sweet: 0 }
  checked.value[index] = !checked.value[index]
  saved.plain = Math.max(0, (saved.plain || 0) + (checked.value[index] ? mark.ml : -mark.ml))
  uni.setStorageSync('water-' + day, saved)
}
function sub() {
  const id = DEPLOY.SUBSCRIBE_TPL_WATER
  if (!id || typeof uni.requestSubscribeMessage !== 'function') {
    subMsg.value = '喝水提醒已记在这台手机上。'
    return
  }
  uni.requestSubscribeMessage({ tmplIds: [id] })
  subMsg.value = '已向微信申请喝水提醒。'
}
onShow(() => {
  prefs.hydrate()
  ledger.hydrate()
  weight.value = prefs.family.weight
  const day = todayKey()
  const rows = ledger.forDay(day)
  const totals = sumNutrients(rows.map((row) => row.nutrients))
  const quota = calcDailyQuota(prefs.family)
  const hits = detectImbalances({
    items: rows.length,
    totals,
    vegetableGrams: 300,
    drinkGrams: 0,
  }, rescueQuota(quota))
  const kind = hits[0]?.id || 'sodium_high'
  const file = rescue as { offsets: Offset[]; moves: Move[] }
  const swaps = (featured as unknown as Offset[]).filter((row) => row.kcal < 80 && (row.na || 0) < 100).slice(0, 2)
  offsets.value = swaps.map((row) => ({ ...row, why: '', type: kind, na: row.na || 0 }))
  moves.value = file.moves.filter((row) => row.type === kind).slice(0, 3)
  if (!moves.value.length) moves.value = file.moves.slice(0, 3)
  const overPurine = Math.max(0, (totals.pur || 0) - quota.pur)
  const overSodium = Math.max(0, totals.na - quota.na)
  const plan = waterPlan(overPurine, overSodium, prefs.family.weight)
  planMl.value = plan.ml
  marks.value = plan.marks
  checked.value = plan.marks.map(() => false)
  loading.value = false
  track('rescue_opened')
})
</script>

<style scoped>
.offset { display: flex; align-items: flex-start; gap: 16rpx; padding: 18rpx 0; border-bottom: 1rpx solid #e4eeea; }
.offset:last-child { border-bottom: 0; }
.offset-copy { flex: 1; min-width: 0; }
.offset-action { flex: none; padding-top: 4rpx; }
</style>
