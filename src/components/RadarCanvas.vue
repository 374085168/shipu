<template>
  <canvas :id="cid" :canvas-id="cid" type="2d" class="radar" />
</template>

<script setup lang="ts">
import { getCurrentInstance, onMounted, watch } from 'vue'

const props = defineProps<{ values: number[]; cid?: string }>()
const cid = props.cid || 'food-radar'
const instance = getCurrentInstance()
const labels = ['能量', '蛋白', '脂肪', '钠', '嘌呤']

function paint() {
  const query = uni.createSelectorQuery().in(instance)
  query.select(`#${cid}`).fields({ node: true, size: true }, () => {}).exec((res) => {
    const info = res?.[0] as { node?: HTMLCanvasElement; width?: number; height?: number } | undefined
    const width = info?.width || 280
    const height = info?.height || 220
    const canvas = info?.node
    if (!canvas || !canvas.getContext) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = uni.getSystemInfoSync().pixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    draw(ctx, width, height)
  })
}

function draw(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const cx = width / 2
  const cy = height / 2 + 6
  const radius = Math.min(width, height) * 0.32
  ctx.clearRect(0, 0, width, height)
  const point = (index: number, scale: number) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / 5
    return [cx + Math.cos(angle) * radius * scale, cy + Math.sin(angle) * radius * scale]
  }
  ctx.strokeStyle = '#D5E3DE'
  ctx.lineWidth = 1
  ;[0.35, 0.7, 1].forEach((scale) => {
    ctx.beginPath()
    for (let i = 0; i < 5; i += 1) {
      const [x, y] = point(i, scale)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.stroke()
  })
  ctx.fillStyle = 'rgba(16, 185, 129, 0.28)'
  ctx.strokeStyle = '#047857'
  ctx.lineWidth = 2
  ctx.beginPath()
  props.values.slice(0, 5).forEach((value, index) => {
    const raw = Math.max(0, Math.min(1, value || 0))
    const [x, y] = point(index, Math.max(0.18, Math.pow(raw, 0.45)))
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#5E6E68'
  ctx.font = '12px sans-serif'
  ctx.textAlign = 'center'
  labels.forEach((label, index) => {
    const [x, y] = point(index, 1.12)
    ctx.fillText(label, x, y)
  })
}

onMounted(() => setTimeout(paint, 60))
watch(() => props.values.join(','), () => setTimeout(paint, 30))
</script>

<style scoped>
.radar { width: 100%; height: 420rpx; display: block; }
</style>
