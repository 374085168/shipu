<template>
  <PageShell eyebrow="复盘" title="这几天的曲线" back :disclaimer="DISCLAIMER">
    <view class="wrap" style="padding:0 32rpx 12rpx">
      <view v-for="item in ranges" :key="item" @click="range = item"><wd-tag :plain="range !== item" round type="primary">{{ item }} 天</wd-tag></view>
    </view>
    <view v-if="!points.length" class="card empty">
      <view class="sketch" />
      <text class="h-title">还没有足够的天数</text>
      <text class="sub">记上三天之后，这里会画出 7、30、90 天的曲线。</text>
      <wd-button size="small" custom-style="margin-top:16rpx" @click="goHome">回到今日记一笔</wd-button>
    </view>
    <view v-else class="card">
      <canvas id="trend" canvas-id="trend" type="2d" class="chart" />
      <text class="sub">绿线是能量，浅线是对照上沿。高峰多出现在 {{ peak }}。</text>
    </view>
    <view class="card">
      <text class="h-title">常一起出现的食物</text>
      <view v-for="item in tops" :key="item" class="list-row"><text class="h-title">{{ item }}</text></view>
      <view v-if="!tops.length" class="sub">还看不出稳定的组合。</view>
    </view>
    <view class="pad"><wd-button plain @click="exportCsv">导出 CSV</wd-button></view>
    <text class="sub" style="padding:0 32rpx">{{ exportMsg }}</text>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, ref, watch } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER } from '@/config/product'
import { useLedger } from '@/stores/ledger'
import { writeTextFile } from '@/services/fsCache'

const ledger = useLedger()
const range = ref(7)
const ranges = [7, 30, 90]
const exportMsg = ref('')
const instance = getCurrentInstance()
const points = computed(() => {
  const map = new Map<string, number>()
  ledger.active.forEach((item) => map.set(item.day, (map.get(item.day) || 0) + item.nutrients.kcal))
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-range.value)
})
const peak = computed(() => [...points.value].sort((a, b) => b[1] - a[1])[0]?.[0] || '还没有')
const tops = computed(() => {
  const names = new Map<string, number>()
  ledger.active.forEach((item) => names.set(item.name, (names.get(item.name) || 0) + 1))
  return [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name)
})
function paint() {
  if (!points.value.length) return
  const query = uni.createSelectorQuery().in(instance)
  query.select('#trend').fields({ node: true, size: true }, () => {}).exec((res) => {
    const info = res?.[0] as { node?: HTMLCanvasElement; width?: number; height?: number } | undefined
    const canvas = info?.node
    if (!canvas || !canvas.getContext) return
    const width = info?.width || 320
    const height = info?.height || 180
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = uni.getSystemInfoSync().pixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, width, height)
    const max = Math.max(800, ...points.value.map(([, kcal]) => kcal))
    const left = 28
    const right = width - 16
    const top = 28
    const bottom = height - 28
    ctx.strokeStyle = '#FECACA'
    ctx.setLineDash?.([4, 4])
    ctx.beginPath()
    ctx.moveTo(left, top + 8)
    ctx.lineTo(right, top + 8)
    ctx.stroke()
    ctx.setLineDash?.([])
    const xy = points.value.map(([, kcal], index) => {
      const x = points.value.length === 1 ? (left + right) / 2 : left + (index * (right - left)) / (points.value.length - 1)
      const y = bottom - (kcal / max) * (bottom - top)
      return { x, y }
    })
    ctx.beginPath()
    xy.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y)
      else ctx.lineTo(point.x, point.y)
    })
    ctx.lineTo(xy[xy.length - 1].x, bottom)
    ctx.lineTo(xy[0].x, bottom)
    ctx.closePath()
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)'
    ctx.fill()
    ctx.beginPath()
    ctx.strokeStyle = '#10B981'
    ctx.lineWidth = 2.5
    xy.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y)
      else ctx.lineTo(point.x, point.y)
    })
    ctx.stroke()
    ctx.fillStyle = '#047857'
    xy.forEach((point) => {
      ctx.beginPath()
      ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.fillStyle = '#5E6E68'
    ctx.font = '11px sans-serif'
    ctx.fillText(points.value[0][0].slice(5), left, height - 8)
    ctx.fillText(points.value[points.value.length - 1][0].slice(5), right - 36, height - 8)
  })
}
function goHome() { uni.switchTab({ url: '/pages/home' }) }
function exportCsv() {
  const lines = ['day,kcal', ...points.value.map(([day, kcal]) => `${day},${Math.round(kcal)}`)]
  const csv = lines.join('\n')
  const filePath = writeTextFile(`ledger-${Date.now()}.csv`, csv)
  const share = uni.shareFileMessage as undefined | ((opt: { filePath: string; success?: () => void; fail?: () => void }) => void)
  if (filePath && typeof share === 'function') {
    share({
      filePath,
      success() { exportMsg.value = '已准备好 CSV 文件。' },
      fail() {
        uni.setClipboardData({ data: csv })
        exportMsg.value = '已复制到剪贴板。'
      },
    })
    return
  }
  uni.setClipboardData({ data: csv })
  exportMsg.value = filePath ? '文件已写在本机，并复制到剪贴板。' : '已复制到剪贴板。'
}
onShow(() => { ledger.hydrate(); setTimeout(paint, 80) })
watch(range, () => setTimeout(paint, 40))
watch(points, () => setTimeout(paint, 40))
</script>

<style scoped>
.chart { width: 100%; height: 360rpx; display: block; }
.empty { display: flex; flex-direction: column; align-items: flex-start; }
.sketch { width: 100%; height: 120rpx; border-radius: 20rpx; margin-bottom: 16rpx; background:
  linear-gradient(#10b981, #10b981) 12% 70% / 18% 3rpx no-repeat,
  linear-gradient(#d1fae5, #d1fae5) 38% 48% / 18% 3rpx no-repeat,
  linear-gradient(#10b981, #10b981) 64% 30% / 18% 3rpx no-repeat,
  #f5f7f6; }
</style>
