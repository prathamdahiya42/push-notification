/* eslint-disable no-restricted-globals */
// PingBox Service Worker
// Handles incoming Web Push messages, notification clicks, and subscription rotation.

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "PingBox",
    body: "You have a new notification.",
    url: "/",
    icon: "/icon-192.png",
    badge: "/icon-badge-96.png",
    image: undefined,
    id: undefined,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = {
        ...data,
        ...parsed,
      };
    } catch {
      const text = event.data.text();
      if (text) data.body = text;
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || "/icon-192.png",
    badge: data.badge || "/icon-badge-96.png",
    tag: data.id || `pingbox-${Date.now()}`,
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: data.url || "/",
    },
  };

  if (data.image) {
    options.image = data.image;
  }

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl = (event.notification.data && event.notification.data.url) || "/";
  let targetUrl = "/";
  try {
    const resolved = new URL(rawUrl, self.location.origin);
    if (resolved.protocol === "http:" || resolved.protocol === "https:") {
      targetUrl = resolved.toString();
    }
  } catch {
    targetUrl = "/";
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        // Focus an existing window if same URL is already open
        for (const client of clientList) {
          if (client.url === targetUrl && "focus" in client) {
            return client.focus();
          }
        }
        // Otherwise open a new window/tab
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const oldSub = event.oldSubscription;
        const appServerKey =
          oldSub && oldSub.options && oldSub.options.applicationServerKey;

        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          ...(appServerKey ? { applicationServerKey: appServerKey } : {}),
        });

        await fetch("/api/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subscription: newSub.toJSON(),
          }),
        });
      } catch (err) {
        console.error("[PingBox SW] pushsubscriptionchange failed:", err);
      }
    })()
  );
});
