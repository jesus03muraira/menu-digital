// Service worker mínimo: permite mostrar notificaciones del estado del pedido en Android.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
      const w = ws.find((c) => c.url.includes("pedido.html"));
      return w ? w.focus() : self.clients.openWindow(url);
    })
  );
});
