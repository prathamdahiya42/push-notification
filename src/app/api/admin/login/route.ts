import { NextResponse } from "next/server";
import { safeEqual, setAdminCookie, signAdminToken } from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // Strict brute-force protection: 8 attempts per IP per 15 minutes
  const ip = getClientIp(request);
  const rl = checkRateLimit(`admin-login:${ip}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Too many login attempts. Try again in ${rl.retryAfterSeconds}s.`,
      },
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter the admin password" },
      { status: 400 }
    );
  }

  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) {
    return NextResponse.json(
      { error: "ADMIN_PASSWORD is not configured on the server" },
      { status: 500 }
    );
  }

  if (!safeEqual(parsed.data.password, adminPassword)) {
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
  }

  try {
    const token = await signAdminToken();
    const res = NextResponse.json({ ok: true });
    setAdminCookie(res, token);
    return res;
  } catch (err) {
    console.error("[/api/admin/login] JWT error:", err);
    return NextResponse.json(
      { error: "JWT_SECRET is not configured properly on the server" },
      { status: 500 }
    );
  }
}
