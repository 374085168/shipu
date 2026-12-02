<template>
  <PageShell eyebrow="饭局卡" title="整桌一起看" back :disclaimer="DISCLAIMER">
    <view v-if="!cart.length" class="card empty">
      <view class="mark" />
      <text class="h-title">今晚还没有点菜</text>
      <text class="sub">从聚餐清单加几道，这里会生成一张可以转发的长图。</text>
      <wd-button size="small" custom-style="margin-top:16rpx" @click="goDining">去排雷页加点菜</wd-button>
    </view>
    <view v-else>
      <view class="poster-wrap">
        <canvas id="poster" canvas-id="poster" type="2d" class="poster" />
      </view>
      <view class="card">
        <text class="cap">人均大约</text>
        <text class="num">{{ per }}</text>
        <text class="unit">千卡 · {{ people }} 人</text>
        <view class="between" style="margin-top:16rpx">
          <wd-button size="small" plain @click="people = Math.max(1, people - 1); draw()">少一人</wd-button>
          <wd-button size="small" plain @click="people += 1; draw()">多一人</wd-button>
        </view>
      </view>
      <view class="card">
        <text class="h-title">涮菜可以先青菜和菌菇，肉片放后面</text>
        <view v-for="item in cart" :key="item.id" class="list-row">
          <text class="h-title">{{ item.short || item.name }}</text>
          <text class="kcal">{{ Math.round(item.kcal) }} 千卡 / 100 克</text>
        </view>
      </view>
      <view class="pad wrap">
        <wd-button size="small" @click="draw">再画一张长图</wd-button>
        <button class="share" open-type="share" @click="share">转发到群</button>
      </view>
      <text v-if="posterMsg" class="sub" style="padding:0 32rpx">{{ posterMsg }}</text>
    </view>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, ref } from 'vue'
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER } from '@/config/product'
import { DEPLOY } from '@/config/deploy'
import { usePrefs } from '@/stores/prefs'
import { MOCK_MODE } from '@/config/runtime'
import menu from '@/data/cn-menu.json'
import { track } from '@/services/analytics'
import type { FoodRow } from '@/services/food'

const picks = ['番茄炒蛋', '宫保鸡丁', '白切鸡', '麦辣鸡腿堡', '生椰拿铁', '蒜蓉西兰花']
function loadCart() {
  const saved = uni.getStorageSync('banquet-cart') as FoodRow[] | ''
  if (Array.isArray(saved) && saved.length) return saved
  if (!MOCK_MODE) return []
  const seeded = (menu as unknown as FoodRow[]).filter((row) => picks.includes(row.short || row.name))
  uni.setStorageSync('banquet-cart', seeded)
  return seeded
}
const cart = ref<FoodRow[]>(loadCart())
const people = ref(4)
const posterMsg = ref('')
const prefs = usePrefs()
const instance = getCurrentInstance()
onShareAppMessage(() => ({
  title: '今晚这桌的人均热量',
  imageUrl: DEPLOY.SHARE_COVER_DINING,
  path: `/pkg-data-dish/group-order-card?inviter=${prefs.deviceId}`,
}))
const per = computed(() => {
  const sum = cart.value.reduce((acc, item) => acc + (item.kcal || 0), 0)
  return Math.round(sum / people.value)
})
function draw() {
  const query = uni.createSelectorQuery().in(instance)
  query.select('#poster').fields({ node: true, size: true }, () => {}).exec((res) => {
    const info = res?.[0] as { node?: HTMLCanvasElement; width?: number; height?: number } | undefined
    const canvas = info?.node
    if (!canvas || !canvas.getContext) {
      posterMsg.value = '这台环境还没拿到画布，清单仍可转发。'
      return
    }
    const width = info?.width || 320
    const height = info?.height || 520
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = uni.getSystemInfoSync().pixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    ctx.fillStyle = '#F5F7F6'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#047857'
    ctx.fillRect(0, 0, width, 92)
    ctx.fillStyle = '#F5F7F6'
    ctx.font = '13px sans-serif'
    ctx.fillText('今晚饭局', 24, 34)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '26px sans-serif'
    ctx.fillText(`${people.value} 人 · 人均 ${per.value} 千卡`, 24, 68)
    cart.value.slice(0, 8).forEach((item, index) => {
      const y = 128 + index * 46
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(16, y - 26, width - 32, 40)
      ctx.fillStyle = '#1C2B26'
      ctx.font = '16px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText((item.short || item.name).slice(0, 8), 28, y)
      ctx.fillStyle = '#047857'
      ctx.font = '14px sans-serif'
      ctx.fillText(`${Math.round(item.kcal)} 千卡`, 176, y)
    })
    ctx.fillStyle = '#5E6E68'
    ctx.font = '11px sans-serif'
    ctx.fillText('按常见配料克数折算，不是门店复测。', 24, height - 28)
    const exportPoster = uni.canvasToTempFilePath as unknown as (opt: {
      canvas: typeof canvas
      destWidth: number
      destHeight: number
      success: (file: { tempFilePath: string }) => void
      fail: () => void
    }) => void
    exportPoster({
      canvas,
      destWidth: 750,
      destHeight: Math.round(750 * (height / Math.max(width, 1))),
      success(file) {
        uni.saveImageToPhotosAlbum({
          filePath: file.tempFilePath,
          success() { posterMsg.value = '已保存到相册。' },
          fail() {
            uni.showModal({
              title: '需要相册权限',
              content: '保存饭局卡需要相册权限。',
              success(res) { if (res.confirm) uni.openSetting({}) },
            })
          },
        })
      },
      fail() { posterMsg.value = '长图已画好，这台环境还没能写入相册。' },
    })
  })
}
function share() { track('share_card_sent') }
function goDining() { uni.navigateTo({ url: '/pkg-data-dish/dining-guide' }) }
onMounted(() => setTimeout(draw, 80))
</script>

<style scoped>
.empty { display: flex; flex-direction: column; align-items: flex-start; }
.mark { width: 72rpx; height: 72rpx; border-radius: 24rpx; background: #ecfdf5; margin-bottom: 16rpx; box-shadow: inset 0 0 0 8rpx #d1fae5; }
.poster-wrap { margin: 0 32rpx 20rpx; border-radius: 28rpx; overflow: hidden; background: #fff; box-shadow: 0 8rpx 24rpx rgba(16, 38, 28, 0.04); }
.poster { width: 100%; height: 760rpx; display: block; }
.unit { display: block; margin-top: 8rpx; color: #5e6e68; font-size: 26rpx; }
.kcal { display: block; margin-top: 6rpx; color: #5e6e68; font-size: 24rpx; white-space: nowrap; }
.share { background: #10b981; color: #10261c; border-radius: 999rpx; font-size: 26rpx; padding: 0 24rpx; }
</style>
