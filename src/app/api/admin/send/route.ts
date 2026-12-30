import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { dispatchNotification, fetchAudienceSubscribers } from "@/lib/push";
import { sendNotificationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = sendNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid notification payload" },
      { status: 400 }
    );
  }

  const { title, body: message, url, image, audience_type, audience_id, scheduled_for } =
    parsed.data;

  try {
    const supabase = getSupabaseAdmin();

    // Scheduled notification: store for cron trigger
    if (scheduled_for) {
      const scheduledDate = new Date(scheduled_for);
      if (isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now() - 30_000) {
        return NextResponse.json(
          { error: "Scheduled time must be in the future" },
          { status: 400 }
        );
      }

      const targets = await fetchAudienceSubscribers(audience_type, audience_id);

      const { data: notification, error } = await supabase
        .from("notifications")
        .insert({
          title,
          body: message,
          url: url || null,
          image: image || null,
          audience_type,
          audience_id: audience_type === "all" ? null : audience_id || null,
          status: "scheduled",
          total_count: targets.length,
          sent_count: 0,
          failed_count: 0,
          removed_count: 0,
          scheduled_for: scheduledDate.toISOString(),
        })
        .select("*")
        .single();

      if (error || !notification) {
        console.error("[/api/admin/send] schedule insert error:", error);
        return NextResponse.json(
          { error: "Failed to schedule notification" },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        scheduled: true,
        notification,
      });
    }

    // Immediate send: create row first so Supabase Realtime can track live progress
    const { data: notification, error: insertError } = await supabase
      .from("notifications")
      .insert({
        title,
        body: message,
        url: url || null,
        image: image || null,
        audience_type,
        audience_id: audience_type === "all" ? null : audience_id || null,
        status: "sending",
        total_count: 0,
        sent_count: 0,
        failed_count: 0,
        removed_count: 0,
      })
      .select("*")
      .single();

    if (insertError || !notification) {
      console.error("[/api/admin/send] insert error:", insertError);
      return NextResponse.json(
        { error: "Failed to create notification record" },
        { status: 500 }
      );
    }

    // Dispatch in parallel batches (concurrency 50). Each batch updates the DB row
    // so the admin UI's Supabase Realtime subscription ticks up live.
    const result = await dispatchNotification(
      notification.id,
      { title, body: message, url, image },
      audience_type,
      audience_type === "all" ? null : audience_id || null
    );

    const { data: finalNotification } = await supabase
      .from("notifications")
      .select("*")
      .eq("id", notification.id)
      .single();

    return NextResponse.json({
      ok: true,
      scheduled: false,
      result,
      notification: finalNotification || {
        ...notification,
        total_count: result.total,
        sent_count: result.sent,
        failed_count: result.failed,
        removed_count: result.removed,
        status: result.sent === 0 && result.failed > 0 ? "failed" : "sent",
        sent_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("[/api/admin/send] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send notification" },
      { status: 500 }
    );
  }
}
