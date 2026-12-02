<template>
  <PageShell eyebrow="买菜卡" title="发给一起吃饭的人" back :disclaimer="DISCLAIMER">
    <view class="card">
      <text class="h-title">怎么称呼</text>
      <wd-input v-model="nick" placeholder="例如：给妈妈" @focus="kb(1)" @blur="kb(0)" />
      <text v-if="block" class="sub" style="color:#C2410C">{{ block }}</text>
    </view>
    <view class="poster-wrap">
      <canvas id="grocery" canvas-id="grocery" type="2d" class="poster" />
    </view>
    <view class="pad"><wd-button block @click="make">再画一张并准备发送</wd-button></view>
    <text class="sub" style="padding:0 32rpx">{{ msg }}</text>
  </PageShell>
</template>

<script setup lang="ts">
import { getCurrentInstance, onMounted, ref } from 'vue'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER, PRODUCT_SHORT, DESK_NAME } from '@/config/product'
import { localSecCheck } from '@/services/security'
import { track } from '@/services/analytics'

const nick = ref('给一起吃饭的人')
const block = ref('')
const msg = ref('')
const instance = getCurrentInstance()
const okList = ['番茄', '菠菜', '西兰花', '苹果', '鸡蛋', '米饭']
const careList = ['加工肉', '浓汤', '含糖饮料', '油炸小食']
function kb(n: number) { uni.$emit('keyboard', n) }
function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.fill()
}
function make() {
  const check = localSecCheck(nick.value)
  if (!check.ok) { block.value = check.message; return }
  block.value = ''
  msg.value = '正在校正方向并铺底。'
  const query = uni.createSelectorQuery().in(instance)
  query.select('#grocery').fields({ node: true, size: true }, () => {}).exec((res) => {
    const info = res?.[0] as { node?: HTMLCanvasElement; width?: number; height?: number } | undefined
    const canvas = info?.node
    if (!canvas || !canvas.getContext) { msg.value = `${nick.value}：放心买 ${okList.join('、')}。慎买 ${careList.join('、')}。`; return }
    const width = info?.width || 320
    const height = info?.height || 460
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = uni.getSystemInfoSync().pixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    round(ctx, 0, 0, width, height, 0, '#F4F7F5')
    ctx.fillStyle = '#047857'
    ctx.fillRect(0, 0, width, 118)
    ctx.fillStyle = 'rgba(255,255,255,0.82)'
    ctx.font = '13px sans-serif'
    ctx.fillText(PRODUCT_SHORT, 22, 36)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '600 26px sans-serif'
    ctx.fillText(nick.value.slice(0, 12), 22, 74)
    ctx.font = '13px sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.fillText('这一周的买菜对照', 22, 100)
    const colW = (width - 52) / 2
    const top = 142
    const colH = height - top - 78
    round(ctx, 16, top, colW, colH, 18, '#ECFDF5')
    round(ctx, 36 + colW, top, colW, colH, 18, '#FFF1F2')
    ctx.font = '600 16px sans-serif'
    ctx.fillStyle = '#047857'
    ctx.fillText('放心买', 30, top + 32)
    ctx.fillStyle = '#C2410C'
    ctx.fillText('慎买', 50 + colW, top + 32)
    ctx.font = '16px sans-serif'
    ctx.fillStyle = '#1C2B26'
    okList.forEach((item, index) => ctx.fillText(item, 30, top + 68 + index * 34))
    careList.forEach((item, index) => ctx.fillText(item, 50 + colW, top + 68 + index * 34))
    ctx.fillStyle = '#5E6E68'
    ctx.font = '12px sans-serif'
    ctx.fillText(DESK_NAME, 22, height - 36)
    ctx.font = '11px sans-serif'
    ctx.fillText('只供买菜对照，不是专业意见。', 22, height - 16)
    msg.value = '长图已画好。'
    track('share_card_sent')
  })
}
onMounted(() => setTimeout(make, 80))
</script>

<style scoped>
.poster-wrap { margin: 8rpx 32rpx 16rpx; border-radius: 28rpx; overflow: hidden; background: #fff; box-shadow: 0 8rpx 24rpx rgba(16, 38, 28, 0.06); }
.poster { width: 100%; height: 860rpx; display: block; background: #f4f7f5; }
</style>
