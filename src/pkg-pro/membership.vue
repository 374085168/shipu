<template>
  <PageShell eyebrow="会员" title="高级工具" back :disclaimer="DISCLAIMER">
    <view class="card">
      <text class="h-title">免费已经能查库、记账</text>
      <text class="sub">会员多出来的是这三样：最多 3 套家庭档案、跨手机恢复 90 天，以及更多识图次数和免广告。</text>
    </view>
    <view class="card" :class="{ pick: plan === 'year' }" @click="plan = 'year'">
      <text class="h-title">年卡</text>
      <text class="price">{{ price.year }}</text>
      <text class="sub">默认推荐。折到每天不到两毛。</text>
    </view>
    <view class="card" :class="{ pick: plan === 'quarter' }" @click="plan = 'quarter'">
      <text class="h-title">季卡</text>
      <text class="price">{{ price.quarter }}</text>
    </view>
    <view class="card" :class="{ pick: plan === 'month' }" @click="plan = 'month'">
      <text class="h-title">月卡</text>
      <text class="price">{{ price.month }}</text>
    </view>
    <view class="pad">
      <view class="agree" @click="agreed = !agreed">
        <view class="box" :class="{ on: agreed }"><view v-if="agreed" class="tick" /></view>
        <text class="sub">我已阅读并同意会员服务说明</text>
      </view>
      <wd-button v-if="canPay" block :disabled="!agreed" custom-style="margin-top:16rpx" @click="pay">开通会员服务</wd-button>
      <text v-else class="sub">当前配置未开放开通。页面仍可查看权益对比。</text>
      <wd-button size="small" plain custom-style="margin-top:12rpx" @click="refresh">已扣款未到账？刷新状态</wd-button>
      <button class="contact" open-type="contact">联系客服</button>
    </view>
    <text class="sub" style="padding:0 32rpx">{{ msg }}</text>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER } from '@/config/product'
import { MOCK_MODE } from '@/config/runtime'
import { loadRemote } from '@/services/quota'
import { confirmMembership, startMembershipPay } from '@/services/payAdapter'
import { track } from '@/services/analytics'
import { usePrefs } from '@/stores/prefs'

const prefs = usePrefs()
const plan = ref<'year' | 'quarter' | 'month'>('year')
const agreed = ref(false)
const msg = ref('')
const config = ref(loadRemote())
const ios = ref(false)
const price = computed(() => ios.value
  ? { month: '¥ 12', quarter: '¥ 30', year: '¥ 58' }
  : { month: '¥ 9.9', quarter: '¥ 24.9', year: '¥ 49.9' })
const canPay = computed(() => config.value.enable_pay || MOCK_MODE)
async function pay() {
  if (!agreed.value) return
  const result = await startMembershipPay(plan.value, ios.value ? 'ios' : 'android')
  if (result.orderId) uni.setStorageSync('pay-order', result.orderId)
  if (result.ok && result.proExpireAt) {
    prefs.proUntil = result.proExpireAt
    prefs.persist()
    msg.value = '会员状态已记下。'
    track('pay_success')
  } else if (result.code === 'CANCEL') msg.value = ''
  else msg.value = '这次没有完成。'
}
async function refresh() {
  const pending = String(uni.getStorageSync('pay-order') || '')
  if (!pending) {
    msg.value = '没有待确认的订单。'
    return
  }
  const result = await confirmMembership(pending)
  if (result.ok && result.proExpireAt) {
    prefs.proUntil = result.proExpireAt
    prefs.persist()
    msg.value = '已核对到会员状态。'
  } else msg.value = '还在等待支付结果。'
}
onShow(() => {
  config.value = loadRemote()
  const info = uni.getSystemInfoSync()
  ios.value = info.platform === 'ios'
  track('paywall_view')
})
</script>

<style scoped>
.pick { outline: 2rpx solid #10b981; }
.price { display: block; margin: 8rpx 0 12rpx; font-size: 40rpx; font-weight: 600; letter-spacing: 1rpx; font-variant-numeric: tabular-nums; }
.agree { display: flex; align-items: center; gap: 16rpx; min-height: 72rpx; }
.box { width: 36rpx; height: 36rpx; border-radius: 10rpx; border: 2rpx solid #047857; background: #fff; display: flex; align-items: center; justify-content: center; flex: none; }
.box.on { background: #10b981; }
.tick { width: 14rpx; height: 8rpx; border-left: 4rpx solid #10261c; border-bottom: 4rpx solid #10261c; transform: rotate(-45deg); margin-top: -4rpx; }
.agree .sub { display: block; }
.contact { margin-top: 16rpx; background: #fff; color: #047857; border-radius: 999rpx; border: 1rpx solid #d7e6de; font-size: 28rpx; }
</style>
