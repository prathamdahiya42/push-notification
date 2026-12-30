"use client";

import { History, RotateCcw, Trash2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { Group, NotificationRecord, SubscriberSummary } from "@/lib/types";

interface HistoryViewProps {
  notifications: NotificationRecord[];
  groups: Group[];
  subscribers: SubscriberSummary[];
  onRefresh: () => Promise<void>;
  onSendAgain: (n: NotificationRecord) => void;
}

const STATUS_BADGE: Record<string, string> = {
  sent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  sending: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  scheduled: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  failed: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  cancelled: "bg-zinc-500/10 text-zinc-500",
};

export function HistoryView({
  notifications,
  groups,
  subscribers,
  onRefresh,
  onSendAgain,
}: HistoryViewProps) {
  const { showToast } = useToast();

  function audienceLabel(n: NotificationRecord): string {
    if (n.audience_type === "all") return "Everyone";
    if (n.audience_type === "group") {
      return groups.find((g) => g.id === n.audience_id)?.name || "Group";
    }
    const person = subscribers.find((s) => s.id === n.audience_id);
    return person ? person.name || "Anonymous" : "One person";
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this history entry?")) return;
    const res = await fetch(`/api/admin/notifications/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      showToast("Could not delete entry", "error");
      return;
    }
    showToast("Deleted", "success");
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">History</h2>
        <p className="text-xs text-zinc-500">
          Every notification sent or scheduled. Tap Send again to reuse.
        </p>
      </div>

      {notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 py-12 text-center dark:border-zinc-800">
          <History className="h-8 w-8 text-zinc-400" />
          <p className="mt-2 text-sm text-zinc-500">No notifications sent yet</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n.id}
              className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        STATUS_BADGE[n.status] || STATUS_BADGE.sent
                      }`}
                    >
                      {n.status}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {audienceLabel(n)}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-semibold">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {n.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(n.id)}
                  className="rounded-xl p-2 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800/70">
                <div className="flex items-center gap-3 text-zinc-500">
                  <span>
                    {new Date(n.sent_at || n.scheduled_for || n.created_at).toLocaleString()}
                  </span>
                  {n.status !== "scheduled" && n.status !== "cancelled" && (
                    <span className="tabular-nums">
                      <strong className="text-emerald-500">{n.sent_count}</strong> sent
                      {n.failed_count > 0 && (
                        <>
                          {" · "}
                          <strong className="text-amber-500">{n.failed_count}</strong> failed
                        </>
                      )}
                      {n.removed_count > 0 && (
                        <>
                          {" · "}
                          <strong className="text-rose-500">{n.removed_count}</strong> removed
                        </>
                      )}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSendAgain(n)}
                  className="inline-flex items-center gap-1 rounded-xl bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-indigo-500/10 hover:text-indigo-600 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:text-indigo-400"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Send again</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
