import type { RemoteConfig } from '@/config/runtime'
import { MOCK_MODE } from '@/config/runtime'

type CloseResult = { isEnded?: boolean }

class AdSingleton {
  private shown = false
  private lucky = 0
  private video: { onClose: (cb: (res: CloseResult) => void) => void; onError: (cb: () => void) => void; show: () => Promise<void>; offClose?: () => void } | null = null
  private closeBound = false

  status(config: RemoteConfig) {
    if (!config.enable_ads) return 'off'
    if (this.shown) return 'shown'
    return 'ready'
  }

  async present(config: RemoteConfig): Promise<{ code: 'ADS_OFF' | 'ADS_ONCE' | 'MOCK_IMPRESSION' | 'REWARDED' | 'LUCKY_PASS' | 'NO_FILL'; ended?: boolean }> {
    if (!config.enable_ads) return { code: 'ADS_OFF' }
    if (MOCK_MODE) {
      this.shown = true
      return { code: 'MOCK_IMPRESSION', ended: true }
    }
    const wxAny = (globalThis as { wx?: { createRewardedVideoAd?: (opt: { adUnitId: string }) => AdSingleton['video'] } }).wx
    if (!wxAny?.createRewardedVideoAd) {
      return this.luckyPass()
    }
    if (!this.video) {
      this.video = wxAny.createRewardedVideoAd({ adUnitId: 'adunit-reward-local' })
    }
    return new Promise((resolve) => {
      const onClose = (res: CloseResult) => {
        if (res && res.isEnded === true) {
          this.shown = true
          resolve({ code: 'REWARDED', ended: true })
        } else resolve({ code: 'NO_FILL', ended: false })
      }
      if (!this.closeBound && this.video) {
        this.video.onClose(onClose)
        this.video.onError(() => resolve(this.luckyPass()))
        this.closeBound = true
      }
      this.video?.show().catch(() => resolve(this.luckyPass()))
    })
  }

  private luckyPass() {
    if (this.lucky >= 2) return { code: 'NO_FILL' as const, ended: false }
    this.lucky += 1
    this.shown = true
    return { code: 'LUCKY_PASS' as const, ended: true }
  }

  reset() {
    this.shown = false
  }
}

export const ads = new AdSingleton()
