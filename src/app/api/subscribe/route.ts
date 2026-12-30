import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { subscribeSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { detectDeviceType } from "@/lib/device";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // Basic spam protection: 20 subscribe/rename requests per IP per 10 minutes
  const ip = getClientIp(request);
  const rl = checkRateLimit(`subscribe:${ip}`, 20, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again in a few minutes." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid subscription data" },
      { status: 400 }
    );
  }

  const { subscription, name } = parsed.data;
  const userAgent = request.headers.get("user-agent") || null;
  const deviceType = detectDeviceType(userAgent);

  try {
    const supabase = getSupabaseAdmin();

    // If the client sends an explicit name (including null only when omitted? Here
    // we preserve existing name if name is undefined in payload, or update if provided).
    const payloadRecord: Record<string, unknown> = {
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      user_agent: userAgent,
      device_type: deviceType,
    };

    // Only overwrite `name` when the user actually provided one (or explicitly sent name key)
    if (name !== null) {
      payloadRecord.name = name;
    }

    const { data, error } = await supabase
      .from("subscribers")
      .upsert(payloadRecord, { onConflict: "endpoint" })
      .select("id, name, device_type, created_at")
      .single();

    if (error) {
      console.error("[/api/subscribe] Supabase error:", error);
      return NextResponse.json(
        { error: "Could not save subscription" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, subscriber: data }, { status: 200 });
  } catch (err) {
    console.error("[/api/subscribe] Unexpected error:", err);
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }
}
