'use strict';
/* 初回アクセス時に全ファイルを端末へ保存し、以後は通信なしで起動する。
 * ファイルを変えたら VERSION を上げる。sprites/ にPNGを足したら FILES にも足す。 */
const VERSION = 'hoshikui-6';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/data.js', 'js/sprites.js', 'js/audio.js', 'js/game.js', 'js/gimmick.js', 'js/arena.js', 'js/ui.js', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hoshikui-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); }
    catch (err) { if (e.request.mode === 'navigate') return c.match('index.html'); throw err; }
  }));
});
