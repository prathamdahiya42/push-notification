# PingBox

A fast, mobile-first Web Push Notification app built with **Next.js 14 (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (Postgres + Realtime)**, and **web-push (VAPID)**.

- **Friend page (`/`)**: One clean button (**Enable Notifications**) with an optional device/person name so you can send a notification to just one specific device if you want. Also supports renaming the device later right from `/`.
- **Admin panel (`/admin`)**: Phone-first PWA with dark mode by default (plus light toggle), live notification preview, audience selector (Everyone / Group / One person), live Realtime send counters, subscribers manager, groups, templates, history, and scheduling.

---

## 1. Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Generate PWA icons (already pre-generated in /public)
npm run generate-icons

# 3. Generate VAPID keys, JWT_SECRET, and CRON_SECRET
npm run generate-keys
```

Copy `.env.example` to `.env.local` and fill in every value:

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:you@example.com

NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...

ADMIN_PASSWORD=your-strong-admin-password
JWT_SECRET=...
CRON_SECRET=...
```

Start the dev server:

```bash
npm run dev
```

- Friend page: `http://localhost:3000`
- Admin panel: `http://localhost:3000/admin`

> Push notifications work on `localhost` without HTTPS, and require **HTTPS** everywhere else (Vercel provides HTTPS automatically).

---

## 2. Supabase Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**.
3. Paste the entire contents of [`supabase/schema.sql`](./supabase/schema.sql) and click **Run**.
   - Creates `groups`, `subscribers`, `notifications`, and `templates`.
   - Enables Row Level Security (RLS) so private keys/endpoints are never exposed to the browser.
   - Enables **Supabase Realtime** on `public.notifications` for live sent/failed/removed counters.
   - Seeds starter groups: `Class`, `Hostel`, `Close Friends`.
4. Copy your credentials from **Project Settings → API** into `.env.local` and Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL` (Project URL)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (anon public key)
   - `SUPABASE_SERVICE_ROLE_KEY` (service_role secret key — server only!)

---

## 3. Deploy to Vercel

1. Push this repository to GitHub (`.env.local` is already gitignored).
2. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import your repo.
3. Add **all 9 environment variables** from `.env.local` in Vercel **Settings → Environment Variables**.
4. Click **Deploy**.
5. Once live, your URL will look like `https://your-app.vercel.app`.
   - Share `https://your-app.vercel.app/` with friends.
   - Open `https://your-app.vercel.app/admin` on your phone and **Add to Home Screen** to install PingBox Admin as a standalone app.

---

## 4. Scheduled Notifications (Free Every-Minute Cron)

Vercel Hobby only runs crons once per day, so trigger the scheduler every minute using [cron-job.org](https://cron-job.org) (free):

1. Create a free account at `cron-job.org`.
2. Click **Create Cronjob**:
   - **URL**: `https://your-app.vercel.app/api/cron/send-scheduled`
   - **Method**: `GET`
   - **Schedule**: Every 1 minute (`* * * * *`)
   - **Headers**: add `Authorization` with value `Bearer YOUR_CRON_SECRET` (matching your `CRON_SECRET` env var)
3. Save & enable.

---

## 5. Testing on Android & iPhone

### Android (Chrome / Edge / Brave)
1. Open `https://your-app.vercel.app/` on your phone.
2. (Optional) Enter your device name, e.g. `Pratham's Phone`.
3. Tap **Enable Notifications** → **Allow**.
4. Open `/admin`, go to **Send**, pick **One person** → select `Pratham's Phone`, send a test ping. It should arrive almost instantly.

### iPhone (iOS 16.4+)
Apple only supports Web Push for **installed Home Screen PWAs**:
1. Open `https://your-app.vercel.app/` in **Safari**.
2. Tap **Share** (box with arrow up) → **Add to Home Screen** → **Add**.
3. Open **PingBox** from your Home Screen (NOT Safari).
4. (Optional) Enter a device name, tap **Enable Notifications** → **Allow**.
5. Send a test ping from `/admin`.

---

## 6. Security Notes

- All `/api/admin/*` routes verify a signed `httpOnly`, `secure`, `sameSite=strict` JWT cookie (`jose`).
- Login attempts and `/api/subscribe` are rate-limited per IP.
- All request payloads are validated with `zod`, and URLs are restricted to `http:` / `https:`.
- `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, `JWT_SECRET`, and `CRON_SECRET` are strictly server-only.
- Expired subscriptions (`404` / `410`) are automatically deleted during dispatch.
