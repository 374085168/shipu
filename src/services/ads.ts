import type { RemoteConfig } from '@/config/runtime'

class AdSingleton {
  private shown = false

  status(config: RemoteConfig) {
    if (!config.enable_ads) return 'off'
    if (this.shown) return 'shown'
    return 'ready'
  }

  present(config: RemoteConfig) {
    if (!config.enable_ads) return { code: 'ADS_OFF' as const }
    if (this.shown) return { code: 'ADS_ONCE' as const }
    this.shown = true
    return { code: 'MOCK_IMPRESSION' as const }
  }

  reset() {
    this.shown = false
  }
}

export const ads = new AdSingleton()
