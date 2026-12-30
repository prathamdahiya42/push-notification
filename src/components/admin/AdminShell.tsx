"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Send,
  Users,
  FolderKanban,
  History,
  FileText,
  Clock,
  LogOut,
  Bell,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useToast } from "@/components/ToastProvider";
import { getSupabaseBrowser } from "@/lib/supabase";
import type {
  Group,
  NotificationRecord,
  SubscriberSummary,
  Template,
} from "@/lib/types";
import { ComposeView, type ComposeDraft } from "./ComposeView";
import { SubscribersView } from "./SubscribersView";
import { GroupsView } from "./GroupsView";
import { HistoryView } from "./HistoryView";
import { TemplatesView } from "./TemplatesView";
import { ScheduleView } from "./ScheduleView";

type TabId =
  | "compose"
  | "subscribers"
  | "groups"
  | "history"
  | "templates"
  | "schedule";

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Send }[] = [
  { id: "compose", label: "Send", icon: Send },
  { id: "subscribers", label: "People", icon: Users },
  { id: "groups", label: "Groups", icon: FolderKanban },
  { id: "templates", label: "Saved", icon: FileText },
  { id: "schedule", label: "Later", icon: Clock },
  { id: "history", label: "History", icon: History },
];

export function AdminShell() {
  const router = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabId>("compose");
  const [loading, setLoading] = useState(true);

  const [subscribers, setSubscribers] = useState<SubscriberSummary[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [draft, setDraft] = useState<ComposeDraft | null>(null);
  const [realtimeLive, setRealtimeLive] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      const [subRes, grpRes, notifRes, tplRes] = await Promise.all([
        fetch("/api/admin/subscribers"),
        fetch("/api/admin/groups"),
        fetch("/api/admin/notifications"),
        fetch("/api/admin/templates"),
      ]);

      if (subRes.status === 401 || grpRes.status === 401) {
        router.refresh();
        return;
      }

      const [subData, grpData, notifData, tplData] = await Promise.all([
        subRes.json(),
        grpRes.json(),
        notifRes.json(),
        tplRes.json(),
      ]);

      if (Array.isArray(subData.subscribers)) setSubscribers(subData.subscribers);
      if (Array.isArray(grpData.groups)) setGroups(grpData.groups);
      if (Array.isArray(notifData.notifications))
        setNotifications(notifData.notifications);
      if (Array.isArray(tplData.templates)) setTemplates(tplData.templates);
    } catch {
      showToast("Failed to load admin data", "error");
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Register SW if user wants to install /admin as PWA
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Supabase Realtime subscription on `notifications` for live sent/failed/removed counters
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const channel = supabase
      .channel("pingbox-notifications-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as NotificationRecord;
            setNotifications((prev) => {
              if (prev.some((n) => n.id === row.id)) {
                return prev.map((n) => (n.id === row.id ? row : n));
              }
              return [row, ...prev];
            });
          } else if (payload.eventType === "UPDATE") {
            const row = payload.new as NotificationRecord;
            setNotifications((prev) => {
              if (prev.some((n) => n.id === row.id)) {
                return prev.map((n) => (n.id === row.id ? row : n));
              }
              return [row, ...prev];
            });
          } else if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setNotifications((prev) => prev.filter((n) => n.id !== oldRow.id));
            }
          }
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  }

  function handlePrefillCompose(nextDraft: ComposeDraft) {
    setDraft(nextDraft);
    setTab("compose");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const pendingScheduledCount = notifications.filter(
    (n) => n.status === "scheduled"
  ).length;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-zinc-50/85 backdrop-blur-lg pt-safe dark:border-zinc-800/80 dark:bg-zinc-950/85">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-none">PingBox</h1>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    realtimeLive ? "bg-emerald-500" : "bg-zinc-400"
                  }`}
                />
                <span>
                  {loading
                    ? "Loading…"
                    : `${subscribers.length} ${
                        subscribers.length === 1 ? "device" : "devices"
                      }`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Log out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 transition hover:bg-rose-50 hover:text-rose-500 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pb-28 pt-5">
        {loading ? (
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-3xl bg-zinc-200/70 dark:bg-zinc-900" />
            <div className="h-52 animate-pulse rounded-3xl bg-zinc-200/70 dark:bg-zinc-900" />
          </div>
        ) : (
          <div key={tab} className="animate-fade-in">
            {tab === "compose" && (
              <ComposeView
                subscribers={subscribers}
                groups={groups}
                templates={templates}
                notifications={notifications}
                initialDraft={draft}
                onDraftConsumed={() => setDraft(null)}
                onRefreshAll={fetchAll}
                onNotificationCreated={(n) => {
                  setNotifications((prev) => {
                    if (prev.some((x) => x.id === n.id)) {
                      return prev.map((x) => (x.id === n.id ? n : x));
                    }
                    return [n, ...prev];
                  });
                }}
              />
            )}

            {tab === "subscribers" && (
              <SubscribersView
                subscribers={subscribers}
                groups={groups}
                onRefresh={fetchAll}
                onPingPerson={(sub) =>
                  handlePrefillCompose({
                    title: "",
                    body: "",
                    url: "",
                    image: "",
                    audience_type: "person",
                    audience_id: sub.id,
                  })
                }
              />
            )}

            {tab === "groups" && (
              <GroupsView
                groups={groups}
                onRefresh={fetchAll}
                onPingGroup={(group) =>
                  handlePrefillCompose({
                    title: "",
                    body: "",
                    url: "",
                    image: "",
                    audience_type: "group",
                    audience_id: group.id,
                  })
                }
              />
            )}

            {tab === "templates" && (
              <TemplatesView
                templates={templates}
                onRefresh={fetchAll}
                onUseTemplate={(tpl) =>
                  handlePrefillCompose({
                    title: tpl.title,
                    body: tpl.body,
                    url: tpl.url || "",
                    image: "",
                    audience_type: "all",
                    audience_id: null,
                  })
                }
              />
            )}

            {tab === "schedule" && (
              <ScheduleView
                notifications={notifications}
                groups={groups}
                subscribers={subscribers}
                onRefresh={fetchAll}
              />
            )}

            {tab === "history" && (
              <HistoryView
                notifications={notifications}
                groups={groups}
                subscribers={subscribers}
                onRefresh={fetchAll}
                onSendAgain={(n) =>
                  handlePrefillCompose({
                    title: n.title,
                    body: n.body,
                    url: n.url || "",
                    image: n.image || "",
                    audience_type: n.audience_type,
                    audience_id: n.audience_id,
                  })
                }
              />
            )}
          </div>
        )}
      </main>

      {/* Bottom Navigation Bar (thumb-friendly, phone-first) */}
      <nav
        aria-label="Admin navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/80 bg-white/90 backdrop-blur-lg pb-safe dark:border-zinc-800/80 dark:bg-zinc-950/90"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-6 gap-1 px-2 pt-2">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-medium transition active:scale-95 ${
                  active
                    ? "bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{label}</span>
                {id === "schedule" && pendingScheduledCount > 0 && (
                  <span className="absolute right-2.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                    {pendingScheduledCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
