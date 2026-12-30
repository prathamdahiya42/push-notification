import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { groupSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  try {
    const supabase = getSupabaseAdmin();
    const [{ data: groups, error }, { data: subs }] = await Promise.all([
      supabase.from("groups").select("id, name, created_at").order("name", { ascending: true }),
      supabase.from("subscribers").select("group_id"),
    ]);

    if (error) {
      return NextResponse.json({ error: "Failed to load groups" }, { status: 500 });
    }

    const counts = new Map<string, number>();
    for (const row of subs || []) {
      if (row.group_id) {
        counts.set(row.group_id, (counts.get(row.group_id) || 0) + 1);
      }
    }

    const enriched = (groups || []).map((g) => ({
      ...g,
      subscriber_count: counts.get(g.id) || 0,
    }));

    return NextResponse.json({ groups: enriched });
  } catch (err) {
    console.error("[GET /api/admin/groups]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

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
      .insert({ name: parsed.data.name })
      .select("id, name, created_at")
      .single();

    if (error) {
      const isDuplicate = error.code === "23505";
      return NextResponse.json(
        { error: isDuplicate ? "A group with that name already exists" : "Failed to create group" },
        { status: isDuplicate ? 409 : 500 }
      );
    }

    return NextResponse.json(
      { group: { ...data, subscriber_count: 0 } },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/admin/groups]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
