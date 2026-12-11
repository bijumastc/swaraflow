/* SwaraFlow — service worker.
 *
 * A teacher on mobile data should pay for this app once, not once a period.
 * The whole thing is about 49 KB, so it is cached on first visit and served
 * from the phone after that: opening it again costs nothing and works with
 * no signal at all.
 *
 * Speech recognition still needs the network — that part cannot be cached —
 * but everything else, including the class list, the attendance history and
 * the percentages, is already local.
 *
 * Updates: the cache is checked in the background and the new version is
 * used next time the app is opened. Bump CACHE when the files change.
 */

var CACHE = 'swaraflow-v4';

var SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/data.js',
  './js/lexicon.js',
  './js/parse.js',
  './js/export.js',
  './js/adapters.js',
  './js/speech.js',
  './js/ui.js',
  './js/mod-attendance.js',
  './js/mod-marks.js',
  './js/mod-log.js',
  './js/mod-messages.js',
  './js/mod-export.js',
  './js/app.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) { return caches.delete(k); }
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;

  /* Only our own files. Speech and Wispr Flow calls go straight out. */
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) {
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      /* Serve from the phone, then quietly refresh the copy for next time.
         The teacher never waits for the network, and never pays for it
         twice in the same day. */
      var fresh = fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });

      return hit || fresh;
    })
  );
});
