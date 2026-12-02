<template>
  <view class="seg">
    <view
      v-for="item in options"
      :key="item.id"
      class="seg-item"
      :class="{ on: item.id === modelValue }"
      @click="choose(item.id)"
    >
      <text>{{ item.label }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { tap } from '@/services/haptic'

defineProps<{ modelValue: string; options: Array<{ id: string; label: string }> }>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()

function choose(id: string) {
  tap()
  emit('update:modelValue', id)
}
</script>

<style scoped>
.seg { display: flex; background: #ebf0ee; border-radius: 20rpx; padding: 6rpx; gap: 6rpx; }
.seg-item { flex: 1; text-align: center; padding: 12rpx 8rpx; border-radius: 16rpx; color: #5e6e68; font-size: 24rpx; }
.seg-item.on { background: #fff; color: #1c2b26; font-weight: 650; box-shadow: 0 6rpx 16rpx rgba(15, 40, 30, 0.05); }
</style>
