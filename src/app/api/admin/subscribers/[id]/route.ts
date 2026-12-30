import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { subscriberPatchSchema, uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json({ error: "Invalid subscriber ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = subscriberPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload" },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.group_id !== undefined) updates.group_id = parsed.data.group_id;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("subscribers")
      .update(updates)
      .eq("id", params.id)
      .select("id, name, group_id, user_agent, device_type, created_at, groups(id, name)")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Subscriber not found" },
        { status: error ? 500 : 404 }
      );
    }

    const groupObj = Array.isArray(data.groups) ? data.groups[0] : data.groups;
    return NextResponse.json({
      subscriber: {
        id: data.id,
        name: data.name,
        group_id: data.group_id,
        group_name: groupObj?.name || null,
        device_type: data.device_type,
        user_agent: data.user_agent,
        created_at: data.created_at,
      },
    });
  } catch (err) {
    console.error("[PATCH /api/admin/subscribers/:id]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json({ error: "Invalid subscriber ID" }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("subscribers")
      .delete()
      .eq("id", params.id);

    if (error) {
      return NextResponse.json(
        { error: "Failed to delete subscriber" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/subscribers/:id]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
