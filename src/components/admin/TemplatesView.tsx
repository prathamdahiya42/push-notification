"use client";

import { useState, type FormEvent } from "react";
import { FileText, Plus, Trash2, ArrowUpRight } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { Template } from "@/lib/types";

interface TemplatesViewProps {
  templates: Template[];
  onRefresh: () => Promise<void>;
  onUseTemplate: (tpl: Template) => void;
}

export function TemplatesView({
  templates,
  onRefresh,
  onUseTemplate,
}: TemplatesViewProps) {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          url: url.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Could not save template", "error");
        return;
      }
      setTitle("");
      setBody("");
      setUrl("");
      showToast("Template saved", "success");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this template?")) return;
    const res = await fetch(`/api/admin/templates/${id}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("Failed to delete template", "error");
      return;
    }
    showToast("Template deleted", "success");
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">Templates</h2>
        <p className="text-xs text-zinc-500">
          Save frequent messages and tap to load them into Compose.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-3xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Template title"
          className="h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Template message…"
          className="w-full resize-none rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
        />
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Optional link (https://...)"
          className="h-10 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-950"
        />
        <button
          type="submit"
          disabled={saving || !title.trim() || !body.trim()}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          <span>Save template</span>
        </button>
      </form>

      {templates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 py-12 text-center dark:border-zinc-800">
          <FileText className="h-8 w-8 text-zinc-400" />
          <p className="mt-2 text-sm text-zinc-500">No templates yet</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{tpl.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {tpl.body}
                  </p>
                  {tpl.url && (
                    <p className="mt-1 truncate text-[11px] text-indigo-500">
                      {tpl.url}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(tpl.id)}
                  className="rounded-xl p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onUseTemplate(tpl)}
                className="mt-3 inline-flex items-center gap-1 rounded-xl bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-400"
              >
                <span>Use in Compose</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
