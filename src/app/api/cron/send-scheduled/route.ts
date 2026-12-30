import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { dispatchNotification } from "@/lib/push";
import type { AudienceType } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Triggered every minute by a free external cron (e.g. cron-job.org).
 * Protected by CRON_SECRET via either:
 *   - Authorization: Bearer <CRON_SECRET>
 *   - x-cron-secret: <CRON_SECRET>
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "CRON_SECRET not configured" },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const customHeader = request.headers.get("x-cron-secret")?.trim() || "";
  const provided = bearerToken || customHeader;

  if (!provided || !safeEqual(provided, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const { data: due, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("status", "scheduled")
      .lte("scheduled_for", nowIso)
      .order("scheduled_for", { ascending: true })
      .limit(10);

    if (error) {
      console.error("[cron/send-scheduled] query error:", error);
      return NextResponse.json({ error: "Database query failed" }, { status: 500 });
    }

    if (!due || due.length === 0) {
      return NextResponse.json({ ok: true, processed: 0 });
    }

    const summary = [];
    for (const item of due) {
      // Atomically claim the row so overlapping cron calls don't double-send
      const { data: claimed } = await supabase
        .from("notifications")
        .update({ status: "sending" })
        .eq("id", item.id)
        .eq("status", "scheduled")
        .select("id")
        .maybeSingle();

      if (!claimed) continue;

      const result = await dispatchNotification(
        item.id,
        {
          title: item.title,
          body: item.body,
          url: item.url,
          image: item.image,
        },
        item.audience_type as AudienceType,
        item.audience_id
      );

      summary.push({ id: item.id, ...result });
    }

    return NextResponse.json({ ok: true, processed: summary.length, summary });
  } catch (err) {
    console.error("[cron/send-scheduled] unexpected error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
