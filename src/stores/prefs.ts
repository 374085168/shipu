import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { ActivityLevel, FamilyProfile, GoalMode, UserGoal } from '@/engines/goalEngine'

const KEY = 'prefs-v2'

const ACTIVITIES: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active']

function asActivity(value: unknown): ActivityLevel {
  return ACTIVITIES.includes(value as ActivityLevel) ? value as ActivityLevel : 'light'
}

function asMode(value: unknown): GoalMode {
  if (value === 'strict' || value === 'feast' || value === 'daily') return value
  return 'daily'
}

function normalize(raw: Partial<FamilyProfile> | undefined, fallback: Partial<FamilyProfile>): FamilyProfile {
  return {
    id: raw?.id || fallback.id || 'me',
    name: raw?.name || fallback.name || '我',
    gender: raw?.gender === 'male' ? 'male' : 'female',
    age: raw?.age || fallback.age || 30,
    height: raw?.height || fallback.height || 165,
    weight: raw?.weight || fallback.weight || 60,
    activity: asActivity(raw?.activity || fallback.activity),
    goals: Array.isArray(raw?.goals) ? raw?.goals as UserGoal[] : (fallback.goals || []),
    avoids: Array.isArray(raw?.avoids) ? raw?.avoids || [] : (fallback.avoids || []),
    mode: asMode(raw?.mode || fallback.mode),
  }
}

export type { FamilyProfile }

export const usePrefs = defineStore('prefs', () => {
  const largeText = ref(false)
  const privacyOk = ref(false)
  const deviceId = ref('')
  const onboarded = ref(false)
  const skipped = ref(false)
  const goals = ref<string[]>([])
  const height = ref(165)
  const weight = ref(60)
  const age = ref(30)
  const avoids = ref<string[]>([])
  const adFreeUntil = ref(0)
  const mode = ref<GoalMode>('daily')
  const profiles = ref<FamilyProfile[]>([normalize({ id: 'me', name: '我' }, {})])
  const activeProfile = ref('me')
  const launchCount = ref(0)
  const addTipShown = ref(false)
  const proUntil = ref(0)

  const isPro = computed(() => proUntil.value > Date.now())
  const family = computed<FamilyProfile>(() => {
    const current = profiles.value.find((item) => item.id === activeProfile.value) || profiles.value[0]
    return {
      ...current,
      age: age.value,
      height: height.value,
      weight: weight.value,
      goals: goals.value as UserGoal[],
      avoids: avoids.value,
      mode: mode.value,
    }
  })

  function applyProfile(profile: FamilyProfile) {
    goals.value = profile.goals
    height.value = profile.height
    weight.value = profile.weight
    age.value = profile.age
    avoids.value = profile.avoids
    mode.value = profile.mode
  }

  function hydrate() {
    const saved = uni.getStorageSync(KEY) || uni.getStorageSync('prefs-v1') || {}
    largeText.value = !!saved.largeText
    privacyOk.value = !!saved.privacyOk
    deviceId.value = saved.deviceId || `dev-${Date.now().toString(36)}`
    onboarded.value = !!saved.onboarded
    skipped.value = !!saved.skipped
    goals.value = Array.isArray(saved.goals) ? saved.goals : []
    height.value = saved.height || 165
    weight.value = saved.weight || 60
    age.value = saved.age || 30
    avoids.value = Array.isArray(saved.avoids) ? saved.avoids : []
    adFreeUntil.value = saved.adFreeUntil || 0
    mode.value = asMode(saved.mode)
    const fallback: Partial<FamilyProfile> = {
      goals: goals.value as UserGoal[],
      height: height.value,
      weight: weight.value,
      age: age.value,
      avoids: avoids.value,
      mode: mode.value,
    }
    const incoming = Array.isArray(saved.profiles) ? saved.profiles : []
    profiles.value = incoming.length
      ? incoming.map((item: Partial<FamilyProfile>) => normalize(item, item.id === (saved.activeProfile || 'me') ? fallback : { name: item.name || '家人' }))
      : [normalize({ id: 'me', name: '我' }, fallback)]
    activeProfile.value = saved.activeProfile || profiles.value[0].id
    const active = profiles.value.find((item) => item.id === activeProfile.value) || profiles.value[0]
    applyProfile(active)
    launchCount.value = saved.launchCount || 0
    addTipShown.value = !!saved.addTipShown
    proUntil.value = saved.proUntil || 0
    persist()
  }

  function persist() {
    const idx = profiles.value.findIndex((item) => item.id === activeProfile.value)
    if (idx >= 0) {
      profiles.value[idx] = {
        ...profiles.value[idx],
        goals: goals.value as UserGoal[],
        height: height.value,
        weight: weight.value,
        age: age.value,
        avoids: avoids.value,
        mode: mode.value,
      }
    }
    uni.setStorageSync(KEY, {
      largeText: largeText.value,
      privacyOk: privacyOk.value,
      deviceId: deviceId.value,
      onboarded: onboarded.value,
      skipped: skipped.value,
      goals: goals.value,
      height: height.value,
      weight: weight.value,
      age: age.value,
      avoids: avoids.value,
      adFreeUntil: adFreeUntil.value,
      mode: mode.value,
      profiles: profiles.value,
      activeProfile: activeProfile.value,
      launchCount: launchCount.value,
      addTipShown: addTipShown.value,
      proUntil: proUntil.value,
    })
  }

  function setLarge(on: boolean) {
    largeText.value = on
    persist()
  }

  function acceptPrivacy() {
    privacyOk.value = true
    persist()
  }

  function setActive(id: string) {
    persist()
    const next = profiles.value.find((item) => item.id === id)
    if (!next) return
    activeProfile.value = id
    applyProfile(next)
    persist()
  }

  return {
    largeText, privacyOk, deviceId, onboarded, skipped, goals, height, weight, age, avoids,
    adFreeUntil, mode, profiles, activeProfile, launchCount, addTipShown, proUntil, isPro, family,
    hydrate, persist, setLarge, acceptPrivacy, setActive,
  }
})
