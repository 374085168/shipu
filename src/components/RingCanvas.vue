<template>
  <canvas :id="cid" :canvas-id="cid" type="2d" class="ring-canvas" />
</template>

<script setup lang="ts">
import { getCurrentInstance, onMounted, watch } from 'vue'

const props = defineProps<{ value: number; total: number; cid?: string }>()
const cid = props.cid || 'day-ring'
const instance = getCurrentInstance()

function paint() {
  const query = uni.createSelectorQuery().in(instance)
  query.select(`#${cid}`).fields({ node: true, size: true }, () => {}).exec((res) => {
    const info = res?.[0] as { node?: HTMLCanvasElement; width?: number; height?: number } | undefined
    const width = info?.width || 110
    const height = info?.height || 110
    const canvas = info?.node
    if (!canvas || !canvas.getContext) {
      const ctx = uni.createCanvasContext(cid, instance)
      drawLegacy(ctx, width, height)
      ctx.draw()
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = uni.getSystemInfoSync().pixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    draw(ctx, width, height)
  })
}

function ratio() {
  if (props.total <= 0) return 0
  return Math.max(0, Math.min(1, props.value / props.total))
}

function draw(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const cx = width / 2
  const cy = height / 2
  const r = Math.min(width, height) * 0.36
  ctx.clearRect(0, 0, width, height)
  ctx.lineWidth = 10
  ctx.strokeStyle = '#D5E3DE'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#10B981'
  ctx.beginPath()
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio())
  ctx.stroke()
}

function drawLegacy(ctx: UniApp.CanvasContext, width: number, height: number) {
  const cx = width / 2
  const cy = height / 2
  const r = Math.min(width, height) * 0.36
  ctx.setLineWidth(10)
  ctx.setStrokeStyle('#D5E3DE')
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setStrokeStyle('#10B981')
  ctx.beginPath()
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio())
  ctx.stroke()
}

onMounted(() => setTimeout(paint, 40))
watch(() => [props.value, props.total], () => setTimeout(paint, 20))
</script>
