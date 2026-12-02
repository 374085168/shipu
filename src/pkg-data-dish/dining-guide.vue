<template>
  <PageShell eyebrow="排雷" title="今晚饭局" back :disclaimer="DISCLAIMER">
    <view class="wrap" style="padding: 0 32rpx 12rpx">
      <view @click="tab = 'scene'"><wd-tag :plain="tab !== 'scene'" round type="primary">聚餐场景</wd-tag></view>
      <view @click="tab = 'chain'"><wd-tag :plain="tab !== 'chain'" round type="primary">TOP 连锁</wd-tag></view>
    </view>
    <view class="card" @click="copyNote">
      <text class="h-title">点这里复制低负备注</text>
      <text class="sub">{{ note }}</text>
      <text class="cap">按常见配料克数，参考公开食物成分表折算，不是门店复测。</text>
    </view>
    <scroll-view scroll-x class="chips" :show-scrollbar="false" enable-flex>
      <view class="chip-row">
        <view v-for="item in side" :key="item" class="chip" :class="{ on: sideNow === item }" @click="pick(item)">{{ item }}</view>
      </view>
    </scroll-view>
    <view class="card">
      <text class="h-title">蘸料和汤底</text>
      <view class="wrap" style="margin-top:12rpx">
        <view v-for="sauce in sauces" :key="sauce.name" @click="toggleSauce(sauce)">
          <text class="sauce" :class="{ on: pickedSauces.includes(sauce.name) }">{{ sauce.name }} +{{ sauce.kcal }}</text>
        </view>
      </view>
      <text class="sub">已加 {{ sauceKcal }} 千卡，会记进今晚的账。</text>
    </view>
    <view class="card dishes">
      <text class="cap">{{ sideNow }} · {{ list.length }} 道</text>
      <view v-if="!list.length" class="sub">这一栏是空的。</view>
      <view v-for="item in list" :key="item.id" class="dish">
        <view class="dish-copy" @click="open(item)">
          <text class="h-title">{{ item.short || item.name }}</text>
          <text class="kcal">{{ item.brand ? item.brand + ' · ' : '' }}{{ Math.round(item.kcal) }} 千卡 / 100 克</text>
        </view>
        <text class="plus" @click="add(item)">+</text>
      </view>
    </view>
    <view class="clear" />
    <view class="cart" @click="goCart">
      <text>今晚饭局 {{ cart.length }} 道</text>
    </view>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER } from '@/config/product'
import dishFile from './data/dishes.json'
import skuFile from './data/skus.json'
import { tap } from '@/services/haptic'
import { track } from '@/services/analytics'
import type { FoodRow } from '@/services/food'

interface Dish extends FoodRow {
  cuisine?: string
  short?: string
}
const dishes = [...(dishFile as unknown as Dish[]), ...(skuFile as unknown as Dish[])]
const tab = ref<'scene' | 'chain'>('scene')
const cuisines = ['家常', '川味', '粤味', '湘味', '鲁味', '苏味', '浙味', '闽味', '徽味', '京味', '东北', '西北', '云贵', '火锅', '烧烤', '面食', '粥粉', '日式', '韩式', '东南亚', '西式', '甜品', '快餐', '咖啡', '茶饮', '便利', '点心']
const chainOrder = ['麦当劳', '肯德基', '瑞幸', '星巴克', '喜茶', '霸王茶姬', '古茗', '茶百道', '奈雪', '蜜雪冰城', '吉野家', '海底捞', '老乡鸡', '萨莉亚', '赛百味', '全家', '7-11', '罗森', '盒马', '山姆']
const sideNow = ref('家常')
const note = '少油少汤，酱分开，主食换一半粗粮。'
const sauces = [
  { name: '麻酱1勺', kcal: 90, na: 180 },
  { name: '香油碟', kcal: 120, na: 40 },
  { name: '干碟', kcal: 30, na: 220 },
  { name: '红油锅底', kcal: 140, na: 360 },
  { name: '清汤锅底', kcal: 20, na: 280 },
  { name: '沙拉酱1包', kcal: 80, na: 150 },
]
const pickedSauces = ref<string[]>([])
const sauceKcal = computed(() => sauces.filter((row) => pickedSauces.value.includes(row.name)).reduce((sum, row) => sum + row.kcal, 0))
function toggleSauce(sauce: { name: string; kcal: number; na: number }) {
  tap()
  pickedSauces.value = pickedSauces.value.includes(sauce.name)
    ? pickedSauces.value.filter((name) => name !== sauce.name)
    : [...pickedSauces.value, sauce.name]
}
const cart = ref<FoodRow[]>(uni.getStorageSync('banquet-cart') || [])
const side = computed(() => tab.value === 'scene'
  ? cuisines.filter((name) => dishes.some((row) => row.cuisine === name && !row.brand))
  : chainOrder)
watch(tab, (value) => { sideNow.value = value === 'scene' ? '家常' : chainOrder[0] })
function pick(item: string) {
  tap()
  sideNow.value = item
}
onLoad((query) => {
  if (query?.panel === 'chain') {
    tab.value = 'chain'
    sideNow.value = chainOrder[0]
  }
})
const FAMILIAR = ['番茄炒蛋', '青椒肉丝', '麻婆豆腐', '鱼香茄子', '红烧肉', '宫保鸡丁', '蒜蓉西兰花']
const list = computed(() => {
  if (tab.value === 'chain') return dishes.filter((row) => row.brand === sideNow.value)
  const rows = dishes.filter((row) => row.cuisine === sideNow.value && !row.brand)
  if (sideNow.value !== '家常') return rows
  const tops = FAMILIAR.map((name) => dishes.find((row) => row.name === name)).filter((row): row is Dish => !!row)
    .map((row) => ({ ...row, brand: '' }))
  const seen = new Set(tops.map((row) => row.name))
  return [...tops, ...rows.filter((row) => !seen.has(row.name))]
})
function copyNote() {
  uni.setClipboardData({ data: note })
}
function add(item: FoodRow) {
  tap()
  cart.value = [...cart.value, item].slice(0, 12)
  uni.setStorageSync('banquet-cart', cart.value)
}
function open(item: FoodRow) {
  uni.setStorageSync('open-food', item)
  uni.navigateTo({ url: `/pkg-data-raw/food-detail?id=${encodeURIComponent(item.id)}` })
}
function goCart() {
  tap()
  track('share_card_sent')
  uni.navigateTo({ url: '/pkg-data-dish/group-order-card' })
}
</script>

<style scoped>
.chips { width: 100%; height: 88rpx; white-space: nowrap; }
.chip-row { display: inline-flex; align-items: center; gap: 12rpx; height: 80rpx; padding: 0 32rpx; }
.chip { flex: none; height: 64rpx; line-height: 64rpx; padding: 0 24rpx; border-radius: 999rpx; background: #fff; color: #1c2b26; font-size: 26rpx; }
.chip.on { background: #10b981; color: #10261c; font-weight: 600; }
.sauce { display: inline-flex; padding: 8rpx 16rpx; border-radius: 999rpx; background: #f3f7f5; color: #1c2b26; font-size: 24rpx; }
.sauce.on { background: #fff1f2; color: #c2410c; }
.dishes { padding-top: 20rpx; }
.dishes .cap { margin-bottom: 4rpx; }
.dish { display: flex; align-items: flex-start; gap: 12rpx; padding: 18rpx 0; border-bottom: 1rpx solid #e4eeea; }
.dish:last-child { border-bottom: 0; }
.dish-copy { flex: 1; min-width: 0; }
.kcal { display: block; margin-top: 6rpx; color: #5e6e68; font-size: 24rpx; white-space: nowrap; }
.plus { width: 56rpx; height: 56rpx; border-radius: 50%; background: #ecfdf5; color: #047857; text-align: center; line-height: 56rpx; font-size: 36rpx; flex: none; }
.clear { height: 180rpx; }
.cart { position: fixed; left: 32rpx; right: 32rpx; bottom: calc(24rpx + env(safe-area-inset-bottom)); background: #1c2b26; color: #fff; border-radius: 999rpx; text-align: center; padding: 22rpx; z-index: 25; }
</style>
