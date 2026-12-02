<template>
  <FloatingTab :current="current" :hidden="hidden" />
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import FloatingTab from '@/components/FloatingTab.vue'

const current = ref('/pages/home')
const hidden = ref(false)

onMounted(() => {
  const pages = getCurrentPages()
  const route = pages[pages.length - 1]?.route || 'pages/home'
  current.value = `/${route}`
  const tabPages = ['/pages/home', '/pages/search', '/pages/profile']
  hidden.value = !tabPages.includes(current.value)
  uni.onKeyboardHeightChange?.((res) => { hidden.value = (res.height || 0) > 0 || !tabPages.includes(current.value) })
})
</script>
