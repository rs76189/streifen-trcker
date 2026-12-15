const CACHE_NAME = "habits-cache-v11";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png"
];

let swRestAlarmTimeout = null;

function clearSwRestAlarm(){
  if (swRestAlarmTimeout){
    clearTimeout(swRestAlarmTimeout);
    swRestAlarmTimeout = null;
  }
}

function scheduleSwRestAlarm(endMillis, enabled){
  clearSwRestAlarm();
  if (!enabled || typeof endMillis !== "number") return;
  const delay = Math.max(0, endMillis - Date.now());
  swRestAlarmTimeout = setTimeout(async () => {
    swRestAlarmTimeout = null;
    try{
      await self.registration.showNotification("Satzpause beendet", {
        body: "Weiter geht's – nächster Satz!",
        icon: "icon-192.png",
        badge: "icon-192.png",
        tag: "habits-rest-timer",
        renotify: true,
        vibrate: [300, 120, 300, 120, 450]
      });
    } catch (e) {}
    try{
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clients){
        client.postMessage({ type: "REST_TIMER_ALARM_DUE", endMillis });
      }
    } catch (e) {}
  }, delay);
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "SCHEDULE_REST_ALARM"){
    event.waitUntil(Promise.resolve().then(() => scheduleSwRestAlarm(data.endMillis, !!data.enabled)));
  } else if (data.type === "CANCEL_REST_ALARM"){
    clearSwRestAlarm();
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList){
        if ("focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("./");
    })
  );
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.url.includes("openfoodfacts.org") || event.request.url.includes("nal.usda.gov")) {
    return;
  }
  const isAppShell = event.request.mode === "navigate" || event.request.url.endsWith("index.html") || event.request.url.endsWith("manifest.json");

  if (isAppShell) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
