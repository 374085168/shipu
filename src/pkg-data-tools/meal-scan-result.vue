<template>
  <PageShell eyebrow="识餐" title="对一下再入账" back :disclaimer="DISCLAIMER">
    <view class="card">
      <view class="plate">
        <view class="dish-plate">
          <view class="rice" />
          <view class="broccoli" />
          <view class="tomato-slice" />
          <view class="egg-strip" />
        </view>
      </view>
      <text class="sub">{{ mode === 'video' ? '已从 3 秒里抽出最多 3 帧。画面只留在这一页。' : '缩略图只画在这一页，不上传留存。' }}</text>
    </view>
    <view v-if="loading" class="card"><wd-skeleton animation="gradient" :row-col="[1,1]" /></view>
    <view v-else-if="failed" class="card">
      <text class="h-title">这次没有认出食物</text>
      <text class="sub">次数已退回。可以重拍，或改用搜索。</text>
      <wd-button size="small" @click="boot">再试一次</wd-button>
    </view>
    <view v-else>
      <view v-for="(item, index) in items" :key="index" class="card">
        <text class="h-title">{{ item.name }}</text>
        <view class="swap" @click="swap(index)">不是这道菜？秒换</view>
        <text class="portion">{{ item.grams }} 克 · {{ portionKcal(item) }} 千卡</text>
        <slider :value="item.grams" min="20" max="500" activeColor="#10B981" @change="item.grams = $event.detail.value" />
      </view>
      <view class="pad"><wd-button block @click="saveAll">全部记入今日</wd-button></view>
    </view>
  </PageShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER } from '@/config/product'
import featured from '@/data/featured.json'
import { asNutrients, todayKey, type FoodRow } from '@/services/food'
import { scalePer100 } from '@/engines/portion'
import { useLedger } from '@/stores/ledger'
import { track } from '@/services/analytics'

const ledger = useLedger()
const loading = ref(true)
const failed = ref(false)
const mode = ref('photo')
const pool = featured as FoodRow[]
const items = ref(pool.slice(0, 3).map((food) => ({ name: food.name, grams: 150, kcal: food.kcal, id: food.id, food })))
function portionKcal(item: { grams: number; kcal: number }) {
  return Math.round(item.grams / 100 * item.kcal)
}
function swap(index: number) {
  const next = pool[(index + 3) % pool.length]
  if (!next) return
  items.value[index] = { name: next.name, grams: items.value[index].grams, kcal: next.kcal, id: next.id, food: next }
}
function saveAll() {
  items.value.forEach((item) => {
    const nutrients = scalePer100(asNutrients(item.food), item.grams)
    ledger.add({ day: todayKey(), meal: 'dinner', foodId: item.id, name: item.name, grams: item.grams, method: '即食', nutrients, note: '' })
  })
  track('meal_logged', { n: items.value.length })
  uni.showToast({ title: '已全部入账', icon: 'none' })
}
function kb(n: number) { uni.$emit('keyboard', n) }
function boot() { loading.value = true; failed.value = !items.value.length; loading.value = false }
onLoad((query) => { mode.value = String(query?.mode || 'photo'); boot() })
</script>

<style scoped>
.plate { height: 300rpx; border-radius: 28rpx; background: radial-gradient(circle at 50% 42%, #f7fbf8, #e4f2ea); display: flex; align-items: center; justify-content: center; margin-bottom: 16rpx; }
.dish-plate { width: 228rpx; height: 228rpx; border-radius: 50%; background: #fff; box-shadow: 0 0 0 14rpx #f4f7f2, 0 10rpx 24rpx rgba(16, 38, 28, 0.08); position: relative; }
.rice { position: absolute; left: 46rpx; top: 58rpx; width: 136rpx; height: 112rpx; border-radius: 60% 48% 55% 50%; background: radial-gradient(circle at 35% 30%, #fffdf8, #f0e6cf 72%); }
.broccoli { position: absolute; left: 36rpx; top: 36rpx; width: 72rpx; height: 72rpx; border-radius: 50%; background: radial-gradient(circle at 30% 30%, #6ee7b7, #047857 70%); box-shadow: 28rpx 8rpx 0 #059669, 12rpx 30rpx 0 #10b981; }
.tomato-slice { position: absolute; right: 34rpx; top: 48rpx; width: 70rpx; height: 70rpx; border-radius: 50%; background: radial-gradient(circle at 40% 40%, #fb7185, #e11d48 68%); box-shadow: inset 0 0 0 8rpx rgba(255,255,255,.35); }
.egg-strip { position: absolute; left: 58rpx; bottom: 40rpx; width: 112rpx; height: 36rpx; border-radius: 18rpx; background: linear-gradient(90deg, #fde68a, #fbbf24); transform: rotate(-8deg); }
.swap { display: inline-flex; margin-top: 14rpx; padding: 10rpx 18rpx; border-radius: 999rpx; background: #ecfdf5; color: #047857; font-size: 24rpx; font-weight: 600; }
.portion { display: block; margin-top: 12rpx; color: #5e6e68; font-size: 26rpx; font-variant-numeric: tabular-nums; }
</style>
