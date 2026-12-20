/* Service worker: lets the app open offline after the first visit */
const CACHE = "srm-v8";
const SHELL = [
  "./", "index.html", "css/style.css", "manifest.webmanifest", "icons/icon.svg",
  "js/i18n.js", "js/store.js", "js/auth.js", "js/calc.js", "js/ui.js", "js/excel.js", "js/tableocr.js", "js/ocr.js", "js/native.js", "js/entry.js", "js/schoolimport.js", "js/translit.js", "js/register.js", "js/resultview.js", "js/share.js", "js/me.js", "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js", "models/digits-model.json", "models/digits-model-b.json", "js/print.js", "js/app.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// Network first for app files (so updates show up), cache fallback when offline.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && (res.ok || res.type === "opaque")) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match("index.html")))
  );
});
