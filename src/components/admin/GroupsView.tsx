"use client";

import { useState, type FormEvent } from "react";
import { FolderKanban, Plus, Pencil, Trash2, Check, X, Send } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { Group } from "@/lib/types";

interface GroupsViewProps {
  groups: Group[];
  onRefresh: () => Promise<void>;
  onPingGroup: (group: Group) => void;
}

export function GroupsView({ groups, onRefresh, onPingGroup }: GroupsViewProps) {
  const { showToast } = useToast();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Could not create group", "error");
        return;
      }
      setNewName("");
      showToast("Group created", "success");
      await onRefresh();
    } finally {
      setCreating(false);
    }
  }

  async function handleRename(id: string) {
    if (!editName.trim()) return;
    const res = await fetch(`/api/admin/groups/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editName.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || "Could not rename group", "error");
      return;
    }
    setEditingId(null);
    showToast("Group renamed", "success");
    await onRefresh();
  }

  async function handleDelete(group: Group) {
    if (!confirm(`Delete group "${group.name}"? Subscribers will stay subscribed.`)) {
      return;
    }
    const res = await fetch(`/api/admin/groups/${group.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      showToast("Could not delete group", "error");
      return;
    }
    showToast("Group deleted", "success");
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">Groups</h2>
        <p className="text-xs text-zinc-500">
          Organize devices into Class, Hostel, Close Friends, etc.
        </p>
      </div>

      <form onSubmit={handleCreate} className="flex gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          maxLength={60}
          placeholder="New group name…"
          className="h-12 flex-1 rounded-2xl border border-zinc-200 bg-white px-4 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={creating || !newName.trim()}
          className="inline-flex h-12 items-center gap-1.5 rounded-2xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-500 active:scale-95 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          <span>Add</span>
        </button>
      </form>

      {groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 py-12 text-center dark:border-zinc-800">
          <FolderKanban className="h-8 w-8 text-zinc-400" />
          <p className="mt-2 text-sm text-zinc-500">No groups yet</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {groups.map((group) => {
            const isEditing = editingId === group.id;
            return (
              <div
                key={group.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        maxLength={60}
                        autoFocus
                        className="h-9 flex-1 rounded-xl border border-indigo-500 bg-zinc-50 px-2.5 text-sm outline-none dark:bg-zinc-950"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRename(group.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleRename(group.id)}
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
                    <>
                      <p className="truncate text-sm font-semibold">{group.name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {group.subscriber_count ?? 0}{" "}
                        {(group.subscriber_count ?? 0) === 1 ? "device" : "devices"}
                      </p>
                    </>
                  )}
                </div>

                {!isEditing && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onPingGroup(group)}
                      title="Send to this group"
                      className="rounded-xl p-2 text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-400"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(group.id);
                        setEditName(group.name);
                      }}
                      title="Rename"
                      className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(group)}
                      title="Delete"
                      className="rounded-xl p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
