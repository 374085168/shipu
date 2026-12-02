import { ANALYTICS_EVENTS, MOCK_MODE, type AnalyticsEvent } from '@/config/runtime'

const seen = new Set<string>()

export function track(event: AnalyticsEvent, payload: Record<string, string | number> = {}) {
  if (!ANALYTICS_EVENTS.includes(event)) return
  const line = { event, payload, at: Date.now(), mock: MOCK_MODE }
  seen.add(event)
  // #ifdef MP-WEIXIN
  const wxAny = (globalThis as { wx?: { reportEvent?: (name: string, data: Record<string, string | number>) => void } }).wx
  if (!MOCK_MODE && wxAny?.reportEvent) wxAny.reportEvent(event, payload)
  // #endif
  if (MOCK_MODE) uni.setStorageSync('analytics-last', line)
}

export function trackedEvents() {
  return [...seen]
}
