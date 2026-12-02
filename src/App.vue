<script setup lang="ts">
import { onLaunch } from '@dcloudio/uni-app'
import { useLedger } from '@/stores/ledger'
import { usePrefs } from '@/stores/prefs'

onLaunch(() => {
  usePrefs().hydrate()
  useLedger().hydrate()
})
</script>

<style lang="scss">
@import './styles/app.scss';
</style>
