/**
 * Trigger a short haptic tap via the Vibration API, when available.
 * Silently does nothing in browsers without `navigator.vibrate`
 * (e.g. most desktops) or when vibration is denied.
 */
export const vibrate = (pattern: number | number[] = 10): void => {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore platforms that reject vibration requests.
  }
};
