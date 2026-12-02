import { defineStore } from 'pinia'
import { ref } from 'vue'

const KEY = 'prefs-v2'

export interface FamilyProfile {
  id: string
  name: string
}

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
  const mode = ref<'daily' | 'strict' | 'feast'>('daily')
  const profiles = ref<FamilyProfile[]>([{ id: 'me', name: '我' }])
  const activeProfile = ref('me')
  const launchCount = ref(0)
  const addTipShown = ref(false)
  const proUntil = ref(0)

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
    mode.value = saved.mode || 'daily'
    profiles.value = Array.isArray(saved.profiles) && saved.profiles.length ? saved.profiles : [{ id: 'me', name: '我' }]
    activeProfile.value = saved.activeProfile || 'me'
    launchCount.value = saved.launchCount || 0
    addTipShown.value = !!saved.addTipShown
    proUntil.value = saved.proUntil || 0
    persist()
  }

  function persist() {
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

  return {
    largeText, privacyOk, deviceId, onboarded, skipped, goals, height, weight, age, avoids,
    adFreeUntil, mode, profiles, activeProfile, launchCount, addTipShown, proUntil,
    hydrate, persist, setLarge, acceptPrivacy,
  }
})
