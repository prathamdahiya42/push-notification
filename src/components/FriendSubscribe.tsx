"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Loader2,
  Share,
  Smartphone,
  Pencil,
  Check,
} from "lucide-react";
import { keysEqual, urlBase64ToUint8Array } from "@/lib/base64";

type ViewState =
  | "checking"
  | "unsupported"
  | "ios-install"
  | "idle"
  | "subscribing"
  | "subscribed"
  | "blocked"
  | "unsubscribing";

const NAME_STORAGE_KEY = "pingbox_device_name";

function isIosNonStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  if (!isIOS) return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true;
  return !isStandalone;
}

export function FriendSubscribe({ vapidPublicKey }: { vapidPublicKey: string }) {
  const [state, setState] = useState<ViewState>("checking");
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameNotice, setNameNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(NAME_STORAGE_KEY);
      if (stored) {
        setName(stored);
        setSavedName(stored);
      }
    } catch {
      // ignore storage errors
    }

    async function detectState() {
      if (typeof window === "undefined") return;

      // iOS Safari (not installed as Home Screen PWA) cannot subscribe to Web Push
      if (isIosNonStandalone()) {
        setState("ios-install");
        return;
      }

      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setState("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        setState("blocked");
        return;
      }

      try {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        if (reg) {
          const existing = await reg.pushManager.getSubscription();
          if (existing && Notification.permission === "granted") {
            setState("subscribed");
            return;
          }
        }
      } catch {
        // fall through to idle
      }

      setState("idle");
    }

    detectState();
  }, []);

  async function saveSubscriptionToServer(
    sub: PushSubscription,
    deviceName: string | null
  ) {
    const res = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        name: deviceName,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Could not save your subscription.");
    }
    return res.json();
  }

  async function handleEnable() {
    setError(null);
    setNameNotice(null);

    if (!vapidPublicKey) {
      setError("Server push key is not configured yet.");
      return;
    }

    setState("subscribing");
    try {
      // 1. Register service worker
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;

      // 2. Request permission ONLY from user click
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setState("blocked");
        return;
      }
      if (permission !== "granted") {
        setState("idle");
        return;
      }

      // 3. Subscribe (reuse existing only if the VAPID key matches)
      const appServerKey = urlBase64ToUint8Array(vapidPublicKey);
      let sub = await reg.pushManager.getSubscription();
      if (sub && !keysEqual(sub.options.applicationServerKey, appServerKey)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey as BufferSource,
        });
      }

      // 4. Save to backend with optional device name
      const trimmedName = name.trim() || null;
      await saveSubscriptionToServer(sub, trimmedName);

      if (trimmedName) {
        setSavedName(trimmedName);
        try {
          localStorage.setItem(NAME_STORAGE_KEY, trimmedName);
        } catch {
          // ignore
        }
      }

      setState("subscribed");
    } catch (err) {
      console.error("Subscribe failed:", err);
      const rawMessage = err instanceof Error ? err.message : "";
      if (/push service error/i.test(rawMessage)) {
        setError(
          "Your browser's push service rejected registration. Common causes: (1) Brave: enable Settings → Privacy → 'Use Google services for push messaging', (2) Incognito/private mode blocks push, (3) VPN/firewall blocking push servers, or (4) old VAPID key cached — try clearing site data and reloading."
        );
      } else {
        setError(rawMessage || "Something went wrong. Please try again.");
      }
      setState("idle");
    }
  }

  async function handleSaveDeviceName() {
    const trimmed = name.trim();
    setSavingName(true);
    setError(null);
    setNameNotice(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (!sub) {
        setState("idle");
        return;
      }
      await saveSubscriptionToServer(sub, trimmed || null);
      setSavedName(trimmed || null);
      try {
        if (trimmed) localStorage.setItem(NAME_STORAGE_KEY, trimmed);
        else localStorage.removeItem(NAME_STORAGE_KEY);
      } catch {
        // ignore
      }
      setEditingName(false);
      setNameNotice(trimmed ? `Saved as "${trimmed}"` : "Device name cleared");
      setTimeout(() => setNameNotice(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save name.");
    } finally {
      setSavingName(false);
    }
  }

  async function handleUnsubscribe() {
    setError(null);
    setState("unsubscribing");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        await fetch("/api/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint }),
        }).catch(() => {});
      }
      setState("idle");
    } catch {
      setError("Could not turn off notifications right now.");
      setState("subscribed");
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-zinc-950 px-6 py-12 text-zinc-100">
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600/20 blur-3xl"
      />

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        {/* Icon badge */}
        <div className="mb-7 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 shadow-glow">
          {state === "subscribed" ? (
            <CheckCircle2 className="h-8 w-8 text-white" />
          ) : state === "blocked" ? (
            <BellOff className="h-8 w-8 text-white" />
          ) : (
            <Bell className="h-8 w-8 text-white" />
          )}
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Get notified by Pratham
        </h1>
        <p className="mt-3 text-base text-zinc-400">
          Instant updates straight to your phone. No signup, no spam.
        </p>

        {/* Checking state (tiny spinner, prevents layout jump) */}
        {state === "checking" && (
          <div className="mt-9 flex h-14 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          </div>
        )}

        {/* Idle / Subscribing */}
        {(state === "idle" || state === "subscribing") && (
          <div className="mt-8 w-full space-y-4 animate-fade-in">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="Your name or device name (optional)"
              aria-label="Your name or device name (optional)"
              className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/80 px-4 py-3 text-center text-sm text-white placeholder-zinc-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />

            <button
              type="button"
              onClick={handleEnable}
              disabled={state === "subscribing"}
              className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 px-6 text-base font-semibold text-white shadow-glow transition hover:bg-indigo-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {state === "subscribing" ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Enabling…</span>
                </>
              ) : (
                <>
                  <Bell className="h-5 w-5" />
                  <span>Enable Notifications</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Subscribed */}
        {(state === "subscribed" || state === "unsubscribing") && (
          <div className="mt-8 w-full space-y-4 animate-fade-in">
            <div className="flex flex-col items-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-4">
              <div className="flex items-center gap-2 text-base font-semibold text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                <span>You&apos;re subscribed</span>
              </div>
              {savedName && !editingName && (
                <p className="mt-1 text-xs text-emerald-300/80">
                  Device: {savedName}
                </p>
              )}
            </div>

            {/* Let user/Pratham name or rename this device anytime */}
            {!editingName ? (
              <div className="flex items-center justify-center gap-4 text-sm">
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  className="inline-flex items-center gap-1.5 text-zinc-400 transition hover:text-zinc-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>{savedName ? "Rename device" : "Name this device"}</span>
                </button>
                <span className="text-zinc-700">·</span>
                <button
                  type="button"
                  onClick={handleUnsubscribe}
                  disabled={state === "unsubscribing"}
                  className="text-zinc-500 underline underline-offset-4 transition hover:text-rose-400 disabled:opacity-50"
                >
                  {state === "unsubscribing" ? "Turning off…" : "Turn off"}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  autoFocus
                  placeholder="e.g. Pratham's Pixel"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-indigo-500"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveDeviceName();
                  }}
                />
                <button
                  type="button"
                  onClick={handleSaveDeviceName}
                  disabled={savingName}
                  className="inline-flex h-10 items-center gap-1 rounded-xl bg-indigo-600 px-3.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {savingName ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>Save</span>
                </button>
              </div>
            )}

            {nameNotice && (
              <p className="text-xs font-medium text-emerald-400">{nameNotice}</p>
            )}
          </div>
        )}

        {/* Blocked */}
        {state === "blocked" && (
          <div className="mt-8 w-full space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-left animate-fade-in">
            <p className="text-center text-base font-semibold text-rose-400">
              Notifications are blocked
            </p>
            <p className="text-center text-xs leading-relaxed text-zinc-300">
              Tap the lock or settings icon in your browser&apos;s address bar,
              set <strong>Notifications</strong> to <strong>Allow</strong>, then
              refresh this page.
            </p>
          </div>
        )}

        {/* iOS Safari hint (must add to Home Screen first) */}
        {state === "ios-install" && (
          <div className="mt-8 w-full space-y-3 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-5 text-left animate-fade-in">
            <div className="flex items-center justify-center gap-2 text-sm font-semibold text-indigo-300">
              <Smartphone className="h-4 w-4" />
              <span>One quick step on iPhone</span>
            </div>
            <p className="text-center text-sm leading-relaxed text-zinc-200">
              On iPhone: tap{" "}
              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs font-medium text-white">
                <Share className="h-3 w-3" /> Share
              </span>{" "}
              → <strong>Add to Home Screen</strong>, then open the app from your
              home screen and tap <strong>Enable</strong>.
            </p>
            <p className="text-center text-[11px] text-zinc-400">
              Apple requires iOS 16.4+ and Home Screen mode for push alerts.
            </p>
          </div>
        )}

        {/* Unsupported browser */}
        {state === "unsupported" && (
          <div className="mt-8 w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-5 animate-fade-in">
            <p className="text-sm font-medium text-zinc-200">
              Push notifications aren&apos;t supported in this browser.
            </p>
            <p className="mt-1.5 text-xs text-zinc-400">
              Please open this link in Chrome, Edge, Firefox, or Safari (iOS
              16.4+).
            </p>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}
      </div>

      <p className="absolute bottom-6 text-xs text-zinc-600">PingBox</p>
    </main>
  );
}
