<script setup lang="ts">
import { onError, onLaunch, onPageNotFound } from '@dcloudio/uni-app'
import { useLedger } from '@/stores/ledger'
import { usePrefs } from '@/stores/prefs'
import { loadRemote } from '@/services/quota'

function migrateStorage() {
  const current = uni.getStorageSync('prefs-v2')
  if (current) return
  const previous = uni.getStorageSync('prefs-v1')
  if (previous) uni.setStorageSync('prefs-v2', previous)
}

onLaunch((query) => {
  migrateStorage()
  usePrefs().hydrate()
  useLedger().hydrate()
  loadRemote()
  const updater = uni.getUpdateManager?.()
  updater?.onUpdateReady?.(() => updater.applyUpdate())
  const launch = query as { inviter_hash?: string } | undefined
  if (launch?.inviter_hash) uni.setStorageSync('inviter-hash', String(launch.inviter_hash))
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
