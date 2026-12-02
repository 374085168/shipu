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
import { computed, getCurrentInstance, onMounted, ref } from 'vue'
import { onShareAppMessage } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER, PRODUCT_SHORT, DESK_NAME } from '@/config/product'
import { DEPLOY } from '@/config/deploy'
import { localSecCheck } from '@/services/security'
import { checkCloudText } from '@/services/sync'
import { track } from '@/services/analytics'
import { usePrefs } from '@/stores/prefs'

const prefs = usePrefs()
const nick = ref('给一起吃饭的人')
const block = ref('')
const msg = ref('')
const instance = getCurrentInstance()
const GREEN: Record<string, string[]> = {
  低嘌呤饮食参考: ['鸡蛋', '牛奶', '白菜', '黄瓜', '苹果', '白米饭', '胡萝卜', '豆腐'],
  低GI控糖搭配: ['燕麦', '西兰花', '苹果', '鸡蛋', '豆腐', '番茄', '鸡胸', '核桃'],
  低钠清爽饮食: ['番茄', '黄瓜', '苹果', '鸡胸', '土豆', '白菜', '豆腐', '米饭'],
  少油清爽: ['西兰花', '菠菜', '鱼', '鸡胸', '豆腐', '苹果', '燕麦', '白菜'],
  高蛋白增肌: ['鸡蛋', '鸡胸', '牛肉', '豆腐', '牛奶', '虾仁', '酸奶', '米饭'],
  维持能量: ['米饭', '鸡蛋', '西兰花', '苹果', '豆腐', '番茄', '燕麦', '白菜'],
}
const RED: Record<string, string[]> = {
  低嘌呤饮食参考: ['动物内脏', '浓肉汤', '沙丁鱼', '啤酒', '贝类', '肉汁'],
  低GI控糖搭配: ['含糖饮料', '糖浆', '糕点', '果汁饮料', '蜜饯', '甜奶茶'],
  低钠清爽饮食: ['加工肉', '咸菜', '浓汤', '火腿', '方便面', '酱料'],
  少油清爽: ['油炸小食', '肥肉', '奶油', '五花', '炸鸡', '奶油酱'],
  高蛋白增肌: ['只有菜没有蛋白', '酒精', '空热量甜饮', '反复油炸', '过甜点心', '代餐粉'],
  维持能量: ['空热量甜饮', '酒精', '反复油炸', '只喝汤', '过咸酱', '蜜饯'],
}
function unique(list: string[], avoids: string[], limit: number) {
  const out: string[] = []
  for (const item of list) {
    if (out.includes(item)) continue
    if (avoids.some((tag) => tag && item.includes(tag))) continue
    out.push(item)
    if (out.length === limit) break
  }
  return out
}
const greenList = computed(() => {
  const goals = prefs.goals.length ? prefs.goals : ['维持能量']
  const pool = goals.flatMap((goal) => GREEN[goal] || [])
  const rows = unique(pool, prefs.avoids, 8)
  return rows.length >= 8 ? rows : unique([...rows, ...GREEN['维持能量']], prefs.avoids, 8)
})
const redList = computed(() => {
  const goals = prefs.goals.length ? prefs.goals : ['维持能量']
  const pool = goals.flatMap((goal) => RED[goal] || [])
  const rows = unique(pool, [], 6)
  return rows.length >= 6 ? rows : unique([...rows, ...RED['维持能量']], [], 6)
})
onShareAppMessage(() => ({
  title: '这周的买菜对照',
  imageUrl: DEPLOY.SHARE_COVER_GROCERY,
  path: `/pkg-data-tools/family-grocery-card?inviter=${prefs.deviceId}`,
}))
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
async function make() {
  const check = localSecCheck(nick.value)
  if (!check.ok) { block.value = check.message; return }
  try {
    const remote = await checkCloudText(nick.value)
    if (remote.code === 'E_SEC_BLOCK') { block.value = remote.message || '这个称呼不适合写在卡片上。'; return }
  } catch {
    /* 本机已先拦过，云端暂时不可用时仍可画给自己看 */
  }
  block.value = ''
  msg.value = '正在校正方向并铺底。'
  const query = uni.createSelectorQuery().in(instance)
  query.select('#grocery').fields({ node: true, size: true }, () => {}).exec((res) => {
    const info = res?.[0] as { node?: HTMLCanvasElement; width?: number; height?: number } | undefined
    const canvas = info?.node
    if (!canvas || !canvas.getContext) { msg.value = `${nick.value}：放心买 ${greenList.value.join('、')}。慎买 ${redList.value.join('、')}。`; return }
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
    greenList.value.forEach((item, index) => ctx.fillText(item, 30, top + 68 + index * 28))
    redList.value.forEach((item, index) => ctx.fillText(item, 50 + colW, top + 68 + index * 28))
    ctx.fillStyle = '#5E6E68'
    ctx.font = '12px sans-serif'
    ctx.fillText(DESK_NAME, 22, height - 36)
    ctx.font = '11px sans-serif'
    ctx.fillText('只供买菜对照，不是专业意见。', 22, height - 16)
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
          success() { msg.value = '已保存到相册。' },
          fail() {
            uni.showModal({
              title: '需要相册权限',
              content: '保存买菜卡需要相册权限。',
              success(res) { if (res.confirm) uni.openSetting({}) },
            })
          },
        })
      },
      fail() { msg.value = '长图已画好。' },
    })
    track('share_card_sent')
  })
}
onMounted(() => setTimeout(make, 80))
</script>

<style scoped>
.poster-wrap { margin: 8rpx 32rpx 16rpx; border-radius: 28rpx; overflow: hidden; background: #fff; box-shadow: 0 8rpx 24rpx rgba(16, 38, 28, 0.06); }
.poster { width: 100%; height: 860rpx; display: block; background: #f4f7f5; }
</style>
