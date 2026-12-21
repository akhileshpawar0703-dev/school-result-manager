/* Google sign-in and Google Drive storage.
   (Marks moving between the teachers of one school: js/schoolsync.js)
   Each teacher's data is one file, "school-result-data.json", in a folder "School Result Manager" in their own Drive.
   The app asks only for the drive.file permission: it can see only the files it made itself.
   Data is always kept on the device too, so the app works without internet and saves to Drive when it can. */

const GDRIVE_SCOPE_FILE = "https://www.googleapis.com/auth/drive.file";
const GDRIVE_SCOPE = `openid email profile ${GDRIVE_SCOPE_FILE}`;
const GDRIVE_FOLDER = "School Result Manager";
const GDRIVE_FILE = "school-result-data.json";
const GAPI = "https://www.googleapis.com";

const GDrive = {
  token: null,
  exp: 0,
  status: "off", // off | ok | saving | reconnect | offline | error
  lastOk: 0,
  fileId: null,
  folder: null,
  busy: false,
  again: false,
  _timer: null,
  _gis: null,
  _armed: false,
  _connecting: false,
  _fails: 0,
  _nextTry: 0,

  /** Google login is offered in the web app when a client ID is set. Android's in-app web view cannot show Google's sign-in page. */
  available() {
    const cfg = typeof SRM_CONFIG !== "undefined" ? SRM_CONFIG : {};
    return !!cfg.googleClientId && !GDrive.native();
  },
  native() {
    return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  },
  ready() {
    return !!(window.google && google.accounts && google.accounts.oauth2);
  },
  /** Load Google's sign-in library early, so the button can open Google's window straight from the tap */
  load() {
    if (!GDrive.available()) return Promise.resolve(false);
    if (GDrive.ready()) return Promise.resolve(true);
    if (GDrive._gis) return GDrive._gis;
    GDrive._gis = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => { GDrive._gis = null; s.remove(); resolve(false); };
      document.head.appendChild(s);
    });
    return GDrive._gis;
  },

  /** Open Google's window (call it straight from a tap). Resolves with the Google user {sub, name, email, picture}. */
  signIn({ hint, prompt = "" } = {}) {
    const p = new Promise((resolve, reject) => {
      if (!GDrive.ready()) return reject(Object.assign(new Error("offline"), { kind: "offline" }));
      const client = google.accounts.oauth2.initTokenClient({
        client_id: SRM_CONFIG.googleClientId,
        scope: GDRIVE_SCOPE,
        login_hint: hint || undefined,
        prompt,
        callback: async (r) => {
          if (!r || r.error) return reject(Object.assign(new Error(r?.error || "failed"), { kind: r?.error === "access_denied" ? "denied" : "other" }));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, GDRIVE_SCOPE_FILE)) return reject(Object.assign(new Error("no drive"), { kind: "nodrive" }));
          GDrive.token = r.access_token;
          GDrive.exp = Date.now() + Math.max(60, (+r.expires_in || 3600) - 120) * 1000;
          try {
            resolve(await GDrive.api(`${GAPI}/oauth2/v3/userinfo`));
          } catch (e) {
            reject(e);
          }
        },
        error_callback: (e) => reject(Object.assign(new Error(e?.type || "popup"), { kind: "popup" })),
      });
      client.requestAccessToken();
    });
    GDrive._connecting = true;
    const done = () => { GDrive._connecting = false; };
    p.then(done, done);
    return p;
  },

  /* ---------- staying connected without any button ----------
     Google gives the app a key for one hour, and browsers let Google's window open only from a tap.
     So when the key is missing or about to run out, the next tap anywhere in the app quietly gets a new one
     (Google's window opens and closes by itself for a teacher who already allowed the app). */
  needsKey() {
    return !GDrive.token || Date.now() > GDrive.exp - 5 * 60000;
  },
  arm() {
    if (GDrive._armed || !GDrive.account() || !GDrive.available()) return;
    GDrive._armed = true;
    document.addEventListener("pointerdown", GDrive.onTouch, true);
  },
  disarm() {
    GDrive._armed = false;
    document.removeEventListener("pointerdown", GDrive.onTouch, true);
  },
  onTouch(e) {
    if (!GDrive.account() || !GDrive.needsKey()) return GDrive.disarm();
    // not while typing in a box, and the status button does it itself
    if (e.target?.closest?.('input:not([type=checkbox]):not([type=radio]), textarea, select, #syncChip, .modal-backdrop')) return;
    if (GDrive._connecting || Date.now() < GDrive._nextTry || !GDrive.ready() || !navigator.onLine) return;
    GDrive.disarm();
    GDrive.quietConnect();
  },
  quietConnect() {
    const acc = GDrive.account();
    if (!acc) return;
    if (GDrive.status !== "ok") GDrive.setStatus("saving");
    GDrive.signIn({ hint: acc.google.email })
      .then((u) => {
        if (u.sub !== acc.google.sub) { GDrive.token = null; GDrive.setStatus("reconnect"); return; }
        GDrive._fails = 0;
        GDrive.sync();
      })
      .catch(() => {
        GDrive._fails++;
        GDrive._nextTry = Date.now() + Math.min(10, 2 * GDrive._fails) * 60000; // try again a little later
        if (GDrive._fails < 4) GDrive.arm();
        GDrive.setStatus(navigator.onLine ? "reconnect" : "offline");
      });
  },

  errText(e) {
    if (!navigator.onLine || e?.kind === "offline") return t("g.errOffline");
    if (e?.kind === "popup" || e?.kind === "denied") return t("g.errPopup");
    if (e?.kind === "nodrive") return t("g.errNoDrive");
    return t("g.errOther", { e: e?.message || String(e) });
  },

  /* ---------- Drive REST ---------- */
  async api(url, opts = {}) {
    if (!GDrive.token || Date.now() > GDrive.exp) throw Object.assign(new Error("reconnect"), { code: 401 });
    const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${GDrive.token}`, ...(opts.headers || {}) } });
    if (res.status === 401) {
      GDrive.token = null;
      throw Object.assign(new Error("reconnect"), { code: 401 });
    }
    if (!res.ok) throw Object.assign(new Error(`Google Drive ${res.status}`), { code: res.status });
    if (res.status === 204) return null;
    return res.json();
  },
  qs(q) {
    return encodeURIComponent(q);
  },
  async folderId() {
    if (GDrive.folder) return GDrive.folder;
    const q = `name='${GDRIVE_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const r = await GDrive.api(`${GAPI}/drive/v3/files?q=${GDrive.qs(q)}&fields=files(id)&spaces=drive`);
    if (r.files?.length) return (GDrive.folder = r.files[0].id);
    const f = await GDrive.api(`${GAPI}/drive/v3/files?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: GDRIVE_FOLDER, mimeType: "application/vnd.google-apps.folder" }),
    });
    return (GDrive.folder = f.id);
  },
  /** the teacher's data file: {id, modifiedTime, appProperties} or null */
  async findFile() {
    const q = `name='${GDRIVE_FILE}' and trashed=false`;
    const r = await GDrive.api(`${GAPI}/drive/v3/files?q=${GDrive.qs(q)}&fields=files(id,modifiedTime,appProperties)&orderBy=modifiedTime%20desc&spaces=drive`);
    const f = r.files?.[0] || null;
    if (f) GDrive.fileId = f.id;
    return f;
  },
  stampOf(meta) {
    return meta ? +(meta.appProperties?.updatedAt || 0) || Date.parse(meta.modifiedTime || 0) || 0 : null;
  },
  async download(id) {
    return GDrive.api(`${GAPI}/drive/v3/files/${id}?alt=media`);
  },
  async multipart(url, method, meta, data) {
    const b = "srm" + Math.random().toString(36).slice(2);
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${data}\r\n--${b}--`;
    return GDrive.api(url, { method, headers: { "Content-Type": `multipart/related; boundary=${b}` }, body });
  },
  async upload(state) {
    // auto "1": only marks that came in by themselves were changed since the last copy
    const meta = { appProperties: { updatedAt: String(state.updatedAt || 0), auto: GDrive.manual() ? "0" : "1" } };
    const data = JSON.stringify(state);
    if (GDrive.fileId) {
      try {
        await GDrive.multipart(`${GAPI}/upload/drive/v3/files/${GDrive.fileId}?uploadType=multipart&fields=id`, "PATCH", meta, data);
        return;
      } catch (e) {
        if (e.code !== 404) throw e;
        GDrive.fileId = null; // the file was deleted in Drive: make it again
      }
    }
    const f = await GDrive.multipart(`${GAPI}/upload/drive/v3/files?uploadType=multipart&fields=id`, "POST",
      { ...meta, name: GDRIVE_FILE, mimeType: "application/json", parents: [await GDrive.folderId()] }, data);
    GDrive.fileId = f.id;
  },
  /** keep the copy that was not chosen, as a dated backup file in the same Drive folder */
  async backup(state) {
    const d = new Date();
    const name = `school-result-backup-${GDrive.day(d)}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}.json`;
    await GDrive.multipart(`${GAPI}/upload/drive/v3/files?uploadType=multipart&fields=id`, "POST",
      { name, mimeType: "application/json", parents: [await GDrive.folderId()], appProperties: { srmKind: "backup" } }, JSON.stringify(state));
  },
  day(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  },
  /** one copy a day in the Drive folder (the newest 10 days are kept) – nothing to press */
  async dailyBackup() {
    const acc = GDrive.account();
    if (!acc || GDrive.isEmpty(App.state)) return;
    const day = GDrive.day();
    const key = `srm_daily:${acc.id}`;
    if (localStorage.getItem(key) === day) return;
    const q = (k, v) => GDrive.qs(`appProperties has { key='${k}' and value='${v}' } and trashed=false`);
    const today = await GDrive.api(`${GAPI}/drive/v3/files?q=${q("srmDaily", day)}&fields=files(id)&spaces=drive`);
    if (!today.files?.length) {
      await GDrive.multipart(`${GAPI}/upload/drive/v3/files?uploadType=multipart&fields=id`, "POST",
        { name: `school-result-backup-${day}.json`, mimeType: "application/json", parents: [await GDrive.folderId()], appProperties: { srmKind: "daily", srmDaily: day } },
        JSON.stringify(App.state));
    }
    localStorage.setItem(key, day);
    const all = await GDrive.api(`${GAPI}/drive/v3/files?q=${q("srmKind", "daily")}&fields=files(id,appProperties)&spaces=drive&pageSize=100`);
    const old = (all.files || []).sort((a, b) => String(b.appProperties?.srmDaily).localeCompare(String(a.appProperties?.srmDaily))).slice(10);
    for (const f of old) await GDrive.api(`${GAPI}/drive/v3/files/${f.id}`, { method: "DELETE" }).catch(() => {});
  },
  /** backups in Drive, newest first: [{id, name, modifiedTime, kind}] */
  async listBackups() {
    const out = [];
    for (const kind of ["daily", "backup"]) {
      const q = GDrive.qs(`appProperties has { key='srmKind' and value='${kind}' } and trashed=false`);
      const r = await GDrive.api(`${GAPI}/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&spaces=drive&pageSize=100`);
      for (const f of r.files || []) out.push({ ...f, kind });
    }
    return out.sort((a, b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)));
  },
  /** Settings → backups kept in Google Drive: open one */
  async openBackups() {
    if (!GDrive.account()) return;
    if (GDrive.needsKey()) return GDrive.reconnect();
    let list;
    try {
      list = await GDrive.listBackups();
    } catch (e) {
      return UI.toast(GDrive.errText(e), "err");
    }
    const lang = currentLang() === "mr" ? "mr-IN" : "en-IN";
    const when = (f) => new Date(f.modifiedTime).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" });
    const m = UI.modal({
      title: t("g.backupsTitle"),
      body: `<p class="muted">${esc(t("g.backupsHelp"))}</p>
        ${list.length ? `<ul class="bk-list">${list.map((f) => `<li><span class="bk-ic">${f.kind === "daily" ? "🗓️" : "🗂️"}</span>
          <div><b>${esc(when(f))}</b><small>${esc(f.kind === "daily" ? t("g.dailyCopy") : t("g.otherCopy"))}</small></div>
          <button class="btn btn-ghost btn-sm" data-bk="${esc(f.id)}">♻️ ${esc(t("g.useCopy"))}</button></li>`).join("")}</ul>`
          : `<p class="empty">${esc(t("g.noBackups"))}</p>`}`,
    });
    m.querySelectorAll("[data-bk]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        const data = await GDrive.download(b.dataset.bk);
        if (!data || !Array.isArray(data.classes)) throw new Error("bad");
        m.remove();
        UI.modal({
          title: t("g.useCopy"),
          body: `<p>${esc(t("g.useCopyAsk", { s: GDrive.summary(data, data.updatedAt) }))}</p>`,
          actions: [
            { label: t("cancel"), cls: "btn-ghost" },
            {
              label: "♻️ " + t("g.useCopy"), cls: "btn-primary", onClick: async () => {
                await GDrive.backup(App.state).catch(() => {}); // today's data is kept too
                App.state = Store.normalize(data);
                App.save();
                App.render();
                UI.toast(t("restored"));
              },
            },
          ],
        });
      } catch (e) {
        b.disabled = false;
        UI.toast(GDrive.errText(e), "err");
      }
    }));
  },
  /** read the teacher's data from Drive: {state, stamp} or null */
  async pull() {
    const meta = await GDrive.findFile();
    if (!meta) return null;
    const state = await GDrive.download(meta.id);
    return { state, stamp: GDrive.stampOf(meta) || state.updatedAt || 0 };
  },

  /* ---------- keeping the device and Drive in step ---------- */
  account() {
    return Auth.current?.google ? Auth.current : null;
  },
  isEmpty(st) {
    return !st || (!(st.classes || []).length && !(st.register || []).length);
  },
  setBase(v) {
    const a = GDrive.account();
    if (a) Auth.update(a.id, { google: { ...a.google, base: v } });
  },
  setStatus(s) {
    GDrive.status = s;
    if (s === "ok") GDrive.lastOk = Date.now();
    GDrive.paint();
  },

  /** did the teacher change anything by hand since the last time Drive and this device were in step?
      (marks that came in by themselves from subject teachers can always be brought in again) */
  manualKey() {
    return `srm_manual:${Auth.current?.id || ""}`;
  },
  manual() {
    return localStorage.getItem(GDrive.manualKey()) === "1";
  },
  setManual(v) {
    try { v ? localStorage.setItem(GDrive.manualKey(), "1") : localStorage.removeItem(GDrive.manualKey()); } catch (e) { /* ignore */ }
  },

  /** called after every save: send to Drive a few seconds later */
  changed({ auto = false } = {}) {
    if (!GDrive.account()) return;
    if (!auto) GDrive.setManual(true);
    clearTimeout(GDrive._timer);
    GDrive._timer = setTimeout(() => GDrive.sync(), 2500);
    if (GDrive.status === "ok") GDrive.setStatus("pending");
  },

  async sync() {
    const acc = GDrive.account();
    if (!acc) return;
    clearTimeout(GDrive._timer);
    if (!GDrive.token || Date.now() > GDrive.exp) { GDrive.arm(); return GDrive.setStatus("reconnect"); }
    if (!navigator.onLine) return GDrive.setStatus("offline");
    if (GDrive.busy) { GDrive.again = true; return; }
    GDrive.busy = true;
    GDrive.setStatus("saving");
    try {
      const meta = await GDrive.findFile();
      const R = GDrive.stampOf(meta);
      const L = App.state.updatedAt || 0;
      const B = Auth.account(acc.id).google.base || 0;
      // every save has its own time stamp, so "different from the last synced stamp" means "changed since then"
      const remoteChanged = R !== null && R !== B && R !== L;
      const localChanged = L !== B && R !== L && !(B === 0 && GDrive.isEmpty(App.state));
      let again = false;
      if (R === null) {
        await GDrive.upload(App.state);
        GDrive.setBase(L);
      } else if (R === L) {
        GDrive.setBase(L);
      } else if (remoteChanged && localChanged) {
        // both copies changed. Marks that came in by themselves from subject teachers can always be brought in
        // again, so only the teacher's own changes on two devices need a question.
        const remote = await GDrive.download(meta.id);
        const remoteAuto = meta.appProperties?.auto === "1";
        const keep = !GDrive.manual() ? "drive" : remoteAuto ? "device" : await GDrive.askWhich(remote, R, App.state, L);
        const asked = GDrive.manual() && !remoteAuto;
        if (keep === "drive") {
          if (asked) await GDrive.backup(App.state);
          GDrive.keepLinks(remote, App.state);
          GDrive.apply(remote, R);
        } else {
          if (asked) await GDrive.backup(remote);
          GDrive.keepLinks(App.state, remote);
          Store.save(App.state); // new stamp, so other devices see this as the newest copy
          await GDrive.upload(App.state);
          GDrive.setBase(App.state.updatedAt);
        }
        again = true;
      } else if (remoteChanged || (B === 0 && GDrive.isEmpty(App.state))) {
        GDrive.apply(await GDrive.download(meta.id), R);
        UI.toast(t("g.pulled"));
      } else if (localChanged) {
        await GDrive.upload(App.state);
        GDrive.setBase(L);
      }
      if ((App.state.updatedAt || 0) === (Auth.account(acc.id).google.base || 0)) GDrive.setManual(false);
      GDrive.setStatus("ok");
      GDrive.dailyBackup().catch((e) => console.warn("daily backup", e));
      if (typeof SchoolSync !== "undefined") SchoolSync.run({ force: again }); // marks to / from the other teachers of the school
    } catch (e) {
      console.warn("Drive sync", e);
      if (e.code === 401) GDrive.arm();
      GDrive.setStatus(e.code === 401 ? "reconnect" : navigator.onLine ? "error" : "offline");
    } finally {
      GDrive.busy = false;
      if (GDrive.again) { GDrive.again = false; GDrive._timer = setTimeout(() => GDrive.sync(), 300); }
    }
  },

  /** two copies met: subject teachers' files connected in either copy stay connected */
  keepLinks(target, other) {
    for (const oc of other?.classes || []) {
      const c = (target.classes || []).find((x) => x.id === oc.id);
      if (!c) continue;
      c.links = Array.isArray(c.links) ? c.links : [];
      for (const l of oc.links || []) if (l?.id && !c.links.some((x) => x.id === l.id)) c.links.push({ id: l.id });
    }
  },

  /** use data that came from Drive */
  apply(remote, stamp) {
    const st = Store.normalize(remote);
    st.updatedAt = stamp;
    Store.save(st, { stamp: false });
    App.state = st;
    App.clearSel?.();
    App.render();
    GDrive.setBase(stamp);
  },

  summary(st, stamp) {
    const n = (st.classes || []).reduce((s, c) => s + (c.students || []).length, 0);
    const when = stamp ? new Date(stamp).toLocaleString(currentLang() === "mr" ? "mr-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }) : "–";
    return t("g.summary", { c: fmt((st.classes || []).length), n: fmt(n), when });
  },

  /** both copies changed: let the teacher choose. Resolves "drive" or "device". */
  askWhich(remote, R, local, L) {
    return new Promise((resolve) => {
      let chosen = "device";
      const m = UI.modal({
        title: t("g.conflictTitle"),
        body: `<p>${esc(t("g.conflictText"))}</p>
          <div class="keep-grid">
            <button class="keep-card" data-keep="drive"><span>☁️</span><b>${esc(t("g.keepDrive"))}</b><small>${esc(GDrive.summary(remote, R))}</small></button>
            <button class="keep-card" data-keep="device"><span>📱</span><b>${esc(t("g.keepDevice"))}</b><small>${esc(GDrive.summary(local, L))}</small></button>
          </div>
          <p class="muted small">🗂 ${esc(t("g.backupNote"))}</p>`,
      });
      m.querySelector("[data-close]").remove(); // a choice is needed
      const done = () => { resolve(chosen); };
      m.querySelectorAll("[data-keep]").forEach((b) => b.addEventListener("click", () => { chosen = b.dataset.keep; m.close(); done(); }));
      // closing by Escape / backdrop keeps this device's copy (the Drive copy is backed up first)
      const obs = new MutationObserver(() => { if (!m.isConnected) { obs.disconnect(); done(); } });
      obs.observe(document.getElementById("modalRoot"), { childList: true });
    });
  },

  /** reconnect after the Google session ran out (from a tap) */
  reconnect() {
    const acc = GDrive.account();
    if (!acc) return;
    if (!GDrive.ready()) {
      GDrive.load().then((ok) => UI.toast(ok ? t("g.tapAgain") : t("g.errOffline"), ok ? "ok" : "err"));
      return;
    }
    GDrive.setStatus("saving");
    GDrive.signIn({ hint: acc.google.email })
      .then((u) => {
        if (u.sub !== acc.google.sub) {
          GDrive.token = null;
          GDrive.setStatus("reconnect");
          return UI.toast(t("g.wrongUser", { email: u.email, want: acc.google.email }), "err");
        }
        GDrive.sync();
      })
      .catch((e) => { GDrive.setStatus("reconnect"); UI.toast(GDrive.errText(e), "err"); });
  },

  /** link the signed-in (PIN) account to Google */
  link() {
    const acc = Auth.current;
    if (!GDrive.ready()) {
      GDrive.load().then((ok) => UI.toast(ok ? t("g.tapAgain") : t("g.errOffline"), ok ? "ok" : "err"));
      return;
    }
    GDrive.signIn({ hint: acc.email || undefined })
      .then((u) => GDrive.linkUser(u))
      .catch((e) => UI.toast(GDrive.errText(e), "err"));
  },
  /** this Google user now keeps the signed-in teacher's data (data already in that Drive comes down) */
  linkUser(u) {
    const acc = Auth.current;
    if (!acc) return;
    const other = Auth.db().accounts.find((a) => a.google?.sub === u.sub && a.id !== acc.id);
    if (other) { GDrive.token = null; return UI.toast(t("g.usedElsewhere", { name: other.name }), "err"); }
    Auth.update(acc.id, { email: u.email || acc.email || "", google: { sub: u.sub, email: u.email, picture: u.picture || "", base: 0 } });
    UI.toast(t("g.linked"));
    App.render();
    GDrive.sync();
  },

  /** small status button in the top bar */
  paint() {
    const el = document.getElementById("syncChip");
    if (!el) return;
    const acc = GDrive.account();
    el.hidden = !acc;
    if (!acc) return;
    let s = GDrive.status === "off" ? "reconnect" : GDrive.status;
    // waiting for the next tap to renew Google's key by itself: nothing for the teacher to do
    const auto = s === "reconnect" && GDrive._armed && GDrive._fails === 0 && navigator.onLine;
    if (auto) s = "pending";
    const time = GDrive.lastOk ? new Date(GDrive.lastOk).toLocaleTimeString(currentLang() === "mr" ? "mr-IN" : "en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
    const map = {
      ok: ["✓", t("g.ok", { time })],
      pending: ["•", auto ? t("g.autoConnect") : t("g.saving")],
      saving: ["⟳", t("g.saving")],
      reconnect: ["⚠", t("g.reconnect")],
      offline: ["✕", t("g.offline")],
      error: ["⚠", t("g.error")],
    };
    const [icon, title] = map[s] || map.reconnect;
    el.className = `sync-chip s-${s}`;
    el.title = title;
    el.setAttribute("aria-label", title);
    el.innerHTML = `<span class="sc-cloud">☁️</span><span class="sc-icon">${icon}</span><span class="sc-text">${esc(s === "reconnect" ? t("g.chipConnect") : s === "ok" ? "Drive" : s === "offline" ? t("g.chipOffline") : "Drive")}</span>`;
  },

  init() {
    document.getElementById("syncChip")?.addEventListener("click", () => {
      if (["reconnect", "error", "offline", "off"].includes(GDrive.status)) GDrive.reconnect();
      else GDrive.sync();
    });
    document.addEventListener("visibilitychange", () => {
      if (!GDrive.account()) return;
      if (document.hidden) { if (GDrive._timer) GDrive.sync(); } else GDrive.sync();
    });
    window.addEventListener("online", () => GDrive.account() && GDrive.sync());
    window.addEventListener("offline", () => GDrive.account() && GDrive.setStatus("offline"));
    if (typeof SchoolSync !== "undefined") SchoolSync.init();
    // every minute: if the key is running out, the next tap renews it
    clearInterval(GDrive._keyTick);
    GDrive._keyTick = setInterval(() => { if (GDrive.account() && GDrive.needsKey()) GDrive.arm(); }, 60000);
    if (GDrive.account()) {
      GDrive.load();
      if (GDrive.token) GDrive.sync();
      else {
        GDrive.arm();
        GDrive.setStatus(GDrive._connecting ? "saving" : "reconnect");
      }
    }
  },
};
