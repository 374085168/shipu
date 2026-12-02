<template>
  <view v-if="open" class="mask">
    <view class="sheet">
      <text class="h-title">隐私说明</text>
      <text class="sub">档案和饮食记录先留在这台手机。可以先以游客身份查库，需要拍照或保存图片时再打开权限。</text>
      <view class="row" style="margin-top:16rpx">
        <wd-button size="small" plain @click="later">先逛逛</wd-button>
        <button id="agree-btn" class="agree" @click="agree">同意并继续</button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { usePrefs } from '@/stores/prefs'

const prefs = usePrefs()
const open = ref(false)
let pending: ((result: { event: string; buttonId?: string }) => void) | null = null

function agree() {
  prefs.acceptPrivacy()
  open.value = false
  pending?.({ event: 'agree', buttonId: 'agree-btn' })
  pending = null
}
function later() {
  prefs.privacyOk = false
  prefs.skipped = true
  prefs.persist()
  open.value = false
  pending?.({ event: 'disagree' })
  pending = null
}
function bindPrivacy() {
  const wx = (globalThis as { wx?: { onNeedPrivacyAuthorization?: (cb: (resolve: (result: { event: string; buttonId?: string }) => void) => void) => void } }).wx
  wx?.onNeedPrivacyAuthorization?.((resolve) => {
    pending = resolve
    open.value = true
  })
}
bindPrivacy()
onShow(() => {
  prefs.hydrate()
  uni.$off('open-privacy')
  uni.$on('open-privacy', () => { open.value = true })
})
</script>

<style scoped>
.mask { position: fixed; inset: 0; background: rgba(16, 38, 28, 0.28); z-index: 80; display: flex; align-items: flex-end; }
.sheet { background: #fff; border-radius: 32rpx 32rpx 0 0; padding: 32rpx; width: 100%; }
.agree { margin: 0; background: #10b981; color: #10261c; border-radius: 999rpx; font-size: 26rpx; line-height: 2; }
</style>
