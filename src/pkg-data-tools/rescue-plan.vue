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
        <text class="h-title">补水节点</text>
        <text class="sub">现在一杯白水，两小时后再一杯，睡前只小口。</text>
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
function mets(minutes: number) {
  return Math.round(3.5 * weight.value * (minutes / 60))
}
function add(item: Offset) {
  const nutrients: Nutrients = { kcal: item.kcal, p: item.p, f: item.f, c: item.c, na: item.na, fi: item.fi || 0, k: item.k || 0, ca: item.ca || 0, sat: item.sat || 0, sug: item.sug || 0, pur: item.pur }
  ledger.add({ day: todayKey(), meal: 'snack', foodId: item.id, name: item.name, grams: 100, method: '生食', nutrients, note: '' })
  uni.showToast({ title: '已放入计划', icon: 'none' })
}
function sub() { subMsg.value = '演示环境已记下提醒意向。真机上会调用订阅消息。' }
onShow(() => {
  prefs.hydrate()
  weight.value = prefs.weight
  const file = rescue as { offsets: Offset[]; moves: Move[] }
  const swaps = (featured as unknown as Offset[]).filter((row) => row.kcal < 80 && (row.na || 0) < 100).slice(0, 2)
  offsets.value = swaps.map((row) => ({ ...row, why: '', type: 'sodium_high', na: row.na || 0 }))
  moves.value = file.moves.filter((row) => row.type === 'sodium_high').slice(0, 3)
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
