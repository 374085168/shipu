<template>
  <PageShell eyebrow="详情" :title="food ? food.name : '食物'" back :disclaimer="DISCLAIMER">
    <view v-if="loading" class="card"><wd-skeleton animation="gradient" :row-col="[{height:'48rpx'},1,1]" /></view>
    <view v-else-if="!food" class="card">
      <text class="h-title">没有这条记录</text>
      <text class="sub">可以回到查一查换一个名字。</text>
    </view>
    <view v-else>
      <view class="card">
        <BandMark :mg="shown.pur" :band="activeBand" />
        <text class="sub">{{ focusText }}</text>
        <text class="h-title" style="margin-top:12rpx">{{ blurb }}</text>
        <text class="cap source">{{ food.sourceLine || sourceLabel(food.src || 'sr', food.ps) }}</text>
      </view>
      <view class="card">
        <text class="cap">五轴对照</text>
        <RadarCanvas :values="radar" />
        <text class="cap">从能量、蛋白、脂肪、钠、嘌呤五个方向看这一份，相对常见一餐的上沿。</text>
      </view>
      <view v-if="!isDrink" class="card">
        <text class="cap">做法 · 左右滑动</text>
        <scroll-view scroll-x class="methods" :show-scrollbar="false" enable-flex>
          <view class="method-row">
            <view v-for="item in METHODS" :key="item" class="method" :class="{ on: method === item }" @click="method = item">{{ item }}</view>
          </view>
        </scroll-view>
        <view class="wrap" style="margin-top:16rpx">
          <view @click="peel = !peel"><wd-tag :plain="!peel" round>去皮</wd-tag></view>
          <view @click="dropBroth = !dropBroth"><wd-tag :plain="!dropBroth" round>弃汤</wd-tag></view>
          <view @click="skim = !skim"><wd-tag :plain="!skim" round>涮油</wd-tag></view>
        </view>
        <view class="wrap" style="margin-top:12rpx">
          <view @click="cooked = !cooked"><wd-tag :plain="!cooked" round type="primary">{{ cooked ? '熟重' : '生重' }}</wd-tag></view>
          <view @click="net = !net"><wd-tag :plain="!net" round type="primary">{{ net ? '纯肉净重' : '毛重含壳骨' }}</wd-tag></view>
        </view>
      </view>
      <view v-else class="card">
        <text class="h-title">甜度与小料</text>
        <view class="wrap" style="margin-top:12rpx">
          <view v-for="item in sweets" :key="item" @click="sweet = item"><wd-tag :plain="sweet !== item" round>{{ item }}</wd-tag></view>
        </view>
        <view class="between" style="margin-top:12rpx"><text>珍珠</text><wd-input-number v-model="pearl" :min="0" :max="3" /></view>
        <view class="between"><text>芝士奶盖</text><wd-input-number v-model="foam" :min="0" :max="2" /></view>
        <view class="between"><text>燕麦奶</text><wd-input-number v-model="oat" :min="0" :max="2" /></view>
        <view class="between"><text>厚椰乳</text><wd-input-number v-model="coconut" :min="0" :max="2" /></view>
        <text class="sub">当前甜度 {{ sweet }}，糖大约多 {{ drinkExtra.sug }} 克，热量大约多 {{ drinkExtra.kcal }} 千卡。</text>
      </view>
      <view class="card">
        <view class="between"><text class="h-title">{{ grams }} 克</text><text class="num-sm">{{ scaled.kcal }} 千卡</text></view>
        <slider :value="grams" min="0" max="2000" activeColor="#10B981" @changing="onSlide" @change="onSlide" />
        <view class="nut-grid">
          <view v-for="cell in cells" :key="cell.k" class="nut"><text class="cap">{{ cell.k }}</text><text class="num-sm">{{ cell.v }}</text></view>
        </view>
      </view>
      <view class="card">
        <text class="cap" @click="correct = true">数据有误？1 秒纠错</text>
      </view>
      <view class="dock">
        <wd-button block @click="save">记入今日饮食</wd-button>
      </view>
    </view>
    <wd-popup v-model="confirmHeavy" position="center">
      <view class="card"><text class="h-title">超过 1500 克了</text><text class="sub">确认这是一整锅，而不是一人份？</text>
        <wd-button size="small" @click="confirmHeavy = false">知道了</wd-button>
      </view>
    </wd-popup>
    <wd-popup v-model="correct" position="bottom" closable>
      <view class="card" style="margin:24rpx">
        <wd-input v-model="note" placeholder="哪里不对" @focus="kb(1)" @blur="kb(0)" />
        <wd-button size="small" custom-style="margin-top:12rpx" @click="sendFix">提交</wd-button>
        <text class="sub">{{ fixMsg }}</text>
      </view>
    </wd-popup>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import BandMark from '@/components/BandMark.vue'
import RadarCanvas from '@/components/RadarCanvas.vue'
import { DISCLAIMER, METHODS } from '@/config/product'
import { DEPLOY } from '@/config/deploy'
import menu from '@/data/cn-menu.json'
import cooking from '@/data/cooking.json'
import { asNutrients, sourceLabel, todayKey, type FoodRow } from '@/services/food'
import { loadFoodById } from '@/services/foodLoader'
import { dinerName, isDinerTitle } from '@/services/names'
import { scalePer100 } from '@/engines/portion'
import { addDrinkDelta, cookPortion, findFactor, sweetenerDelta, toppingDelta, type CookFactor, type DrinkDelta } from '@/engines/cook'
import { purineBand } from '@/engines/purine'
import { evaluateFoodBand, focusLabel, getPriorityMetrics } from '@/engines/goalEngine'
import { usePrefs } from '@/stores/prefs'
import { useLedger } from '@/stores/ledger'
import { tap } from '@/services/haptic'
import { track } from '@/services/analytics'
import { localSecCheck } from '@/services/security'

const ledger = useLedger()
const prefs = usePrefs()
const loading = ref(true)
const food = ref<FoodRow | null>(null)
const grams = ref(100)
const method = ref<(typeof METHODS)[number]>('生食')
const peel = ref(false)
const dropBroth = ref(false)
const skim = ref(false)
const cooked = ref(false)
const net = ref(true)
const sweet = ref('全糖')
const sweets = ['全糖', '七分', '五分', '三分', '无糖']
const pearl = ref(0)
const foam = ref(0)
const oat = ref(0)
const coconut = ref(0)
const confirmHeavy = ref(false)
const correct = ref(false)
const note = ref('')
const fixMsg = ref('')
let lastSlide = 0
const isDrink = computed(() => (food.value?.cat || '').includes('饮') || (food.value?.name || '').includes('茶') || (food.value?.name || '').includes('咖啡'))
const factor = computed(() => food.value ? findFactor(cooking as CookFactor[], food.value.cat, method.value) : null)
const weighed = computed(() => {
  if (!food.value) return null
  const raw = asNutrients(food.value)
  const gramsNow = net.value ? grams.value : Math.round(grams.value * 0.7)
  if (!factor.value || method.value === '生食') return scalePer100(raw, gramsNow)
  return cookPortion(raw, factor.value, gramsNow, cooked.value ? 'cooked' : 'raw')
})
const shown = computed(() => {
  if (!food.value) return { kcal: 0, p: 0, f: 0, c: 0, na: 0, fi: 0, k: 0, ca: 0, sat: 0, sug: 0, pur: null }
  const raw = asNutrients(food.value)
  if (!factor.value || method.value === '生食') return raw
  return cookPortion(raw, factor.value, 100, 'raw')
})
const drinkExtra = computed<DrinkDelta>(() => {
  let delta = sweetenerDelta(sweet.value)
  for (let i = 0; i < pearl.value; i += 1) delta = addDrinkDelta(delta, toppingDelta('珍珠'))
  for (let i = 0; i < foam.value; i += 1) delta = addDrinkDelta(delta, toppingDelta('芝士奶盖'))
  for (let i = 0; i < oat.value; i += 1) delta = addDrinkDelta(delta, toppingDelta('燕麦奶'))
  for (let i = 0; i < coconut.value; i += 1) delta = addDrinkDelta(delta, toppingDelta('厚椰乳'))
  return delta
})
const scaled = computed(() => {
  const portion = weighed.value || { kcal: 0, p: 0, f: 0, c: 0, na: 0, fi: 0, k: 0, ca: 0, sat: 0, sug: 0, pur: null }
  let kcal = portion.kcal + (isDrink.value ? drinkExtra.value.kcal : 0)
  let sug = portion.sug + (isDrink.value ? drinkExtra.value.sug : 0)
  let carbs = portion.c + (isDrink.value ? drinkExtra.value.c : 0)
  let na = portion.na
  let pur = portion.pur
  let fat = portion.f + (isDrink.value ? drinkExtra.value.f : 0)
  if (peel.value) kcal = Math.round(kcal * 0.97 * 10) / 10
  if (dropBroth.value) { na = Math.round(na * 0.7 * 10) / 10; if (pur != null) pur = Math.round(pur * 0.6 * 10) / 10 }
  if (skim.value) fat = Math.round(fat * 0.85 * 10) / 10
  return { ...portion, kcal, na, pur, f: fat, sug, c: carbs }
})
const activeBand = computed(() => evaluateFoodBand(shown.value, prefs.goals))
const focusText = computed(() => getPriorityMetrics(prefs.goals).map((key) => focusLabel(key, shown.value)).join(' · '))
const blurb = computed(() => {
  const band = purineBand(shown.value.pur)
  if (band === 'high') return '嘌呤对照偏高，适合少放一点，或把汤另外记。'
  if (band === 'mid') return '嘌呤对照适中，按实际克数记就好。'
  if (band === 'low') return '嘌呤对照较低，可以当这一餐的主要部分。'
  return '这条还没有可对照的嘌呤数字。'
})
const radar = computed(() => [
  Math.min(1, shown.value.kcal / 250),
  Math.min(1, shown.value.p / 25),
  Math.min(1, shown.value.f / 20),
  Math.min(1, shown.value.na / 500),
  Math.min(1, (shown.value.pur || 0) / 150),
])
const cells = computed(() => [
  ['能量', scaled.value.kcal], ['蛋白', scaled.value.p], ['脂肪', scaled.value.f], ['碳水', scaled.value.c],
  ['钠', scaled.value.na], ['纤维', scaled.value.fi], ['钾', scaled.value.k], ['钙', scaled.value.ca],
  ['饱和脂肪', scaled.value.sat], ['糖', scaled.value.sug], ['嘌呤', scaled.value.pur ?? '—'], ['做法', method.value],
].map(([k, v]) => ({ k, v })))
function onSlide(event: { detail: { value: number } }) {
  const now = Date.now()
  if (now - lastSlide < 20) return
  lastSlide = now
  grams.value = event.detail.value
  if (grams.value > 1500) confirmHeavy.value = true
  track('meal_logged', { g: grams.value })
}
function save() {
  if (!food.value) return
  tap()
  ledger.add({ day: todayKey(), meal: 'lunch', foodId: food.value.id, name: food.value.name, grams: grams.value, method: method.value, nutrients: { ...scaled.value, pur: scaled.value.pur }, note: isDrink.value ? sweet.value : '' })
  uni.showToast({ title: '已记入今日', icon: 'none' })
}
function sendFix() {
  const check = localSecCheck(note.value)
  fixMsg.value = check.ok ? '已收下，会和公开表再对一次。' : check.message
  if (check.ok) correct.value = false
}
function kb(n: number) { uni.$emit('keyboard', n) }
onShareAppMessage(() => ({
  title: food.value ? food.value.name : '这份食物的账',
  imageUrl: DEPLOY.SHARE_COVER_DINING,
  path: `/pkg-data-raw/food-detail?id=${encodeURIComponent(food.value?.id || '')}&inviter=${prefs.deviceId}`,
}))
onLoad(async (query) => {
  const id = String(query?.id || '')
  const cached = uni.getStorageSync('open-food') as FoodRow | ''
  const dish = (menu as unknown as FoodRow[]).find((item) => item.id === id)
  const raw = await loadFoodById(id)
  if (dish) {
    food.value = { ...dish, en: dish.en || '', cat: dish.cat || '菜肴', name: dish.short || dish.name }
  } else if (raw) {
    const preferred = cached && cached.id === id ? cached.name : ''
    food.value = { ...raw, name: isDinerTitle(preferred) ? preferred : dinerName(raw.en, raw.name) }
  } else if (cached && cached.id === id) {
    food.value = cached
  }
  loading.value = false
})
</script>

<style scoped>
.source { margin-top: 12rpx; }
.methods { width: 100%; height: 76rpx; margin-top: 12rpx; white-space: nowrap; }
.method-row { display: inline-flex; flex-wrap: nowrap; gap: 12rpx; height: 72rpx; }
.method { flex: none; height: 60rpx; line-height: 60rpx; padding: 0 22rpx; border-radius: 999rpx; background: #f3f7f5; color: #047857; font-size: 26rpx; }
.method.on { background: #10b981; color: #10261c; }
.nut-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12rpx; margin-top: 16rpx; }
.nut { background: #f5f7f6; border-radius: 16rpx; padding: 12rpx; }
.dock { position: sticky; bottom: 0; padding: 12rpx 32rpx 24rpx; background: linear-gradient(#f5f7f600, #f5f7f6 30%); }
</style>
