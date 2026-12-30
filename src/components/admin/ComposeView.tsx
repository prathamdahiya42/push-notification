"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Send,
  Users,
  User,
  FolderKanban,
  Link2,
  Image as ImageIcon,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Loader2,
  BookmarkPlus,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type {
  AudienceType,
  Group,
  NotificationRecord,
  SubscriberSummary,
  Template,
} from "@/lib/types";

export interface ComposeDraft {
  title: string;
  body: string;
  url: string;
  image: string;
  audience_type: AudienceType;
  audience_id: string | null;
}

interface ComposeViewProps {
  subscribers: SubscriberSummary[];
  groups: Group[];
  templates: Template[];
  notifications: NotificationRecord[];
  initialDraft: ComposeDraft | null;
  onDraftConsumed: () => void;
  onRefreshAll: () => Promise<void>;
  onNotificationCreated: (n: NotificationRecord) => void;
}

export function ComposeView({
  subscribers,
  groups,
  templates,
  notifications,
  initialDraft,
  onDraftConsumed,
  onRefreshAll,
  onNotificationCreated,
}: ComposeViewProps) {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [image, setImage] = useState("");
  const [showExtras, setShowExtras] = useState(false);

  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [audienceId, setAudienceId] = useState<string>("");

  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduledFor, setScheduledFor] = useState("");

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [activeNotifId, setActiveNotifId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    sent: number;
    failed: number;
    removed: number;
    total: number;
    scheduled?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!initialDraft) return;
    setTitle(initialDraft.title);
    setBody(initialDraft.body);
    setUrl(initialDraft.url);
    setImage(initialDraft.image);
    setAudienceType(initialDraft.audience_type);
    setAudienceId(initialDraft.audience_id || "");
    if (initialDraft.url || initialDraft.image) setShowExtras(true);
    onDraftConsumed();
  }, [initialDraft, onDraftConsumed]);

  // Live Realtime tracking for the active notification send
  const activeNotif = useMemo(
    () => (activeNotifId ? notifications.find((n) => n.id === activeNotifId) : null),
    [activeNotifId, notifications]
  );

  const recipientCount = useMemo(() => {
    if (audienceType === "all") return subscribers.length;
    if (audienceType === "group") {
      return subscribers.filter((s) => s.group_id === audienceId).length;
    }
    if (audienceType === "person") {
      return subscribers.some((s) => s.id === audienceId) ? 1 : 0;
    }
    return 0;
  }, [audienceType, audienceId, subscribers]);

  const audienceLabel = useMemo(() => {
    if (audienceType === "all") {
      return `${recipientCount} ${recipientCount === 1 ? "person" : "people"}`;
    }
    if (audienceType === "group") {
      const grp = groups.find((g) => g.id === audienceId);
      return grp
        ? `${grp.name} (${recipientCount})`
        : `${recipientCount} people`;
    }
    const person = subscribers.find((s) => s.id === audienceId);
    return person ? person.name || "Anonymous" : "1 person";
  }, [audienceType, audienceId, recipientCount, groups, subscribers]);

  function openConfirm() {
    if (!title.trim() || !body.trim()) {
      showToast("Title and message are required", "error");
      return;
    }
    if (audienceType !== "all" && !audienceId) {
      showToast(
        audienceType === "group" ? "Pick a group first" : "Pick a person first",
        "error"
      );
      return;
    }
    if (scheduleEnabled && !scheduledFor) {
      showToast("Pick a date and time to schedule", "error");
      return;
    }
    setConfirmOpen(true);
  }

  async function executeSend() {
    setConfirmOpen(false);
    setSending(true);
    setLastResult(null);

    try {
      const payload = {
        title: title.trim(),
        body: body.trim(),
        url: url.trim() || null,
        image: image.trim() || null,
        audience_type: audienceType,
        audience_id: audienceType === "all" ? null : audienceId,
        scheduled_for: scheduleEnabled
          ? new Date(scheduledFor).toISOString()
          : null,
      };

      const res = await fetch("/api/admin/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Failed to send", "error");
        return;
      }

      if (data.notification) {
        onNotificationCreated(data.notification);
        setActiveNotifId(data.notification.id);
      }

      if (data.scheduled) {
        setLastResult({
          total: data.notification?.total_count || recipientCount,
          sent: 0,
          failed: 0,
          removed: 0,
          scheduled: true,
        });
        showToast("Notification scheduled!", "success");
      } else {
        const r = data.result || {
          total: data.notification?.total_count || 0,
          sent: data.notification?.sent_count || 0,
          failed: data.notification?.failed_count || 0,
          removed: data.notification?.removed_count || 0,
        };
        setLastResult(r);
        showToast(`Sent to ${r.sent} device${r.sent === 1 ? "" : "s"}`, "success");
        // Refresh subscribers list in case expired 404/410 tokens were cleaned up
        if (r.removed > 0) {
          onRefreshAll();
        }
      }
    } catch {
      showToast("Network error while sending", "error");
    } finally {
      setSending(false);
    }
  }

  async function saveAsTemplate() {
    if (!title.trim() || !body.trim()) {
      showToast("Enter a title and message first", "error");
      return;
    }
    const res = await fetch("/api/admin/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        body: body.trim(),
        url: url.trim() || null,
      }),
    });
    if (res.ok) {
      showToast("Saved as template", "success");
      onRefreshAll();
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || "Could not save template", "error");
    }
  }

  const displayStats = activeNotif && sending
    ? {
        total: activeNotif.total_count,
        sent: activeNotif.sent_count,
        failed: activeNotif.failed_count,
        removed: activeNotif.removed_count,
        scheduled: false,
      }
    : lastResult;

  return (
    <div className="space-y-5">
      {/* Quick templates strip */}
      {templates.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {templates.slice(0, 6).map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setTitle(tpl.title);
                setBody(tpl.body);
                setUrl(tpl.url || "");
                if (tpl.url) setShowExtras(true);
              }}
              className="shrink-0 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-indigo-500"
            >
              {tpl.title}
            </button>
          ))}
        </div>
      )}

      {/* Live Phone Notification Preview */}
      <div className="rounded-3xl border border-zinc-200 bg-gradient-to-br from-zinc-100 to-zinc-200/70 p-4 dark:border-zinc-800 dark:from-zinc-900 dark:to-zinc-950">
        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Live Preview
        </p>
        <div className="rounded-2xl border border-white/60 bg-white/90 p-3.5 shadow-sm backdrop-blur dark:border-zinc-700/60 dark:bg-zinc-800/90">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Bell className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  PingBox
                </span>
                <span className="text-[11px] text-zinc-400">now</span>
              </div>
              <p className="mt-0.5 truncate text-sm font-semibold text-zinc-900 dark:text-white">
                {title.trim() || "Your notification title"}
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                {body.trim() || "Write a short message and see how it looks here."}
              </p>
            </div>
          </div>
          {image.trim() && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.trim()}
              alt="Preview"
              className="mt-3 max-h-36 w-full rounded-xl object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          )}
        </div>
      </div>

      {/* Live Send Result Card */}
      {displayStats && (
        <div className="animate-slide-up rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          {displayStats.scheduled ? (
            <div className="flex items-center gap-2.5 text-sm font-medium text-indigo-600 dark:text-indigo-400">
              <Clock className="h-4 w-4" />
              <span>Scheduled for {displayStats.total} recipient(s)</span>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-emerald-500/10 py-2.5">
                <div className="flex items-center justify-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="text-lg font-bold tabular-nums">
                    {displayStats.sent}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-zinc-500">Sent</p>
              </div>
              <div className="rounded-xl bg-amber-500/10 py-2.5">
                <div className="flex items-center justify-center gap-1 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-lg font-bold tabular-nums">
                    {displayStats.failed}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-zinc-500">Failed</p>
              </div>
              <div className="rounded-xl bg-rose-500/10 py-2.5">
                <div className="flex items-center justify-center gap-1 text-rose-600 dark:text-rose-400">
                  <Trash2 className="h-4 w-4" />
                  <span className="text-lg font-bold tabular-nums">
                    {displayStats.removed}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-zinc-500">Removed</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compose Form */}
      <div className="space-y-4 rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Title
            </label>
            <span className="text-[11px] tabular-nums text-zinc-400">
              {title.length}/120
            </span>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="e.g. Lab cancelled today"
            className="h-12 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-800 dark:bg-zinc-950"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Message
            </label>
            <span className="text-[11px] tabular-nums text-zinc-400">
              {body.length}/500
            </span>
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Short, clear message..."
            className="w-full resize-none rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-800 dark:bg-zinc-950"
          />
        </div>

        {/* Toggle optional link & image */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowExtras((v) => !v)}
            className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            {showExtras ? "Hide link & image" : "+ Add link or image URL"}
          </button>
          <button
            type="button"
            onClick={saveAsTemplate}
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Save template</span>
          </button>
        </div>

        {showExtras && (
          <div className="space-y-3 pt-1">
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Optional link (https://...)"
                className="h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
            <div className="relative">
              <ImageIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="url"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="Optional image URL (https://...)"
                className="h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
          </div>
        )}

        {/* Audience selector */}
        <div className="space-y-2.5 pt-1">
          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Send to
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "all", label: "Everyone", icon: Users },
                { id: "group", label: "Group", icon: FolderKanban },
                { id: "person", label: "One person", icon: User },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setAudienceType(id);
                  setAudienceId("");
                }}
                className={`flex h-11 items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition active:scale-95 ${
                  audienceType === id
                    ? "border-indigo-500 bg-indigo-600 text-white"
                    : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {audienceType === "group" && (
            <select
              value={audienceId}
              onChange={(e) => setAudienceId(e.target.value)}
              className="h-12 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <option value="">Choose a group…</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.subscriber_count ?? 0})
                </option>
              ))}
            </select>
          )}

          {audienceType === "person" && (
            <select
              value={audienceId}
              onChange={(e) => setAudienceId(e.target.value)}
              className="h-12 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <option value="">Choose a device/person…</option>
              {subscribers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name || "Anonymous"} · {s.device_type}
                  {s.group_name ? ` (${s.group_name})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Schedule toggle */}
        <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Schedule for later
            </span>
            <input
              type="checkbox"
              checked={scheduleEnabled}
              onChange={(e) => setScheduleEnabled(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
          </label>
          {scheduleEnabled && (
            <input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="h-12 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
            />
          )}
        </div>

        {/* Primary Send Button */}
        <button
          type="button"
          onClick={openConfirm}
          disabled={sending}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 text-base font-semibold text-white shadow-glow transition hover:bg-indigo-500 active:scale-[0.98] disabled:opacity-60"
        >
          {sending ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Sending…</span>
            </>
          ) : scheduleEnabled ? (
            <>
              <Clock className="h-5 w-5" />
              <span>Schedule Notification</span>
            </>
          ) : (
            <>
              <Send className="h-5 w-5" />
              <span>Send Now</span>
            </>
          )}
        </button>
      </div>

      {/* Confirm Sheet / Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm animate-slide-up space-y-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-bold">
              {scheduleEnabled
                ? `Schedule for ${audienceLabel}?`
                : `Send to ${audienceLabel}?`}
            </h2>
            <div className="rounded-2xl bg-zinc-100 p-3.5 text-sm dark:bg-zinc-950">
              <p className="font-semibold">{title}</p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {body}
              </p>
              {scheduleEnabled && scheduledFor && (
                <p className="mt-2 text-xs font-medium text-indigo-500">
                  {new Date(scheduledFor).toLocaleString()}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="h-12 rounded-2xl border border-zinc-200 text-sm font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeSend}
                className="h-12 rounded-2xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                {scheduleEnabled ? "Schedule" : "Yes, send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
