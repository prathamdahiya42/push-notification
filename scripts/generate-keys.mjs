import crypto from "crypto";
import webpush from "web-push";

const vapid = webpush.generateVAPIDKeys();
const jwtSecret = crypto.randomBytes(32).toString("hex");
const cronSecret = crypto.randomBytes(32).toString("hex");

console.log("\n=== PingBox Keys (copy into .env.local and Vercel Environment Variables) ===\n");
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${vapid.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${vapid.privateKey}`);
console.log("VAPID_SUBJECT=mailto:your-email@example.com");
console.log(`JWT_SECRET=${jwtSecret}`);
console.log(`CRON_SECRET=${cronSecret}`);
console.log("\nAlso add from Supabase (Project Settings -> API):");
console.log("NEXT_PUBLIC_SUPABASE_URL=");
console.log("NEXT_PUBLIC_SUPABASE_ANON_KEY=");
console.log("SUPABASE_SERVICE_ROLE_KEY=");
console.log("ADMIN_PASSWORD=your-strong-admin-password\n");
