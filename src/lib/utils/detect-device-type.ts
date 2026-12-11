export type DeviceType = 'mobile' | 'desktop' | 'tablet';

const MOBILE_BREAKPOINT = 768;
const TABLET_BREAKPOINT = 1024;

function isTabletDevice(ua: string): boolean {
  const isTabletUA = /(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua);
  const isIpadOS =
    /macintosh/i.test(ua) && navigator.maxTouchPoints && navigator.maxTouchPoints > 1;
  return isTabletUA || !!isIpadOS;
}

function isMobileDevice(ua: string): boolean {
  return /Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(
    ua,
  );
}

function detectDeviceByScreenWidth(width: number): DeviceType {
  if (width < MOBILE_BREAKPOINT) {
    return 'mobile';
  }
  if (width < TABLET_BREAKPOINT) {
    return 'tablet';
  }
  return 'desktop';
}

// Device type with tablet detection (user agent first, the window width as fallback). Shared by the
// booking analytics and the Hajj analytics.
export function detectDeviceType(): DeviceType {
  if (typeof window === 'undefined') {
    return 'desktop';
  }
  const ua = navigator.userAgent;
  if (isTabletDevice(ua)) {
    return 'tablet';
  }
  if (isMobileDevice(ua)) {
    return 'mobile';
  }
  return detectDeviceByScreenWidth(window.innerWidth);
}
