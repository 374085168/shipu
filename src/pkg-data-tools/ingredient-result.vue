<template>
  <PageShell eyebrow="配料" title="黑话扫雷" back :disclaimer="DISCLAIMER">
    <view class="card">
      <text class="h-title">{{ mode === 'barcode' ? (barcode ? `条码 ${barcode}` : '扫一个 69 开头的条码') : '综合看下来' }}</text>
      <wd-button v-if="mode === 'barcode'" size="small" plain custom-style="margin-top:12rpx" @click="scan">扫条码</wd-button>
      <text class="sub">{{ verdict }}</text>
    </view>
    <view v-if="loading" class="card"><wd-skeleton animation="gradient" :row-col="[1,1,1]" /></view>
    <view v-else-if="failed" class="card">
      <text class="h-title">名录没有打开</text>
      <wd-button size="small" @click="boot">再试一次</wd-button>
    </view>
    <view v-else>
      <view v-for="hit in danger" :key="hit.id" class="card danger">
        <text class="h-title">{{ hit.name }}</text>
        <text class="sub">{{ plain(hit) }}</text>
      </view>
      <view class="card">
        <text class="cap">其余配料</text>
        <view class="wrap" style="margin-top:12rpx">
          <wd-tag v-for="hit in rest" :key="hit.id" round plain>{{ hit.name }}</wd-tag>
        </view>
        <text class="sub" style="display:block;margin-top:12rpx">想少一点甜味时，可以找没有糖浆、用原味奶底的版本。</text>
      </view>
      <view class="pad">
        <wd-input v-model="label" placeholder="贴一段配料" @focus="kb(1)" @blur="kb(0)" />
        <wd-button size="small" custom-style="margin-top:12rpx" @click="parse">重新对照</wd-button>
      </view>
    </view>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER } from '@/config/product'
import additives from './data/additives.json'
import barcodes from './data/barcodes.json'
import { parseAdditives, type AdditiveEntry, type AdditiveHit } from '@/engines/additive'
import { usePrefs } from '@/stores/prefs'
import { recognizeBarcode } from '@/services/vision'
import { MOCK_MODE } from '@/config/runtime'

const prefs = usePrefs()
const loading = ref(true)
const failed = ref(false)
const mode = ref('label')
const barcode = ref('')
const label = ref('水、果葡糖浆、柠檬酸钠、二氧化硫')
const dict = ref<AdditiveEntry[]>([])
const hits = ref<AdditiveHit[]>([])
const danger = computed(() => hits.value.filter((hit) => /糖|硫|钠/.test(hit.name + hit.func)).slice(0, 3))
const rest = computed(() => hits.value.filter((hit) => !danger.value.includes(hit)))
const scanNote = ref('')
const verdict = computed(() => scanNote.value || (danger.value.length ? `有 ${danger.value.length} 项和当前目标更相关，已放在前面。` : '这段里没有特别扎眼的名字。'))
function plain(hit: AdditiveHit) {
  if (hit.name.includes('糖')) return '这是甜味来源，不是杯子里看得见的糖块。'
  if (hit.name.includes('硫')) return '常用来保持颜色，敏感的人会单独留意。'
  return hit.func || '工艺用途见名录，不等于安全结论。'
}
function parse() { hits.value = parseAdditives(label.value, dict.value, prefs.goals) }
function kb(n: number) { uni.$emit('keyboard', n) }
function scan() {
  uni.scanCode({
    scanType: ['barCode'],
    async success(res) {
      barcode.value = String(res.result || '')
      const hit = (barcodes as Array<{ barcode: string; name: string; ingredients?: string }>).find((row) => row.barcode === barcode.value)
      if (hit) {
        scanNote.value = `条码 ${barcode.value} 对照到 ${hit.name}。`
        if (hit.ingredients) label.value = hit.ingredients
        parse()
        return
      }
      if (!MOCK_MODE) {
        const remote = await recognizeBarcode(barcode.value)
        if (remote.product_name || remote.ingredients_text) {
          scanNote.value = `条码 ${barcode.value} 对照到 ${remote.product_name || '公开记录'}。`
          if (remote.ingredients_text) label.value = remote.ingredients_text
          parse()
          return
        }
      }
      scanNote.value = `条码 ${barcode.value} 还没进本地表，可以改拍背面配料。`
    },
    fail() { scanNote.value = '没有扫到条码，可以改拍背面配料。' },
  })
}
function boot() {
  loading.value = true
  try {
    dict.value = additives as AdditiveEntry[]
    failed.value = !dict.value.length
    parse()
  } catch { failed.value = true } finally { loading.value = false }
}
onLoad((query) => { mode.value = String(query?.mode || 'label'); boot() })
</script>

<style scoped>
.danger { background: #fff1f2; }
</style>
