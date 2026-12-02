<template>
  <PageShell eyebrow="食材库" title="从库里找" tab="/pages/search" :disclaimer="DISCLAIMER">
    <view class="pad">
      <wd-search v-model="q" placeholder="番茄或西红柿，也可拼音首字母" hide-cancel light @search="run" @change="run" @focus="kb(1)" @blur="kb(0)" />
    </view>
    <view class="card">
      <text class="h-title">顺手记一组</text>
      <view class="wrap" style="margin-top:12rpx">
        <text class="scene" @click="logScene('豆浆+油条+肉包')">豆浆油条肉包</text>
        <text class="scene" @click="logScene('啤酒+烤串+小龙虾')">啤酒烤串小龙虾</text>
        <text class="scene" @click="logScene('三明治+美式')">三明治美式</text>
      </view>
    </view>
    <view class="grid-2">
      <view class="shortcut" @click="go('/pkg-data-dish/dining-guide')">
        <Icon name="store" tone="sage" :size="20" />
        <text class="h-title" style="display:block;margin-top:10rpx">聚餐与连锁排雷</text>
        <text class="sub">115 个品牌和饭局清单</text>
      </view>
      <view class="shortcut" @click="go('/pkg-data-tools/ingredient-result')">
        <Icon name="flask-conical" tone="sage" :size="20" />
        <text class="h-title" style="display:block;margin-top:10rpx">配料表黑话</text>
        <text class="sub">把名字翻成日常说法</text>
      </view>
    </view>
    <view class="card">
      <text class="cap">14 类</text>
      <view class="wrap" style="margin-top:12rpx">
        <view v-for="cat in CATS" :key="cat" @click="catNow = catNow === cat ? '' : cat">
          <wd-tag :plain="catNow !== cat" round>{{ cat }}</wd-tag>
        </view>
      </view>
      <view class="wrap" style="margin-top:12rpx">
        <view v-for="band in bands" :key="band.id" @click="bandNow = bandNow === band.id ? '' : band.id">
          <wd-tag :plain="bandNow !== band.id" round type="primary">{{ band.label }}</wd-tag>
        </view>
      </view>
    </view>
    <view v-if="loading" class="card"><wd-skeleton animation="gradient" :row-col="[1,1,1,1]" /></view>
    <view v-else-if="failed" class="card">
      <text class="h-title">索引没有载入</text>
      <wd-button size="small" @click="boot">再试一次</wd-button>
    </view>
    <view v-else-if="q && !shown.length" class="card">
      <text class="h-title">没有正好对上的</text>
      <text class="sub">相近的三条：</text>
      <view v-for="hit in misses" :key="hit.id" class="list-row" @click="open(hit)"><text class="h-title">{{ hit.name }}</text></view>
      <wd-input v-model="customName" placeholder="自己记一个名字" @focus="kb(1)" @blur="kb(0)" />
      <view class="wrap" style="margin-top:12rpx">
        <wd-button size="small" @click="saveCustom">记入今日</wd-button>
        <wd-button size="small" plain @click="wish">提交心愿菜名</wd-button>
      </view>
      <text v-if="wishMsg" class="sub">{{ wishMsg }}</text>
    </view>
    <view v-else class="card">
      <view v-for="hit in shown" :key="hit.id + hit.name" class="food-row" @click="open(hit)">
        <view class="food-copy">
          <text class="h-title">{{ hit.name }}</text>
          <text class="kcal">{{ hit.kcal }} 千卡 / 100 克</text>
        </view>
        <BandMark :mg="hit.pur || null" />
      </view>
    </view>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import Icon from '@/components/Icon.vue'
import BandMark from '@/components/BandMark.vue'
import { CATS, DISCLAIMER } from '@/config/product'
import indexJson from '@/data/search-index.json'
import { nearMisses, searchFoods, type SearchHit } from '@/engines/search'
import { tap } from '@/services/haptic'
import { track } from '@/services/analytics'
import { localSecCheck } from '@/services/security'
import { useLedger } from '@/stores/ledger'
import { todayKey } from '@/services/food'

type Row = [string, string, string, number, number]
const raw = indexJson as Row[]
const all = computed<SearchHit[]>(() => raw.map((row) => ({
  id: row[0].startsWith('sr:') || row[0].startsWith('cn-') ? row[0] : `sr:${row[0]}`,
  name: row[1],
  py: row[2],
  kcal: row[3],
  pur: row[4],
})))
const q = ref('')
const catNow = ref('')
const bandNow = ref('')
const loading = ref(true)
const failed = ref(false)
const customName = ref('')
const wishMsg = ref('')
const ledger = useLedger()
const bands = [
  { id: 'low', label: '较低' },
  { id: 'mid', label: '适中' },
  { id: 'high', label: '偏高' },
]
const CAT_HINT: Record<string, RegExp> = {
  '牛肉及制品': /牛/,
  '猪肉及制品': /猪|火腿/,
  '羊及野味': /羊/,
  '禽肉及制品': /鸡|鸭/,
  '鱼虾蟹贝': /鱼|虾|蟹|贝|鱿/,
  '蔬菜及制品': /菜|瓜|茄|椒|菇|萝卜|洋葱|芹菜|西兰花|菠菜|生菜|土豆|红薯|南瓜|黄瓜/,
  '水果及果汁': /果|蕉|莓|梨|桃|橙|柠|苹|芒|葡|樱|荔|柚|西瓜/,
  '谷物及意面': /米|面|麦|馒头|吐司|粥|饺/,
  '烘焙食品': /面包|蛋糕|饼干|挞|蛋挞/,
  '豆类及制品': /豆|腐/,
  '坚果及种子': /花生|坚果/,
  '油脂类': /油|黄油/,
  '饮料': /茶|咖啡|奶昔|可乐|柠檬水|拿铁|美式|摩卡/,
  '乳类及蛋制品': /奶|蛋|酪|芝士/,
}
const filtered = computed(() => all.value.filter((hit) => {
  const hint = CAT_HINT[catNow.value]
  if (hint && !hint.test(hit.name)) return false
  if (bandNow.value === 'low' && hit.pur >= 50) return false
  if (bandNow.value === 'mid' && (hit.pur < 50 || hit.pur > 150)) return false
  if (bandNow.value === 'high' && hit.pur <= 150) return false
  return true
}))
const FAMILIAR = ['番茄炒蛋', '青椒肉丝', '麻婆豆腐', '鱼香茄子', '红烧肉', '宫保鸡丁', '蒜蓉西兰花']
function familiarRank(name: string) {
  const exact = FAMILIAR.indexOf(name)
  if (exact >= 0) return exact
  if (name.startsWith('清炒') || name.startsWith('少盐') || name.startsWith('少油') || name.startsWith('饭桌')) return 90
  return 40
}
const shown = computed(() => {
  if (q.value.trim()) return searchFoods(filtered.value, q.value, 30)
  const ranked = [...filtered.value].sort((a, b) => familiarRank(a.name) - familiarRank(b.name))
  const seen = new Set<string>()
  const picked: SearchHit[] = []
  for (const hit of ranked) {
    if (seen.has(hit.name)) continue
    seen.add(hit.name)
    picked.push(hit)
    if (picked.length >= 7) break
  }
  return picked
})
const misses = computed(() => nearMisses(filtered.value, q.value))

function run() {
  track('food_search', { len: q.value.trim().length })
  if (q.value.trim() && !shown.value.length) track('search_empty')
}
function open(hit: SearchHit) {
  tap()
  uni.setStorageSync('open-food', { id: hit.id, name: hit.name, short: hit.name, kcal: hit.kcal, pur: hit.pur, p: 0, f: 0, c: 0, na: 0, fi: 0, k: 0, ca: 0, sat: 0, sug: 0, ps: 'ratio', src: hit.id.startsWith('cn-') ? 'rollup' : 'sr', cat: '食材', en: '' })
  uni.navigateTo({ url: `/pkg-data-raw/food-detail?id=${encodeURIComponent(hit.id)}` })
}
function go(url: string) { tap(); uni.navigateTo({ url }) }
function logScene(name: string) {
  tap()
  name.split('+').forEach((part) => ledger.add({ day: todayKey(), meal: 'snack', foodId: 'scene', name: part, grams: 100, method: '即食', nutrients: { kcal: 180, p: 6, f: 7, c: 20, na: 220, fi: 1, k: 80, ca: 20, sat: 2, sug: 4, pur: 30 }, note: '' }))
  uni.showToast({ title: '已整组入账', icon: 'none' })
}
function saveCustom() {
  const check = localSecCheck(customName.value)
  if (!check.ok) { wishMsg.value = check.message; return }
  ledger.add({ day: todayKey(), meal: 'snack', foodId: 'custom', name: customName.value || '未命名', grams: 100, method: '即食', nutrients: { kcal: 0, p: 0, f: 0, c: 0, na: 0, fi: 0, k: 0, ca: 0, sat: 0, sug: 0, pur: null }, note: '' })
  wishMsg.value = '已记入今天，数值待你以后补。'
}
function wish() {
  const check = localSecCheck(customName.value || q.value)
  wishMsg.value = check.ok ? '心愿已留在本机，联网后会再做内容安全校验。' : check.message
}
function kb(n: number) { uni.$emit('keyboard', n) }
function boot() {
  loading.value = true
  try { failed.value = !all.value.length } catch { failed.value = true } finally { loading.value = false }
}
onShow(() => boot())
</script>

<style scoped>
.card { margin-bottom: 10rpx; padding: 16rpx 20rpx; }
.food-row { display: flex; align-items: flex-start; gap: 16rpx; padding: 14rpx 0; border-bottom: 1rpx solid #e4eeea; }
.food-row:last-child { border-bottom: 0; }
.food-copy { flex: 1; min-width: 0; }
.kcal { display: block; margin-top: 6rpx; white-space: nowrap; color: #5e6e68; font-size: var(--fs-sub); font-variant-numeric: tabular-nums; }
.scene { background: #ecfdf5; color: #047857; border-radius: 999rpx; padding: 10rpx 16rpx; font-size: 24rpx; }
</style>
