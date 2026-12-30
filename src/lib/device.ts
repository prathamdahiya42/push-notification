import type { DeviceType } from "./types";

export function detectDeviceType(userAgent: string | null | undefined): DeviceType {
  if (!userAgent) return "Desktop";
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "iOS";
  if (/android/.test(ua)) return "Android";
  return "Desktop";
}
