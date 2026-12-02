<template>
  <view class="float-tab" :class="{ 'kbd-hide': hidden }">
    <view class="tab-item" :class="{ active: current === '/pages/home' }" @click="go('/pages/home')">
      <view class="tab-ico" :class="{ on: current === '/pages/home' }">
        <Icon name="house" :tone="current === '/pages/home' ? 'sage' : 'ink'" :size="24" />
      </view>
      <text>今日</text>
    </view>
    <view class="tab-item" :class="{ active: current === '/pages/search' }" @click="go('/pages/search')">
      <view class="tab-ico" :class="{ on: current === '/pages/search' }">
        <Icon name="search" :tone="current === '/pages/search' ? 'sage' : 'ink'" :size="24" />
      </view>
      <text>查一查</text>
    </view>
    <view class="tab-slot" @click="scan">
      <view class="fab">
        <view class="fab-core">
          <Icon name="camera" tone="ink" :size="22" />
        </view>
      </view>
      <text class="fab-label">拍一拍</text>
    </view>
    <view class="tab-item" :class="{ active: current === '/pages/profile' }" @click="go('/pages/profile')">
      <view class="tab-ico" :class="{ on: current === '/pages/profile' }">
        <Icon name="user" :tone="current === '/pages/profile' ? 'sage' : 'ink'" :size="24" />
      </view>
      <text>我的</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import Icon from './Icon.vue'
import { tap } from '@/services/haptic'

defineProps<{ current: string; hidden?: boolean }>()
const emit = defineEmits<{ scan: [] }>()

function go(path: string) {
  tap()
  uni.switchTab({ url: path })
}
function scan() {
  tap()
  emit('scan')
  uni.$emit('open-scan')
}
</script>
