/* New Year Party – service worker voor meldingen */
const API_URL = "https://script.google.com/macros/s/AKfycbxjkgFgOf-ZpLpJlFRx2LgKB81isFcIlny8fSFYh5ocGnsnQHqLCneXnFFcvvDe7ejowg/exec";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  e.waitUntil((async () => {
    let title = "Nieuwe aanmelding", body = "Open de app om te zien wie er komt.";
    try {
      const c = await caches.open("nye-cfg");
      const pr = await c.match("pin");
      const pin = pr ? await pr.text() : "";
      if (pin) {
        const r = await fetch(API_URL + "?action=last&pin=" + encodeURIComponent(pin) + "&t=" + Date.now());
        const j = await r.json();
        if (j.ok && j.title) { title = j.title; body = j.body || body; }
      }
    } catch (err) { /* val terug op de algemene melding */ }
    await self.registration.showNotification(title, {
      body, icon: "icon-192.png", badge: "icon-192.png", tag: "nye-" + Date.now(), data: { url: "./?app=1#host" }
    });
  })());
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./#host", self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) { if ("focus" in c) { await c.focus(); if ("navigate" in c) { try { await c.navigate(url); } catch (err) {} } return; } }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
