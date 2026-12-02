<template>
  <wd-config-provider :theme-vars="themeVars" theme="light">
    <view class="page" :data-scale="prefs.largeText ? 'l' : 's'">
      <view class="nav" :style="{ height: nav.height + 'px' }">
        <view class="nav-row" :style="{ paddingTop: nav.padTop + 'px', paddingRight: nav.padRight + 'px' }">
          <view v-if="back" class="nav-back" @click="backHome">
            <Icon :name="alone ? 'house' : 'chevron-left'" tone="ink" :size="22" />
          </view>
          <view class="nav-titles">
            <text class="eyebrow">{{ eyebrow }}</text>
            <text class="nav-title">{{ title }}</text>
          </view>
        </view>
      </view>
      <view :style="{ height: nav.height + 'px' }" />
      <view v-if="offline" class="card">
        <view class="row">
          <Icon name="wifi-off" tone="clay" :size="18" />
          <text class="sub">当前没有网络。已打开的账本和本地食材表仍可查看。</text>
        </view>
      </view>
      <slot />
      <view v-if="disclaimer" class="disclaimer">{{ disclaimer }}</view>
      <view v-if="tab" class="tab-spacer" />
      <FloatingTab v-if="tab" :current="tab" :hidden="keyboard > 0 || scanOpen" @scan="scanOpen = true" />
      <ScanSheet v-model="scanOpen" />
      <PrivacyModal />
    </view>
    <wd-toast />
  </wd-config-provider>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import Icon from './Icon.vue'
import FloatingTab from './FloatingTab.vue'
import ScanSheet from './ScanSheet.vue'
import PrivacyModal from './PrivacyModal.vue'
import { usePrefs } from '@/stores/prefs'
import { tap } from '@/services/haptic'

defineProps<{
  eyebrow: string
  title: string
  tab?: string
  back?: boolean
  disclaimer?: string
}>()

const prefs = usePrefs()
const offline = ref(false)
const keyboard = ref(0)
const scanOpen = ref(false)
const alone = ref(false)
const nav = reactive({ height: 88, padTop: 44, padRight: 96 })
const themeVars = {
  colorTheme: '#10B981',
  colorSuccess: '#047857',
  colorWarning: '#B45309',
  colorDanger: '#C2410C',
  colorTitle: '#1C2B26',
  colorContent: '#1C2B26',
  colorSecondary: '#5E6E68',
}

function measure() {
  const sys = (uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()) as UniApp.GetWindowInfoResult
  const status = sys.statusBarHeight || 20
  let height = status + 56
  let padRight = 24
  try {
    const menu = uni.getMenuButtonBoundingClientRect?.()
    if (menu && menu.width) {
      height = menu.bottom + 10
      padRight = Math.max(24, (sys.windowWidth || 375) - menu.left + 12)
    }
  } catch {
    padRight = 24
  }
  nav.height = height
  nav.padTop = status
  nav.padRight = padRight
}

function backHome() {
  tap()
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/home' })
}

onMounted(() => {
  alone.value = getCurrentPages().length <= 1
  measure()
  uni.$on('open-scan', () => { scanOpen.value = true })
  uni.getNetworkType({
    success(res) { offline.value = res.networkType === 'none' },
  })
  uni.onNetworkStatusChange?.((res) => { offline.value = !res.isConnected })
  uni.onKeyboardHeightChange?.((res) => { keyboard.value = res.height || 0 })
})
</script>
