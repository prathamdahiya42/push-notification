import webpush, { type WebPushError } from "web-push";
import { getSupabaseAdmin } from "./supabase";
import type { AudienceType, Subscriber } from "./types";

const BATCH_SIZE = 50; // Parallel concurrency limit
const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const MAX_PAYLOAD_BYTES = 3072; // Keep payload well under ~3 KB

let vapidInitialized = false;

function ensureVapid() {
  if (vapidInitialized) return;
  const clean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "");
  const publicKey = clean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = clean(process.env.VAPID_PRIVATE_KEY);
  const subject = clean(process.env.VAPID_SUBJECT) || "mailto:admin@pingbox.local";

  if (!publicKey || !privateKey) {
    throw new Error(
      "VAPID keys missing. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY."
    );
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidInitialized = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string | null;
  image?: string | null;
  notificationId?: string;
}

export interface DispatchResult {
  total: number;
  sent: number;
  failed: number;
  removed: number;
}

/**
 * Serializes and bounds the JSON payload to stay under ~3 KB.
 */
function buildPayload(input: PushPayload): string {
  const payloadObj: Record<string, string> = {
    title: input.title,
    body: input.body,
    url: input.url || "/",
    icon: "/icon-192.png",
    badge: "/icon-badge-96.png",
  };
  if (input.image) payloadObj.image = input.image;
  if (input.notificationId) payloadObj.id = input.notificationId;

  let json = JSON.stringify(payloadObj);
  if (Buffer.byteLength(json, "utf8") > MAX_PAYLOAD_BYTES) {
    // Drop optional image first if too big
    delete payloadObj.image;
    json = JSON.stringify(payloadObj);
  }
  if (Buffer.byteLength(json, "utf8") > MAX_PAYLOAD_BYTES) {
    payloadObj.body = payloadObj.body.slice(0, 240) + "…";
    json = JSON.stringify(payloadObj);
  }
  return json;
}

/**
 * Loads target subscribers for everyone / group / specific person.
 */
export async function fetchAudienceSubscribers(
  audienceType: AudienceType,
  audienceId?: string | null
): Promise<Subscriber[]> {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("subscribers")
    .select("id, endpoint, p256dh, auth, name, group_id, user_agent, device_type, created_at");

  if (audienceType === "group" && audienceId) {
    query = query.eq("group_id", audienceId);
  } else if (audienceType === "person" && audienceId) {
    query = query.eq("id", audienceId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch subscribers: ${error.message}`);
  }
  return (data || []) as Subscriber[];
}

/**
 * Dispatches a Web Push notification to all target subscribers in parallel batches
 * (concurrency 50) using urgency: "high" and TTL: 24h for near real-time delivery.
 * Automatically deletes expired (404/410) subscriptions and updates the notifications
 * row after each batch so Supabase Realtime ticks counters live in the admin UI.
 */
export async function dispatchNotification(
  notificationId: string,
  payloadInput: PushPayload,
  audienceType: AudienceType,
  audienceId?: string | null
): Promise<DispatchResult> {
  ensureVapid();
  const supabase = getSupabaseAdmin();

  const subscribers = await fetchAudienceSubscribers(audienceType, audienceId);
  const total = subscribers.length;

  await supabase
    .from("notifications")
    .update({
      status: total === 0 ? "sent" : "sending",
      total_count: total,
      sent_count: 0,
      failed_count: 0,
      removed_count: 0,
      ...(total === 0 ? { sent_at: new Date().toISOString() } : {}),
    })
    .eq("id", notificationId);

  if (total === 0) {
    return { total: 0, sent: 0, failed: 0, removed: 0 };
  }

  const payload = buildPayload({ ...payloadInput, notificationId });
  const pushOptions: webpush.RequestOptions = {
    TTL: DEFAULT_TTL_SECONDS,
    urgency: "high",
    headers: {
      Urgency: "high",
    },
  };

  let sent = 0;
  let failed = 0;
  let removed = 0;
  const expiredIds: string[] = [];

  for (let i = 0; i < subscribers.length; i += BATCH_SIZE) {
    const batch = subscribers.slice(i, i + BATCH_SIZE);

    const results = await Promise.allSettled(
      batch.map((sub) =>
        webpush
          .sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payload,
            pushOptions
          )
          .then(() => ({ id: sub.id, ok: true as const }))
      )
    );

    for (let j = 0; j < results.length; j++) {
      const r = results[j];
      if (r.status === "fulfilled") {
        sent += 1;
      } else {
        const err = r.reason as Partial<WebPushError> | undefined;
        const statusCode = err?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          removed += 1;
          expiredIds.push(batch[j].id);
        } else {
          failed += 1;
        }
      }
    }

    // Push incremental progress update so Supabase Realtime ticks up live
    const isLastBatch = i + BATCH_SIZE >= subscribers.length;
    await supabase
      .from("notifications")
      .update({
        sent_count: sent,
        failed_count: failed,
        removed_count: removed,
        ...(isLastBatch
          ? {
              status: sent === 0 && failed > 0 ? "failed" : "sent",
              sent_at: new Date().toISOString(),
            }
          : {}),
      })
      .eq("id", notificationId);
  }

  // Delete expired/unsubscribed endpoints (404 / 410) in one query
  if (expiredIds.length > 0) {
    await supabase.from("subscribers").delete().in("id", expiredIds);
  }

  return { total, sent, failed, removed };
}
