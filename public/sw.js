// Ri88 Cache Buster & Service Worker Purge
self.addEventListener('install', function (e) {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(
        names.filter(function (name) { return !name.startsWith('ri88-public-app-'); }).map(function (name) {
          return caches.delete(name);
        })
      );
    }).then(function () {
      return self.registration.unregister();
    }).then(function () {
      return self.clients.matchAll({ type: 'window' });
    }).then(function (clients) {
      clients.forEach(function (client) {
        if (client.url && 'navigate' in client && !new URL(client.url).pathname.startsWith('/ri88-app/')) {
          client.navigate(client.url);
        }
      });
    })
  );
});
