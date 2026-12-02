export function tap() {
  // #ifdef MP-WEIXIN
  uni.vibrateShort({ type: 'light' })
  // #endif
  // #ifndef MP-WEIXIN
  try {
    navigator.vibrate?.(12)
  } catch {
    /* browsers may reject without a gesture */
  }
  // #endif
}
