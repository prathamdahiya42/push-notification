import { z } from "zod";

/**
 * Allows only safe http/https URLs (or empty string -> null).
 * Rejects javascript:, data:, vbscript:, etc.
 */
export function sanitizeHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

const optionalUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .nullable()
  .transform((val) => (val ? val : null))
  .refine(
    (val) => {
      if (!val) return true;
      return sanitizeHttpUrl(val) !== null;
    },
    { message: "URL must start with http:// or https://" }
  )
  .transform((val) => (val ? sanitizeHttpUrl(val) : null));

export const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z
      .string()
      .url()
      .max(2000)
      .refine(
        (val) => val.startsWith("https://") || val.startsWith("http://localhost"),
        { message: "Invalid push endpoint" }
      ),
    keys: z.object({
      p256dh: z.string().min(10).max(500),
      auth: z.string().min(6).max(500),
    }),
  }),
  name: z
    .string()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => {
      if (!v) return null;
      const cleaned = sanitizeText(v, 80);
      return cleaned.length > 0 ? cleaned : null;
    }),
});

export const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(2000),
});

export const loginSchema = z.object({
  password: z.string().min(1, "Password is required").max(200),
});

export const sendNotificationSchema = z
  .object({
    title: z
      .string()
      .min(1, "Title is required")
      .max(120, "Title is too long (max 120 chars)")
      .transform((v) => sanitizeText(v, 120)),
    body: z
      .string()
      .min(1, "Message is required")
      .max(500, "Message is too long (max 500 chars)")
      .transform((v) => sanitizeText(v, 500)),
    url: optionalUrlSchema,
    image: optionalUrlSchema,
    audience_type: z.enum(["all", "group", "person"]),
    audience_id: z.string().uuid().optional().nullable(),
    scheduled_for: z.string().datetime().optional().nullable(),
  })
  .refine(
    (data) => {
      if (data.audience_type === "all") return true;
      return Boolean(data.audience_id);
    },
    {
      message: "Please select a target group or person",
      path: ["audience_id"],
    }
  );

export const subscriberPatchSchema = z.object({
  name: z
    .string()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined) return undefined;
      if (v === null) return null;
      const cleaned = sanitizeText(v, 80);
      return cleaned.length > 0 ? cleaned : null;
    }),
  group_id: z.string().uuid().optional().nullable(),
});

export const groupSchema = z.object({
  name: z
    .string()
    .min(1, "Group name is required")
    .max(60, "Max 60 characters")
    .transform((v) => sanitizeText(v, 60)),
});

export const templateSchema = z.object({
  title: z
    .string()
    .min(1, "Title is required")
    .max(120)
    .transform((v) => sanitizeText(v, 120)),
  body: z
    .string()
    .min(1, "Message is required")
    .max(500)
    .transform((v) => sanitizeText(v, 500)),
  url: optionalUrlSchema,
});

export const uuidSchema = z.string().uuid();
