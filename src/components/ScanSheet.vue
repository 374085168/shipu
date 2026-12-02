<template>
  <wd-popup :model-value="modelValue" position="bottom" :z-index="200" :safe-area-inset-bottom="true" closable custom-style="border-radius: 32rpx 32rpx 0 0;" @update:model-value="emit('update:modelValue', $event)">
    <view class="sheet" @touchmove.stop.prevent>
      <text class="eyebrow">拍一拍</text>
      <text class="h-title">今天还剩 {{ left }} 次识图</text>
      <text class="sub">模糊或失败会退回次数。条码不占用识图次数。</text>
      <view class="grid-2 sheet-grid">
        <view v-for="item in entries" :key="item.key" class="shortcut" @click="go(item)">
          <Icon :name="item.icon" tone="sage" :size="20" />
          <text class="h-title" style="display:block;margin-top:10rpx">{{ item.title }}</text>
          <text class="sub">{{ item.sub }}</text>
        </view>
      </view>
    </view>
  </wd-popup>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import { tap } from '@/services/haptic'
import { track } from '@/services/analytics'
import { loadRemote, quotaLeft, readQuota } from '@/services/quota'
import { todayKey } from '@/services/food'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
const left = computed(() => quotaLeft(readQuota(todayKey()), loadRemote()))
const entries = [
  { key: 'meal', title: '拍照识餐', sub: '认出桌上的几道菜', icon: 'camera', url: '/pkg-data-tools/meal-scan-result' },
  { key: 'label', title: '拍配料表', sub: '把黑话翻成大白话', icon: 'scan-line', url: '/pkg-data-tools/ingredient-result' },
  { key: 'barcode', title: '扫条码', sub: '69 码本地对照，不耗次数', icon: 'layout-grid', url: '/pkg-data-tools/ingredient-result?mode=barcode' },
  { key: 'video', title: '3 秒扫桌', sub: '抽最多 3 帧', icon: 'activity', url: '/pkg-data-tools/meal-scan-result?mode=video' },
]

function go(item: (typeof entries)[number]) {
  tap()
  track('scan_triggered', { kind: item.key })
  emit('update:modelValue', false)
  uni.navigateTo({ url: item.url })
}
</script>

<style scoped>
.sheet { padding: 28rpx 8rpx 48rpx; background: #f5f7f6; }
.sheet-grid { padding: 20rpx 24rpx 12rpx; }
.sheet .h-title { margin-top: 8rpx; }
.sheet .sub { margin-top: 8rpx; }
</style>
