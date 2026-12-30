"use client";

import { useMemo, useState } from "react";
import { Clock, XCircle, CalendarPlus, Loader2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type {
  AudienceType,
  Group,
  NotificationRecord,
  SubscriberSummary,
} from "@/lib/types";

interface ScheduleViewProps {
  notifications: NotificationRecord[];
  groups: Group[];
  subscribers: SubscriberSummary[];
  onRefresh: () => Promise<void>;
}

export function ScheduleView({
  notifications,
  groups,
  subscribers,
  onRefresh,
}: ScheduleViewProps) {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [audienceId, setAudienceId] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [saving, setSaving] = useState(false);

  const pending = useMemo(
    () =>
      notifications
        .filter((n) => n.status === "scheduled")
        .sort(
          (a, b) =>
            new Date(a.scheduled_for || a.created_at).getTime() -
            new Date(b.scheduled_for || b.created_at).getTime()
        ),
    [notifications]
  );

  function audienceName(n: NotificationRecord): string {
    if (n.audience_type === "all") return "Everyone";
    if (n.audience_type === "group") {
      return groups.find((g) => g.id === n.audience_id)?.name || "Group";
    }
    const person = subscribers.find((s) => s.id === n.audience_id);
    return person ? person.name || "Anonymous" : "One person";
  }

  async function handleSchedule() {
    if (!title.trim() || !body.trim() || !scheduledFor) {
      showToast("Fill in title, message, and date/time", "error");
      return;
    }
    if (audienceType !== "all" && !audienceId) {
      showToast("Select a group or person", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          url: url.trim() || null,
          audience_type: audienceType,
          audience_id: audienceType === "all" ? null : audienceId,
          scheduled_for: new Date(scheduledFor).toISOString(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Could not schedule", "error");
        return;
      }
      setTitle("");
      setBody("");
      setUrl("");
      setScheduledFor("");
      showToast("Notification scheduled!", "success");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(id: string) {
    if (!confirm("Cancel this scheduled notification?")) return;
    const res = await fetch(`/api/admin/notifications/${id}?mode=cancel`, {
      method: "DELETE",
    });
    if (!res.ok) {
      showToast("Failed to cancel", "error");
      return;
    }
    showToast("Scheduled notification cancelled", "success");
    await onRefresh();
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold">Schedule</h2>
        <p className="text-xs text-zinc-500">
          Pick a time to send later. Delivered via the /api/cron/send-scheduled endpoint.
        </p>
      </div>

      {/* Quick Schedule Form */}
      <div className="space-y-3 rounded-3xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Title"
          className="h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Message…"
          className="w-full resize-none rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
        />
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Optional link (https://...)"
          className="h-10 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={audienceType}
            onChange={(e) => {
              setAudienceType(e.target.value as AudienceType);
              setAudienceId("");
            }}
            className="h-11 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium outline-none dark:border-zinc-800 dark:bg-zinc-950"
          >
            <option value="all">Everyone</option>
            <option value="group">Group</option>
            <option value="person">One person</option>
          </select>
          <input
            type="datetime-local"
            value={scheduledFor}
            onChange={(e) => setScheduledFor(e.target.value)}
            className="h-11 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 text-xs outline-none dark:border-zinc-800 dark:bg-zinc-950"
          />
        </div>
        {audienceType === "group" && (
          <select
            value={audienceId}
            onChange={(e) => setAudienceId(e.target.value)}
            className="h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none dark:border-zinc-800 dark:bg-zinc-950"
          >
            <option value="">Choose a group…</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}
        {audienceType === "person" && (
          <select
            value={audienceId}
            onChange={(e) => setAudienceId(e.target.value)}
            className="h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none dark:border-zinc-800 dark:bg-zinc-950"
          >
            <option value="">Choose a device/person…</option>
            {subscribers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name || "Anonymous"} · {s.device_type}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={handleSchedule}
          disabled={saving}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CalendarPlus className="h-4 w-4" />
          )}
          <span>Schedule notification</span>
        </button>
      </div>

      {/* Pending List */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Pending ({pending.length})
        </h3>
        {pending.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 py-10 text-center dark:border-zinc-800">
            <Clock className="h-7 w-7 text-zinc-400" />
            <p className="mt-2 text-sm text-zinc-500">Nothing scheduled</p>
          </div>
        ) : (
          pending.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {item.body}
                  </p>
                  <p className="mt-2 text-[11px] font-medium text-indigo-500">
                    {item.scheduled_for
                      ? new Date(item.scheduled_for).toLocaleString()
                      : "—"}
                    {" · "}
                    {audienceName(item)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCancel(item.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
