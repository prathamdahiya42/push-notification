import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json({ error: "Invalid notification ID" }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();

    // Check if scheduled -> mark cancelled or delete if query ?mode=cancel
    const url = new URL(request.url);
    const mode = url.searchParams.get("mode");

    if (mode === "cancel") {
      const { error } = await supabase
        .from("notifications")
        .update({ status: "cancelled" })
        .eq("id", params.id)
        .eq("status", "scheduled");

      if (error) {
        return NextResponse.json({ error: "Failed to cancel" }, { status: 500 });
      }
      return NextResponse.json({ ok: true, cancelled: true });
    }

    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("id", params.id);

    if (error) {
      return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/notifications/:id]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
