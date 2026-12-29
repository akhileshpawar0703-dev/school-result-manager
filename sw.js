/* Service worker: lets the app open offline after the first visit */
const CACHE = "srm-v30";
const SHELL = [
  "./", "index.html", "css/style.css", "manifest.webmanifest", "icons/icon.svg",
  "js/i18n.js", "js/grid.js", "js/store.js", "js/icons.js", "js/art.js", "js/config.js", "js/auth.js", "js/cloudauth.js", "js/cloud.js", "js/calc.js", "js/ui.js", "js/excel.js", "js/tableocr.js", "js/ocr.js", "js/native.js", "js/entry.js", "js/schoolimport.js", "js/translit.js", "js/register.js", "js/resultview.js", "js/xlformat.js", "js/share.js", "js/xsheet.js", "js/xlimport.js", "js/columns.js", "js/school.js", "js/schoolsync.js", "js/send.js", "js/me.js", "js/setup.js", "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js", "models/digits-model.json", "models/digits-model-b.json", "js/print.js", "js/app.js",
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
  // never cache Google sign-in or Google Drive traffic (it carries the teacher's data and tokens)
  if (req.method !== "GET" || /^(?!fonts\.)[a-z0-9.-]+\.googleapis\.com$|^accounts\.google\.com$/.test(new URL(req.url).hostname)) return;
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
