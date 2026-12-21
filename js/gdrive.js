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
    return new Promise((resolve, reject) => {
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
    const name = `school-result-backup-${d.toISOString().slice(0, 10)}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}.json`;
    await GDrive.multipart(`${GAPI}/upload/drive/v3/files?uploadType=multipart&fields=id`, "POST",
      { name, mimeType: "application/json", parents: [await GDrive.folderId()] }, JSON.stringify(state));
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
    if (!GDrive.token || Date.now() > GDrive.exp) return GDrive.setStatus("reconnect");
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
      if (typeof SchoolSync !== "undefined") SchoolSync.run({ force: again }); // marks to / from the other teachers of the school
    } catch (e) {
      console.warn("Drive sync", e);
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
    GDrive.signIn({})
      .then((u) => {
        const other = Auth.db().accounts.find((a) => a.google?.sub === u.sub && a.id !== acc.id);
        if (other) { GDrive.token = null; return UI.toast(t("g.usedElsewhere", { name: other.name }), "err"); }
        Auth.update(acc.id, { google: { sub: u.sub, email: u.email, picture: u.picture || "", base: 0 } });
        UI.toast(t("g.linked"));
        App.render();
        GDrive.sync();
      })
      .catch((e) => UI.toast(GDrive.errText(e), "err"));
  },

  /** small status button in the top bar */
  paint() {
    const el = document.getElementById("syncChip");
    if (!el) return;
    const acc = GDrive.account();
    el.hidden = !acc;
    if (!acc) return;
    const s = GDrive.status === "off" ? "reconnect" : GDrive.status;
    const time = GDrive.lastOk ? new Date(GDrive.lastOk).toLocaleTimeString(currentLang() === "mr" ? "mr-IN" : "en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
    const map = {
      ok: ["✓", t("g.ok", { time })],
      pending: ["•", t("g.saving")],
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
    if (GDrive.account()) {
      GDrive.load();
      if (GDrive.token) GDrive.sync();
      else GDrive.setStatus("reconnect");
    }
  },
};
