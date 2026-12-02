<template>
  <PageShell eyebrow="建档" :title="titles[step]" back>
    <view class="top-actions">
      <text class="cap">第 {{ step + 1 }} 步，共 3 步</text>
      <text class="skip" @click="skip">先逛逛</text>
    </view>
    <view class="card progress">
      <view class="bars">
        <view v-for="n in 3" :key="n" class="bar" :class="{ on: n <= step + 1 }" />
      </view>
    </view>
    <view v-if="step === 0" class="card">
      <text class="h-title">选 1 个主目标，最多再加 2 个</text>
      <view class="wrap" style="margin-top:16rpx">
        <view v-for="goal in GOALS" :key="goal" @click="toggle(goal)">
          <wd-tag :plain="!picked.includes(goal)" round type="primary">{{ goal }}</wd-tag>
        </view>
      </view>
      <view v-if="conflict" class="note"><text class="sub">{{ conflict }}</text></view>
    </view>
    <view v-else-if="step === 1" class="card">
      <text class="h-title">身高 {{ height }} cm</text>
      <slider :value="height" min="140" max="200" activeColor="#10B981" @change="height = $event.detail.value" />
      <text class="h-title">体重 {{ weight }} kg</text>
      <slider :value="weight" min="40" max="120" activeColor="#10B981" @change="weight = $event.detail.value" />
      <text class="h-title">年龄 {{ age }}</text>
      <slider :value="age" min="16" max="80" activeColor="#10B981" @change="age = $event.detail.value" />
      <text class="sub">忌口</text>
      <view class="wrap">
        <view v-for="tag in avoids" :key="tag" @click="toggleAvoid(tag)">
          <wd-tag :plain="!avoidOn.includes(tag)" round>{{ tag }}</wd-tag>
        </view>
      </view>
    </view>
    <view v-else class="card">
      <text class="num">{{ shownQuota }}</text>
      <text class="sub">今日识图次数已备好</text>
      <text class="h-title" style="display:block;margin-top:16rpx">24 小时新客免广体验已打开</text>
      <text class="sub">明天会回到普通记录。体验差异只用来提醒，不打断你记账。</text>
    </view>
    <view class="pad">
      <wd-button block @click="next">{{ step === 2 ? '进入今日' : '下一步' }}</wd-button>
    </view>
    <view class="card note-card">
      <text class="h-title">都留在这台手机</text>
      <text class="sub">身高、目标和忌口只写在本地。也可以先逛逛，回头再补这三步。</text>
    </view>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import PageShell from '@/components/PageShell.vue'
import { GOALS } from '@/config/product'
import { usePrefs } from '@/stores/prefs'
import { tap } from '@/services/haptic'
import { track } from '@/services/analytics'

const prefs = usePrefs()
const step = ref(0)
const picked = ref<string[]>([])
const height = ref(165)
const weight = ref(60)
const age = ref(30)
const avoidOn = ref<string[]>([])
const shownQuota = ref(0)
const titles = ['你想把哪件事记清楚', '身体数据只留在手机上', '次数已经备好']
const avoids = ['乳制品', '海鲜', '坚果', '辣', '酒精']
const conflict = computed(() => {
  if (picked.value.includes('低嘌呤饮食参考') && picked.value.includes('高蛋白增肌')) {
    return '这两项目标会抢同一类食物。蛋、奶和部分豆制品通常更适合同时记下，内脏和浓汤另放一笔。'
  }
  return ''
})
function toggle(goal: string) {
  tap()
  if (picked.value.includes(goal)) picked.value = picked.value.filter((item) => item !== goal)
  else if (picked.value.length < 3) picked.value = [...picked.value, goal]
}
function toggleAvoid(tag: string) {
  avoidOn.value = avoidOn.value.includes(tag) ? avoidOn.value.filter((item) => item !== tag) : [...avoidOn.value, tag]
}
function skip() {
  prefs.skipped = true
  prefs.persist()
  uni.switchTab({ url: '/pages/home' })
}
function next() {
  tap()
  if (step.value < 2) {
    step.value += 1
    if (step.value === 2) {
      shownQuota.value = 0
      const timer = setInterval(() => {
        shownQuota.value += 1
        if (shownQuota.value >= 1) clearInterval(timer)
      }, 800)
    }
    return
  }
  prefs.goals = picked.value
  prefs.height = height.value
  prefs.weight = weight.value
  prefs.age = age.value
  prefs.avoids = avoidOn.value
  prefs.onboarded = true
  prefs.adFreeUntil = Date.now() + 24 * 3600 * 1000
  prefs.persist()
  track('onboarding_done')
  uni.switchTab({ url: '/pages/home' })
}
</script>

<style scoped>
.top-actions { display: flex; align-items: center; justify-content: space-between; padding: 0 40rpx 8rpx; }
.skip { color: #047857; font-size: 28rpx; font-weight: 600; padding: 8rpx 0; }
.progress { padding: 22rpx 28rpx; }
.bars { display: flex; gap: 8rpx; }
.bar { flex: 1; height: 8rpx; border-radius: 999rpx; background: #e7f0ec; }
.bar.on { background: #10b981; }
.note { margin-top: 16rpx; background: #fffbeb; border-radius: 16rpx; padding: 16rpx; }
</style>
