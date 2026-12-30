"use client";

import { useMemo, useState } from "react";
import {
  Smartphone,
  Monitor,
  Trash2,
  Pencil,
  Check,
  X,
  Search,
  Send,
  Users,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { Group, SubscriberSummary } from "@/lib/types";

interface SubscribersViewProps {
  subscribers: SubscriberSummary[];
  groups: Group[];
  onRefresh: () => Promise<void>;
  onPingPerson: (sub: SubscriberSummary) => void;
}

export function SubscribersView({
  subscribers,
  groups,
  onRefresh,
  onPingPerson,
}: SubscribersViewProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (groupFilter === "none" && s.group_id) return false;
      if (groupFilter !== "all" && groupFilter !== "none" && s.group_id !== groupFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (s.name || "anonymous").toLowerCase().includes(q) ||
        s.device_type.toLowerCase().includes(q) ||
        (s.group_name || "").toLowerCase().includes(q)
      );
    });
  }, [subscribers, search, groupFilter]);

  async function saveName(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/subscribers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() || null }),
      });
      if (!res.ok) {
        showToast("Failed to rename", "error");
        return;
      }
      showToast("Name updated", "success");
      setEditingId(null);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function assignGroup(id: string, groupId: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/subscribers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group_id: groupId || null }),
      });
      if (!res.ok) {
        showToast("Failed to update group", "error");
        return;
      }
      showToast("Group updated", "success");
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function removeSubscriber(id: string, name: string | null) {
    if (!confirm(`Remove ${name || "this subscriber"}?`)) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/subscribers/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        showToast("Failed to remove subscriber", "error");
        return;
      }
      showToast("Subscriber removed", "success");
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">Subscribers</h2>
          <p className="text-xs text-zinc-500">
            {subscribers.length} total subscribed{" "}
            {subscribers.length === 1 ? "device" : "devices"}
          </p>
        </div>
      </div>

      {/* Search + filter */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or device…"
            className="h-11 w-full rounded-2xl border border-zinc-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="h-11 rounded-2xl border border-zinc-200 bg-white px-3 text-xs font-medium outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <option value="all">All</option>
          <option value="none">No group</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 py-12 text-center dark:border-zinc-800">
          <Users className="h-8 w-8 text-zinc-400" />
          <p className="mt-2 text-sm font-medium text-zinc-500">
            {subscribers.length === 0
              ? "No subscribers yet. Share your link!"
              : "No matching subscribers"}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((sub) => {
            const isEditing = editingId === sub.id;
            const busy = busyId === sub.id;
            return (
              <div
                key={sub.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {sub.device_type === "Desktop" ? (
                        <Monitor className="h-5 w-5" />
                      ) : (
                        <Smartphone className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={80}
                            autoFocus
                            placeholder="Device name"
                            className="h-9 w-40 rounded-xl border border-indigo-500 bg-zinc-50 px-2.5 text-sm outline-none dark:bg-zinc-950"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") saveName(sub.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => saveName(sub.id)}
                            disabled={busy}
                            className="rounded-lg bg-indigo-600 p-1.5 text-white"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg bg-zinc-200 p-1.5 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <p className="truncate text-sm font-semibold">
                          {sub.name || "Anonymous"}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {sub.device_type} · Joined{" "}
                        {new Date(sub.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onPingPerson(sub)}
                      title="Send notification to this device"
                      className="rounded-xl p-2 text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-400"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(sub.id);
                        setEditName(sub.name || "");
                      }}
                      title="Rename"
                      className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSubscriber(sub.id, sub.name)}
                      disabled={busy}
                      title="Delete"
                      className="rounded-xl p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Group selector */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800/70">
                  <span className="text-[11px] text-zinc-500">Group</span>
                  <select
                    value={sub.group_id || ""}
                    disabled={busy}
                    onChange={(e) => assignGroup(sub.id, e.target.value)}
                    className="h-8 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <option value="">No group</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
