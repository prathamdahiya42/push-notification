/**
 * Cleans a VAPID public key string (removes accidental whitespace, newlines, or quotes)
 * and converts it from URL-safe base64 to a Uint8Array for PushManager.subscribe().
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const cleaned = base64String.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
  const padding = "=".repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  if (outputArray.length !== 65 || outputArray[0] !== 0x04) {
    throw new Error(
      `Invalid VAPID public key format (got ${outputArray.length} bytes, expected 65). Check NEXT_PUBLIC_VAPID_PUBLIC_KEY in Vercel and redeploy.`
    );
  }
  return outputArray;
}

export function keysEqual(
  a: ArrayBuffer | null | undefined,
  b: Uint8Array
): boolean {
  if (!a) return false;
  const view = new Uint8Array(a);
  if (view.length !== b.length) return false;
  for (let i = 0; i < view.length; i++) {
    if (view[i] !== b[i]) return false;
  }
  return true;
}
