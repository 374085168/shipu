<template>
  <view v-if="open" class="mask">
    <view class="sheet">
      <text class="h-title">隐私说明</text>
      <text class="sub">档案和饮食记录先留在这台手机。可以先以游客身份查库，需要拍照或保存图片时再打开权限。</text>
      <view class="row" style="margin-top:16rpx">
        <wd-button size="small" plain @click="later">先逛逛</wd-button>
        <wd-button size="small" @click="agree">同意并继续</wd-button>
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

function agree() {
  prefs.privacyOk = true
  prefs.persist()
  open.value = false
}
function later() {
  prefs.skipped = true
  prefs.persist()
  open.value = false
}
onShow(() => {
  prefs.hydrate()
  uni.$off('open-privacy')
  uni.$on('open-privacy', () => { open.value = true })
})
</script>

<style scoped>
.mask { position: fixed; inset: 0; background: rgba(16, 38, 28, 0.28); z-index: 80; display: flex; align-items: flex-end; }
.sheet { background: #fff; border-radius: 32rpx 32rpx 0 0; padding: 32rpx; width: 100%; }
</style>
