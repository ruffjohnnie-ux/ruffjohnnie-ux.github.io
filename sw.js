// Offline helper for All In One.
// It tries the internet first, so changes show at once, and uses the saved copy when offline.
var CACHE = "aio-v8";
var FILES = [
  "./",
  "index.html",
  "style.css?v=3",
  "site.js",
  "tools.js",
  "projects.js",
  "home.js",
  "tools.html",
  "notes.html",
  "notes.js",
  "build.html",
  "build.css?v=3",
  "build-gh.js",
  "build-search.js",
  "build-api.js",
  "build-branch.js",
  "build-undo.js",
  "build-save.js",
  "build-store.js",
  "build-agent.js",
  "build-approve.js",
  "build-commits.js",
  "build.js",
  "build-setup.js",
  "contact.html",
  "contact.js",
  "manifest.webmanifest",
  "projects/helper.html",
  "projects/revoice.html",
  "projects/video-downloader.html",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(FILES);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE) return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url = new URL(request.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    fetch(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) {
          cache.put(request, copy);
        });
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (saved) {
        return saved || caches.match("index.html");
      });
    })
  );
});
