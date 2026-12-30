import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const unauthorized = await requireAdminApi(request);
  if (unauthorized) return unauthorized;

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("subscribers")
      .select("id, name, group_id, user_agent, device_type, created_at, groups(id, name)")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[GET /api/admin/subscribers]", error);
      return NextResponse.json(
        { error: "Failed to load subscribers" },
        { status: 500 }
      );
    }

    const subscribers = (data || []).map((row) => {
      const groupObj = Array.isArray(row.groups) ? row.groups[0] : row.groups;
      return {
        id: row.id,
        name: row.name,
        group_id: row.group_id,
        group_name: groupObj?.name || null,
        device_type: row.device_type,
        user_agent: row.user_agent,
        created_at: row.created_at,
      };
    });

    return NextResponse.json({ subscribers, total: subscribers.length });
  } catch (err) {
    console.error("[GET /api/admin/subscribers]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
