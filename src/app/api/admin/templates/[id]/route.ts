import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { templateSchema, uuidSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json({ error: "Invalid template ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = templateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid template" },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("templates")
      .update({
        title: parsed.data.title,
        body: parsed.data.body,
        url: parsed.data.url || null,
      })
      .eq("id", params.id)
      .select("id, title, body, url, created_at")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    return NextResponse.json({ template: data });
  } catch (err) {
    console.error("[PATCH /api/admin/templates/:id]", err);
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
    return NextResponse.json({ error: "Invalid template ID" }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("templates")
      .delete()
      .eq("id", params.id);

    if (error) {
      return NextResponse.json({ error: "Failed to delete template" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/templates/:id]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
