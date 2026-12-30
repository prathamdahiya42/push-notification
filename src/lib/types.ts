export type DeviceType = "Android" | "iOS" | "Desktop";
export type AudienceType = "all" | "group" | "person";
export type NotificationStatus =
  | "scheduled"
  | "sending"
  | "sent"
  | "failed"
  | "cancelled";

export interface Group {
  id: string;
  name: string;
  created_at: string;
  subscriber_count?: number;
}

export interface Subscriber {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  name: string | null;
  group_id: string | null;
  user_agent: string | null;
  device_type: DeviceType;
  created_at: string;
  groups?: { id: string; name: string } | null;
}

// Safe client-facing subscriber shape (omits raw push keys/endpoint when not needed)
export interface SubscriberSummary {
  id: string;
  name: string | null;
  group_id: string | null;
  group_name: string | null;
  device_type: DeviceType;
  user_agent: string | null;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  title: string;
  body: string;
  url: string | null;
  image: string | null;
  audience_type: AudienceType;
  audience_id: string | null;
  status: NotificationStatus;
  total_count: number;
  sent_count: number;
  failed_count: number;
  removed_count: number;
  scheduled_for: string | null;
  created_at: string;
  sent_at: string | null;
}

export interface Template {
  id: string;
  title: string;
  body: string;
  url: string | null;
  created_at: string;
}
