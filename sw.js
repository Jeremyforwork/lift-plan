// 离线缓存：程序文件优先联网取最新（2.5 秒取不到就用缓存），图片直接用缓存
const CACHE = "liftplan-v3";
importScripts("assets.js");
const SHELL = ["./", "./index.html", "./styles.css", "./data.js", "./manifest.webmanifest",
  "./icons/icon-180.png", "./icons/icon-192.png", "./icons/icon-512.png",
  "./js/1-base.js", "./js/2-state.js", "./js/3-train.js", "./js/4-diet.js", "./js/5-ui.js", "./js/6-home.js", "./js/7-workout.js", "./js/8-dietview.js", "./js/9-stats.js", "./js/10-history.js", "./js/11-me.js", "./js/12-timer.js", "./js/13-main.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.concat(self.ASSETS || []).map((u) => new Request(u, { cache: "no-cache" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && e.request.url.includes("/img/")) return hit;
    const net = fetch(e.request, { cache: "no-cache" }).then((r) => { if (r && r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    const timeout = new Promise((res) => setTimeout(() => res(hit), 2500));
    return Promise.race([net.catch(() => hit), timeout]);
  })());
});
