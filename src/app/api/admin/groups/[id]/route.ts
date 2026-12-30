import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { groupSchema, uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json({ error: "Invalid group ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = groupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid group name" },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("groups")
      .update({ name: parsed.data.name })
      .eq("id", params.id)
      .select("id, name, created_at")
      .single();

    if (error || !data) {
      const isDuplicate = error?.code === "23505";
      return NextResponse.json(
        { error: isDuplicate ? "Group name already exists" : "Group not found" },
        { status: isDuplicate ? 409 : 404 }
      );
    }

    return NextResponse.json({ group: data });
  } catch (err) {
    console.error("[PATCH /api/admin/groups/:id]", err);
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
    return NextResponse.json({ error: "Invalid group ID" }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("groups").delete().eq("id", params.id);
    if (error) {
      return NextResponse.json({ error: "Failed to delete group" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/groups/:id]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
