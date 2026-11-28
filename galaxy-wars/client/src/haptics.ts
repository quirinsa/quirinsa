// Haptics via Capacitor on device, navigator.vibrate on the web. Throttled.
type Strength = 'light' | 'medium' | 'heavy';
let last = 0;
import { settings } from './settings';
let enabled = settings.haptics;
let native: any = null;

export function setHaptics(on: boolean) {
  enabled = on;
}

if ((window as any).Capacitor?.isNativePlatform?.()) {
  import('@capacitor/haptics').then((m) => (native = m)).catch(() => {});
}

export function haptic(s: Strength) {
  if (!enabled) return;
  const now = performance.now();
  if (now - last < (s === 'light' ? 120 : 60)) return;
  last = now;
  if (native) {
    native.Haptics.impact({ style: s === 'light' ? native.ImpactStyle.Light : s === 'medium' ? native.ImpactStyle.Medium : native.ImpactStyle.Heavy });
  } else if (s !== 'light' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(s === 'heavy' ? 40 : 15);
    } catch {
      /* ignore */
    }
  }
}
