/** Reviewers can walk every page without cloud secrets. */
export const MOCK_MODE = true

export const ANALYTICS_EVENTS = [
  'onboarding_done',
  'food_search',
  'search_empty',
  'meal_logged',
  'scan_triggered',
  'scan_fallback_busy',
  'rescue_opened',
  'ad_reward_request',
  'ad_reward_ended',
  'paywall_view',
  'pay_success',
  'share_card_sent',
] as const

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number]

export interface RemoteConfig {
  enable_ads: boolean
  enable_pay: boolean
  vision_enabled: boolean
  daily_vision_quota: number
  disclaimer_version: string
  lucky_free_ad_limit: number
  vision_model: string
  vision_prompt_meal: string
  vision_prompt_ingredient: string
  announcement: string
  force_min_version: string
}

export const DEFAULT_REMOTE: RemoteConfig = {
  enable_ads: false,
  enable_pay: false,
  vision_enabled: true,
  daily_vision_quota: 1,
  disclaimer_version: '2026-12',
  lucky_free_ad_limit: 2,
  vision_model: 'glm-4.6v-flash',
  vision_prompt_meal: '',
  vision_prompt_ingredient: '',
  announcement: '',
  force_min_version: '',
}
