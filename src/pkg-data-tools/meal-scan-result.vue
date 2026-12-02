<template>
  <PageShell eyebrow="识餐" title="对一下再入账" back :disclaimer="DISCLAIMER">
    <view class="card">
      <view class="plate">
        <image v-if="photoPath" class="photo" :src="photoPath" mode="aspectFill" />
        <view v-else class="dish-plate">
          <text class="sub">还没有照片</text>
        </view>
      </view>
      <view class="wrap" style="margin-top:12rpx">
        <view v-for="item in meals" :key="item.id" @click="meal = item.id">
          <wd-tag :plain="meal !== item.id" round type="primary">{{ item.label }}</wd-tag>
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
import { DISCLAIMER, MEALS } from '@/config/product'
import { MOCK_MODE } from '@/config/runtime'
import featured from '@/data/featured.json'
import { asNutrients, todayKey, type FoodRow } from '@/services/food'
import { pickAndCompressImage, pickTableFrames } from '@/services/media'
import { recognizeImage } from '@/services/vision'
import { scalePer100 } from '@/engines/portion'
import { useLedger } from '@/stores/ledger'
import { track } from '@/services/analytics'
import type { MealId } from '@/config/product'

const ledger = useLedger()
const loading = ref(true)
const failed = ref(false)
const mode = ref('photo')
const photoPath = ref('')
const meal = ref<MealId>('lunch')
const meals = MEALS
const pool = featured as FoodRow[]
const items = ref<{ name: string; grams: number; kcal: number; id: string; food: FoodRow }[]>([])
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
    ledger.add({ day: todayKey(), meal: meal.value, foodId: item.id, name: item.name, grams: item.grams, method: '即食', nutrients, note: '' })
  })
  track('meal_logged', { n: items.value.length })
  uni.showToast({ title: '已全部入账', icon: 'none' })
}
function kb(n: number) { uni.$emit('keyboard', n) }
function placeholder() {
  if (!MOCK_MODE) return
  items.value = pool.slice(0, 3).map((food) => ({ name: food.name, grams: 150, kcal: food.kcal, id: food.id, food }))
}
async function boot() {
  loading.value = true
  failed.value = false
  try {
    const picked = mode.value === 'video'
      ? await pickTableFrames(['camera', 'album'])
      : await pickAndCompressImage(['camera', 'album'])
    photoPath.value = picked.path
    if (MOCK_MODE || !picked.dataUrl) {
      placeholder()
      failed.value = !items.value.length
      return
    }
    const result = await recognizeImage(picked.dataUrl, 'meal')
    if (result.refunded || !result.hits.length) {
      failed.value = true
      items.value = []
      return
    }
    items.value = result.hits.map((hit, index) => {
      const food = pool.find((row) => row.name === hit.name) || pool[index % pool.length]
      return { name: hit.name, grams: hit.grams || 150, kcal: hit.kcal || food.kcal, id: hit.foodId || food.id, food }
    })
  } catch {
    if (MOCK_MODE && !photoPath.value) placeholder()
    failed.value = !items.value.length
  } finally {
    loading.value = false
  }
}
onLoad((query) => { mode.value = String(query?.mode || 'photo'); boot() })
</script>

<style scoped>
.plate { height: 300rpx; border-radius: 28rpx; background: #e7f3ec; display: flex; align-items: center; justify-content: center; margin-bottom: 16rpx; overflow: hidden; }
.photo { width: 100%; height: 300rpx; }
.dish-plate { width: 228rpx; height: 228rpx; border-radius: 28rpx; background: #fff; display: flex; align-items: center; justify-content: center; }
.swap { display: inline-flex; margin-top: 14rpx; padding: 10rpx 18rpx; border-radius: 999rpx; background: #ecfdf5; color: #047857; font-size: 24rpx; font-weight: 600; }
.portion { display: block; margin-top: 12rpx; color: #5e6e68; font-size: 26rpx; font-variant-numeric: tabular-nums; }
</style>
