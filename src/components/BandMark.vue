<template>
  <view class="band" :class="band">
    <Icon :name="icon" :tone="tone" :size="14" />
    <text>{{ label }}</text>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { bandLabel, purineBand, type Band } from '@/engines/purine'
import Icon from './Icon.vue'

const props = defineProps<{ mg: number | null; band?: Band }>()
const band = computed(() => props.band || purineBand(props.mg))
const label = computed(() => bandLabel(band.value))
const icon = computed(() => {
  const map: Record<Band, string> = { low: 'circle-check', mid: 'circle', high: 'circle-alert', unknown: 'info' }
  return map[band.value]
})
const tone = computed(() => {
  const map: Record<Band, 'sage' | 'amber' | 'clay' | 'muted'> = { low: 'sage', mid: 'amber', high: 'clay', unknown: 'muted' }
  return map[band.value]
})
</script>
