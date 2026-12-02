<template>
  <image class="ico" :style="box" :src="src" mode="aspectFit" />
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  name: string
  tone?: 'ink' | 'sage' | 'muted' | 'amber' | 'clay'
  size?: number
}>(), { tone: 'ink', size: 22 })

const src = computed(() => `/static/icons/${props.name}-${props.tone}.svg`)
const box = computed(() => `width:${props.size}px;height:${props.size}px;`)
</script>

<style scoped>
.ico { display: block; flex: none; }
</style>
