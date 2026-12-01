/*
 * Service Worker – Cache-First, komplett offline.
 * Für ein Update: VERSION erhöhen, committen, pushen.
 * Schema Hauptversion.Unterversion: kleine Änderungen 2.0 → 2.1 → 2.2, größere 2.x → 3.0.
 */
'use strict';

var VERSION = '3.2';
var CACHE = 'videopoker-' + VERSION;
var ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/poker.js',
  './js/game.js',
  './js/holdem.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './img/seasons/weihnachten.webp',
  './img/seasons/winter.webp',
  './img/seasons/ostern.webp',
  './img/seasons/fruehling.webp',
  './img/seasons/sommer.webp',
  './img/seasons/herbst.webp',
  './img/seasons/halloween.webp'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // cache: 'reload' umgeht den HTTP-Cache, damit wirklich die neue Version geladen wird
      return cache.addAll(ASSETS.map(function (url) { return new Request(url, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf('videopoker-') === 0 && key !== CACHE) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).catch(function () {
          // Offline und nicht im Cache: bei Seitenaufrufen die Startseite liefern
          if (req.mode === 'navigate') return cache.match('./index.html');
          return Response.error();
        });
      });
    })
  );
});
