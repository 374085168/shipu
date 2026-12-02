<script setup lang="ts">
import { onError, onLaunch, onPageNotFound } from '@dcloudio/uni-app'
import { useLedger } from '@/stores/ledger'
import { usePrefs } from '@/stores/prefs'
import { loadRemote } from '@/services/quota'
import { initCloud } from '@/services/cloud'
import { claimInvite, pullInviteBonus, pullRemoteConfig, syncLedger } from '@/services/sync'

function migrateStorage() {
  const current = uni.getStorageSync('prefs-v2')
  if (current) return
  const previous = uni.getStorageSync('prefs-v1')
  if (previous) uni.setStorageSync('prefs-v2', previous)
}

onLaunch((query) => {
  migrateStorage()
  initCloud()
  const prefs = usePrefs()
  prefs.hydrate()
  useLedger().hydrate()
  loadRemote()
  pullRemoteConfig()
  if (prefs.isPro) syncLedger(true)
  const updater = uni.getUpdateManager?.()
  updater?.onUpdateReady?.(() => updater.applyUpdate())
  const launch = query as { inviter?: string; inviter_hash?: string } | undefined
  const inviter = launch?.inviter || launch?.inviter_hash
  if (inviter) {
    uni.setStorageSync('inviter-hash', String(inviter))
    claimInvite(String(inviter))
  }
  pullInviteBonus()
})

onError((error) => {
  const wxAny = (globalThis as { wx?: { getRealtimeLogManager?: () => { error: (msg: string) => void } } }).wx
  wxAny?.getRealtimeLogManager?.().error(String(error))
})

onPageNotFound(() => {
  uni.switchTab({ url: '/pages/home' })
})
</script>

<style lang="scss">
@import './styles/app.scss';
</style>
