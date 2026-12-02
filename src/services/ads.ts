import type { RemoteConfig } from '@/config/runtime'
import { MOCK_MODE } from '@/config/runtime'
import { DEPLOY } from '@/config/deploy'

type CloseResult = { isEnded?: boolean }

export type AdResult = {
  code: 'ADS_OFF' | 'ADS_ONCE' | 'MOCK_IMPRESSION' | 'REWARDED' | 'LUCKY_PASS' | 'NO_FILL'
  ended?: boolean
}

interface RewardedAd {
  onClose: (cb: (res: CloseResult) => void) => void
  onError: (cb: () => void) => void
  show: () => Promise<void>
  load: () => Promise<void>
}

class AdSingleton {
  private shown = false
  private lucky = 0
  private video: RewardedAd | null = null
  private bound = false
  private pendingResolve: ((res: AdResult) => void) | null = null

  status(config: RemoteConfig) {
    if (!config.enable_ads) return 'off'
    if (this.shown) return 'shown'
    return 'ready'
  }

  async present(config: RemoteConfig): Promise<AdResult> {
    if (!config.enable_ads) return { code: 'ADS_OFF' }
    const wxAny = (globalThis as { wx?: { createRewardedVideoAd?: (opt: { adUnitId: string }) => RewardedAd } }).wx
    if (!wxAny?.createRewardedVideoAd) {
      if (MOCK_MODE) {
        this.shown = true
        return { code: 'MOCK_IMPRESSION', ended: true }
      }
      return this.luckyPass()
    }
    if (!this.video) {
      this.video = wxAny.createRewardedVideoAd({ adUnitId: DEPLOY.AD_UNIT_REWARDED || 'adunit-reward-local' })
    }
    if (!this.bound && this.video) {
      this.video.onClose((res) => {
        const resolve = this.pendingResolve
        this.pendingResolve = null
        if (!resolve) return
        if (res && res.isEnded === true) {
          this.shown = true
          resolve({ code: 'REWARDED', ended: true })
        } else resolve({ code: 'NO_FILL', ended: false })
      })
      this.video.onError(() => {
        const resolve = this.pendingResolve
        this.pendingResolve = null
        resolve?.(this.luckyPass())
      })
      this.bound = true
    }
    return new Promise((resolve) => {
      this.pendingResolve = resolve
      const ad = this.video
      if (!ad) {
        this.pendingResolve = null
        resolve(this.luckyPass())
        return
      }
      ad.show().catch(() => ad.load().then(() => ad.show())).catch(() => {
        const pending = this.pendingResolve
        this.pendingResolve = null
        pending?.(this.luckyPass())
      })
    })
  }

  private luckyPass(): AdResult {
    if (this.lucky >= 2) return { code: 'NO_FILL', ended: false }
    this.lucky += 1
    this.shown = true
    return { code: 'LUCKY_PASS', ended: true }
  }

  reset() {
    this.shown = false
    this.pendingResolve = null
    this.video = null
    this.bound = false
  }
}

export const ads = new AdSingleton()
