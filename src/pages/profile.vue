<template>
  <PageShell eyebrow="本机" title="档案与合规" tab="/pages/profile" :disclaimer="DISCLAIMER">
    <view class="card">
      <text class="h-title">{{ PRODUCT_TITLE }}</text>
      <text class="sub" style="display:block;margin-top:8rpx">免费档案存在这台手机。会员开通后才做跨手机同步。</text>
    </view>
    <view class="card">
      <text class="h-title">家庭档案</text>
      <view class="wrap" style="margin-top:12rpx">
        <view v-for="profile in prefs.profiles" :key="profile.id" @click="prefs.setActive(profile.id)">
          <wd-tag :plain="prefs.activeProfile !== profile.id" round type="primary">{{ profile.name }}</wd-tag>
        </view>
        <wd-button size="small" plain @click="addProfile">加一套家庭档案</wd-button>
      </view>
      <text class="sub">免费使用 1 套。会员最多 3 套。当前 {{ prefs.profiles.length }} 套。</text>
    </view>
    <view class="card">
      <view class="pref">
        <view class="pref-copy">
          <text class="h-title">关怀大字</text>
          <text class="sub">1.2 倍字号和行距，页面会重排，不会叠在一起。</text>
        </view>
        <wd-switch :model-value="prefs.largeText" active-color="#10B981" @change="onLarge" />
      </view>
    </view>
    <view class="card">
      <wd-cell title="30 天复盘" is-link @click="go('/pkg-pro/analytics')" />
      <wd-cell title="家人买菜卡" is-link @click="go('/pkg-data-tools/family-grocery-card')" />
      <wd-cell v-if="config.enable_pay || true" title="权益说明" is-link @click="go('/pkg-pro/membership')" />
      <wd-cell title="隐私说明" is-link @click="openPrivacy" />
      <button class="contact" open-type="contact">联系客服</button>
    </view>
    <view class="card">
      <text class="h-title">一键清除个人数据</text>
      <text class="sub wipe-copy">删除这台手机上的档案、日记和缓存。云端副本在联网后一并清掉。</text>
      <wd-button size="small" plain @click="confirm = true">彻底清除</wd-button>
    </view>
    <wd-popup v-model="confirm" position="bottom" closable :safe-area-inset-bottom="true">
      <view class="card" style="margin:24rpx">
        <text class="h-title">清除后不能从这里恢复</text>
        <wd-button block custom-style="margin-top:16rpx" @click="wipe">确认清除</wd-button>
      </view>
    </wd-popup>
  </PageShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PageShell from '@/components/PageShell.vue'
import { DISCLAIMER, PRODUCT_TITLE } from '@/config/product'
import { usePrefs } from '@/stores/prefs'
import { useLedger } from '@/stores/ledger'
import { loadRemote } from '@/services/quota'
import { tap } from '@/services/haptic'

const prefs = usePrefs()
const ledger = useLedger()
const confirm = ref(false)
const config = ref(loadRemote())
function onLarge(event: { value: boolean } | boolean) {
  const on = typeof event === 'boolean' ? event : !!event?.value
  prefs.setLarge(on)
}
function addProfile() {
  if (!prefs.isPro && prefs.profiles.length >= 1) {
    uni.navigateTo({ url: '/pkg-pro/membership' })
    return
  }
  if (prefs.profiles.length >= 3) {
    uni.showToast({ title: '最多 3 套家庭档案', icon: 'none' })
    return
  }
  const id = `p${Date.now().toString(36)}`
  prefs.profiles.push({
    id,
    name: `家人${prefs.profiles.length}`,
    gender: 'female',
    age: 30,
    height: 165,
    weight: 60,
    activity: 'light',
    goals: [],
    avoids: [],
    mode: 'daily',
  })
  prefs.persist()
}
function go(url: string) { tap(); uni.navigateTo({ url }) }
function openPrivacy() { uni.$emit('open-privacy') }
function wipe() {
  uni.clearStorageSync()
  uni.setStorageSync('ledger-cleared', 1)
  ledger.replaceAll([])
  prefs.hydrate()
  confirm.value = false
  uni.showToast({ title: '已清除', icon: 'none' })
}
onShow(() => { prefs.hydrate(); config.value = loadRemote() })
</script>

<style scoped>
.card { margin-bottom: 8rpx; padding: 16rpx 20rpx; }
.pref { display: flex; align-items: center; gap: 20rpx; }
.pref-copy { flex: 1; min-width: 0; }
.wipe-copy { margin: 12rpx 0 20rpx; }
.contact { margin-top: 16rpx; background: #fff; color: #047857; border: 1rpx solid #d7e6de; border-radius: 999rpx; font-size: 28rpx; }
</style>
