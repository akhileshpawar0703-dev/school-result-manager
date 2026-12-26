/* Online storage with Firebase (free Spark plan): login with Gmail or with a mobile number + 6-digit PIN,
   each teacher's data in Firestore, and marks moving between the teachers of one school (js/schoolsync.js).

   No Firebase library is loaded: the app talks to Firebase's web addresses directly.
   - Login: Identity Toolkit (accounts:signUp / signInWithPassword / signInWithIdp). A mobile login is a Firebase
     e-mail/password account with a made-up address (91<number>@mobile.school-result.app) – no SMS, nothing to pay.
     Gmail: Google's own "Sign in with Google" button gives a Google ID token, which Firebase turns into a login.
   - The login stays: Firebase's refresh token renews the one-hour key by itself, without any tap.
   - Data: users/<uid>/blobs/main (a small document) + users/<uid>/blobs/main/parts/p0, p1 … (the JSON in pieces,
     because one Firestore document holds at most 1 MB). Daily copies: users/<uid>/blobs/daily-YYYY-MM-DD.
   - Data is always kept on the device too, so the app works without internet and sends changes when it can. */

const FIRESTORE = "https://firestore.googleapis.com/v1";
const IDTK = "https://identitytoolkit.googleapis.com/v1";
const SECURETOKEN = "https://securetoken.googleapis.com/v1";
const MOBILE_DOMAIN = "mobile.school-result.app";
const PART_CHARS = 250000; // ≤ 750 KB even when every character is Devanagari (3 bytes)

const Cloud = {
  idToken: null,
  exp: 0,
  status: "off", // off | ok | pending | saving | login | offline | error
  lastOk: 0,
  busy: false,
  again: false,
  _timer: null,
  _gis: null,
  _onCred: null,

  cfg() {
    return (typeof SRM_CONFIG !== "undefined" && SRM_CONFIG.firebase) || {};
  },
  /** online accounts are offered when the Firebase settings are filled in (js/config.js) */
  available() {
    const c = Cloud.cfg();
    return !!(c.apiKey && c.projectId);
  },
  /** Google's sign-in page does not open inside Android's in-app web view */
  native() {
    return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  },
  /** Gmail login: Google's button on the website; in the Android app the phone's own Google sign-in (plugin) */
  googleOk() {
    return Cloud.available() && !!Cloud.cfg().googleClientId && (!Cloud.native() || Cloud.nativeGoogle());
  },
  nativeGoogle() {
    const C = window.Capacitor;
    return !!(C && (C.isPluginAvailable ? C.isPluginAvailable("SocialLogin") : C.Plugins?.SocialLogin));
  },
  /** Android app: the phone's Google account chooser → Google ID token */
  async nativeGoogleToken() {
    const SL = Native.plugin("SocialLogin");
    if (!Cloud._slInit) {
      await SL.initialize({ google: { webClientId: Cloud.cfg().googleClientId, mode: "online", skipAuthOnlyAuthorizationAfterSignIn: true } });
      Cloud._slInit = true;
    }
    const res = await SL.login({ provider: "google", options: {} });
    const tok = res?.result?.idToken;
    SL.logout({ provider: "google" }).catch(() => {}); // the account chooser shows again next time
    if (!tok) throw Cloud.err("GOOGLE_NO_TOKEN", "Google did not give a login");
    return tok;
  },
  account() {
    return Auth.current?.cloud ? Auth.current : null;
  },

  /* ================= login ================= */
  mobileOf(v) {
    const d = String(v || "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    return /^[6-9]\d{9}$/.test(d) ? d : "";
  },
  mobileEmail(m) {
    return `91${m}@${MOBILE_DOMAIN}`;
  },
  pinPass(m, pin) {
    return `srm:${m}:${pin}`;
  },
  err(code, message) {
    return Object.assign(new Error(message || code), { code });
  },
  errText(e) {
    const c = String(e?.code || e?.message || "");
    if (!navigator.onLine || c === "offline" || c === "TypeError") return t("cl.errOffline");
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|USER_NOT_FOUND/.test(c)) return t("cl.errLogin");
    if (/EMAIL_EXISTS/.test(c)) return t("cl.errExists");
    if (/TOO_MANY_ATTEMPTS/.test(c)) return t("cl.errMany");
    if (/USER_DISABLED/.test(c)) return t("cl.errDisabled");
    if (/FEDERATED_USER_ID_ALREADY_LINKED|CREDENTIAL_ALREADY_IN_USE/.test(c)) return t("cl.errLinked");
    if (/CREDENTIAL_TOO_OLD|TOKEN_EXPIRED/.test(c)) return t("cl.errOld");
    // adding mobile + PIN to a Gmail login: blocked by Firebase's "Email enumeration protection" (same error code)
    if (Cloud.enumBlocked(e)) return t("cl.errEnumProt");
    if (/OPERATION_NOT_ALLOWED/.test(c)) return t(e?.via === "google" ? "cl.errSetupGoogle" : "cl.errSetupMobile");
    if (c === "401" || c === "login") return t("cl.errSession");
    return t("cl.errOther", { e: e?.message || c });
  },
  async post(url, body) {
    let res;
    try {
      res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch (e) {
      throw Cloud.err("offline");
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Cloud.err(j.error?.message || String(res.status), j.error?.message);
    return j;
  },
  idtk(method, body) {
    return Cloud.post(`${IDTK}/accounts:${method}?key=${Cloud.cfg().apiKey}`, body).catch((e) => {
      e.via = method === "signInWithIdp" ? "google" : "mobile"; // which login way, for the message
      e.method = method;
      throw e;
    });
  },
  /** a login answer → {uid, idToken, refresh, email, name, picture, isNew} and the key is kept in memory */
  took(r) {
    Cloud.idToken = r.idToken;
    Cloud._uid = r.localId;
    Cloud.exp = Date.now() + (+r.expiresIn || 3600) * 1000 - 60000;
    return { uid: r.localId, idToken: r.idToken, refresh: r.refreshToken, email: (r.email || "").toLowerCase(), name: r.displayName || r.fullName || "", picture: r.photoUrl || "", isNew: !!r.isNewUser };
  },
  async signUpMobile(m, pin) {
    return Cloud.took(await Cloud.idtk("signUp", { email: Cloud.mobileEmail(m), password: Cloud.pinPass(m, pin), returnSecureToken: true }));
  },
  async signInMobile(m, pin) {
    return Cloud.took(await Cloud.idtk("signInWithPassword", { email: Cloud.mobileEmail(m), password: Cloud.pinPass(m, pin), returnSecureToken: true }));
  },
  /** a Google ID token (from Google's button) → Firebase login; with linkTo, adds Gmail to that login */
  async signInGoogle(credential, linkTo) {
    const r = await Cloud.idtk("signInWithIdp", {
      postBody: `id_token=${credential}&providerId=google.com`,
      requestUri: location.origin + location.pathname,
      returnSecureToken: true,
      returnIdpCredential: true,
      ...(linkTo ? { idToken: linkTo } : {}),
    });
    if (r.errorMessage) throw Cloud.err(r.errorMessage);
    const out = Cloud.took(r);
    out.email = (r.email || r.rawUserInfo && JSON.parse(r.rawUserInfo).email || "").toLowerCase();
    return out;
  },
  /** the ways this login can be used: {mobile, gmail} */
  async ways() {
    const r = await Cloud.idtk("lookup", { idToken: await Cloud.token() });
    const u = r.users?.[0] || {};
    const out = { mobile: "", gmail: "" };
    for (const p of u.providerUserInfo || []) {
      const e = String(p.email || "").toLowerCase();
      if (p.providerId === "password" && e.endsWith("@" + MOBILE_DOMAIN)) out.mobile = e.split("@")[0].replace(/^91/, "");
      if (p.providerId === "google.com") out.gmail = e;
    }
    return out;
  },
  /** a new PIN (after checking the old one, or right after a Gmail login) */
  enumBlocked(e) {
    return /OPERATION_NOT_ALLOWED/.test(String(e?.code) + " " + String(e?.message)) && (e?.method === "update" || /verify the new email/i.test(String(e?.message)));
  },
  async setPin(m, pin) {
    const r = await Cloud.idtk("update", { idToken: await Cloud.token(), email: Cloud.mobileEmail(m), password: Cloud.pinPass(m, pin), returnSecureToken: true });
    const out = Cloud.took(r);
    Auth.update(Auth.current.id, { cloud: { ...Auth.account(Auth.current.id).cloud, refresh: out.refresh, mobile: m } });
    return out;
  },
  /** a valid one-hour key, renewed by itself with the refresh token */
  async token() {
    if (Cloud.idToken && Date.now() < Cloud.exp) return Cloud.idToken;
    const acc = Cloud.account();
    const refresh = acc && Auth.account(acc.id)?.cloud?.refresh;
    if (!refresh) throw Cloud.err("login");
    let res;
    try {
      res = await fetch(`${SECURETOKEN}/token?key=${Cloud.cfg().apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refresh)}`,
      });
    } catch (e) {
      throw Cloud.err("offline");
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Cloud.err(res.status === 400 || res.status === 401 ? "login" : String(res.status), j.error?.message);
    Cloud.idToken = j.id_token;
    Cloud.exp = Date.now() + (+j.expires_in || 3600) * 1000 - 60000;
    if (j.refresh_token && j.refresh_token !== refresh) Auth.update(acc.id, { cloud: { ...Auth.account(acc.id).cloud, refresh: j.refresh_token } });
    return Cloud.idToken;
  },

  /* ---------- Google's button ---------- */
  ready() {
    return !!window.google?.accounts?.id;
  },
  load() {
    if (Cloud.ready()) return Promise.resolve(true);
    if (Cloud._gis) return Cloud._gis;
    Cloud._gis = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve(Cloud.ready());
      s.onerror = () => { Cloud._gis = null; s.remove(); resolve(false); };
      document.head.appendChild(s);
    });
    return Cloud._gis;
  },
  /** draw Google's "Sign in with Google" button in el; onCredential gets the Google ID token */
  async googleButton(el, { text = "continue_with", onCredential } = {}) {
    if (!el || !Cloud.googleOk()) return false;
    Cloud._onCred = onCredential;
    if (Cloud.native()) {
      // Android app: our own button opens the phone's Google account chooser
      el.innerHTML = `<button type="button" class="btn btn-google btn-lg btn-block g-native">✉️ ${esc(t(text === "signup_with" ? "cl.gSignup" : "cl.gContinue"))}</button>`;
      el.querySelector("button").addEventListener("click", async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          const tok = await Cloud.nativeGoogleToken();
          if (Cloud._onCred) await Cloud._onCred(tok);
        } catch (err) {
          const msg = String(err?.message || err?.code || err);
          if (!/cancel/i.test(msg)) UI.toast(t("cl.gAppError", { e: msg }), "err");
        } finally {
          if (b.isConnected) b.disabled = false;
        }
      });
      return true;
    }
    if (!(await Cloud.load()) || !el.isConnected) { if (el.isConnected) el.innerHTML = `<p class="muted small center">${esc(t("cl.errOffline"))}</p>`; return false; }
    google.accounts.id.initialize({
      client_id: Cloud.cfg().googleClientId,
      callback: (r) => Cloud._onCred && Cloud._onCred(r.credential),
      ux_mode: "popup",
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    el.innerHTML = "";
    google.accounts.id.renderButton(el, {
      type: "standard", theme: "outline", size: "large", shape: "pill", text, logo_alignment: "left",
      width: Math.max(220, Math.min(400, el.clientWidth || 320)), locale: currentLangSafe(),
    });
    return true;
  },

  /* ================= Firestore ================= */
  base() {
    return `projects/${Cloud.cfg().projectId}/databases/(default)/documents`;
  },
  async fs(path, { method = "GET", body, query = "" } = {}) {
    const tok = await Cloud.token();
    let res;
    try {
      res = await fetch(`${FIRESTORE}/${Cloud.base()}${path ? "/" + path : ""}${query}`, {
        method,
        headers: { Authorization: `Bearer ${tok}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw Cloud.err("offline");
    }
    if (res.status === 401) { Cloud.idToken = null; throw Cloud.err("401"); }
    if (res.status === 404 && method === "GET") return null;
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Cloud.err(String(res.status), j.error?.message || `Firestore ${res.status}`);
    return j;
  },
  enc(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === "boolean") return { booleanValue: v };
    if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === "string") return { stringValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(Cloud.enc) } };
    return { mapValue: { fields: Cloud.encFields(v) } };
  },
  encFields(o) {
    const f = {};
    for (const [k, v] of Object.entries(o)) f[k] = Cloud.enc(v);
    return f;
  },
  dec(v) {
    if (!v) return null;
    if ("stringValue" in v) return v.stringValue;
    if ("integerValue" in v) return +v.integerValue;
    if ("doubleValue" in v) return +v.doubleValue;
    if ("booleanValue" in v) return v.booleanValue;
    if ("nullValue" in v) return null;
    if ("arrayValue" in v) return (v.arrayValue.values || []).map(Cloud.dec);
    if ("mapValue" in v) return Cloud.decFields(v.mapValue.fields || {});
    if ("timestampValue" in v) return v.timestampValue;
    return null;
  },
  decFields(f) {
    const o = {};
    for (const [k, v] of Object.entries(f || {})) o[k] = Cloud.dec(v);
    return o;
  },
  full(path) {
    return `${Cloud.base()}/${path}`;
  },
  async getDoc(path) {
    const d = await Cloud.fs(path);
    return d ? { ...Cloud.decFields(d.fields), _id: d.name.split("/").pop() } : null;
  },
  /** several writes at once (all or nothing): [{set: path, data}] or [{del: path}] */
  commit(writes) {
    return Cloud.fs("", {
      method: "POST",
      query: ":commit",
      // w.create: only if it does not exist yet; w.mask: change only these fields
      body: { writes: writes.map((w) => (w.del ? { delete: Cloud.full(w.del) } : {
        update: { name: Cloud.full(w.set), fields: Cloud.encFields(w.data) },
        ...(w.create ? { currentDocument: { exists: false } } : {}),
        ...(w.mask ? { updateMask: { fieldPaths: w.mask } } : {}),
      })) },
    }).then((r) => r, (e) => { throw e; });
  },
  async listDocs(path) {
    const out = [];
    let page = "";
    do {
      const r = await Cloud.fs(path, { query: `?pageSize=300${page ? "&pageToken=" + encodeURIComponent(page) : ""}` });
      for (const d of r?.documents || []) out.push({ ...Cloud.decFields(d.fields), _id: d.name.split("/").pop() });
      page = r?.nextPageToken || "";
    } while (page);
    return out;
  },
  /** documents of a collection where field == value */
  async where(collection, field, value) {
    const r = await Cloud.fs("", {
      method: "POST",
      query: ":runQuery",
      body: { structuredQuery: { from: [{ collectionId: collection }], where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: Cloud.enc(value) } } } },
    });
    return (Array.isArray(r) ? r : []).filter((x) => x.document).map((x) => ({ ...Cloud.decFields(x.document.fields), _id: x.document.name.split("/").pop() }));
  },

  /** query: {from, parent?, where: [[field, op, value]], order?: field, limit?} – ops EQUAL, GREATER_THAN_OR_EQUAL, LESS_THAN, ARRAY_CONTAINS */
  async query({ from, parent = "", where = [], order, limit }) {
    const f = where.map(([field, op, value]) => ({ fieldFilter: { field: { fieldPath: field }, op, value: Cloud.enc(value) } }));
    const q = { from: [{ collectionId: from }] };
    if (f.length) q.where = f.length === 1 ? f[0] : { compositeFilter: { op: "AND", filters: f } };
    if (order) q.orderBy = [{ field: { fieldPath: order } }];
    if (limit) q.limit = limit;
    const r = await Cloud.fs(parent, { method: "POST", query: ":runQuery", body: { structuredQuery: q } });
    return (Array.isArray(r) ? r : []).filter((x) => x.document).map((x) => ({ ...Cloud.decFields(x.document.fields), _id: x.document.name.split("/").pop() }));
  },

  /* ---------- a big JSON kept in pieces ---------- */
  uid() {
    return Cloud.account()?.cloud?.uid || Cloud._uid;
  },
  /** "main" → my own blob; a full path ("schools/…/blobs/register") → that one */
  blobPath(name) {
    return name.includes("/") ? name : `users/${Cloud.uid()}/blobs/${name}`;
  },
  async saveBlob(name, obj, extra = {}) {
    const path = Cloud.blobPath(name);
    const s = JSON.stringify(obj);
    const n = Math.max(1, Math.ceil(s.length / PART_CHARS));
    const old = await Cloud.getDoc(path).catch(() => null);
    const writes = [];
    for (let i = 0; i < n; i++) writes.push({ set: `${path}/parts/p${i}`, data: { s: s.slice(i * PART_CHARS, (i + 1) * PART_CHARS) } });
    for (let i = n; i < (old?.n || 0); i++) writes.push({ del: `${path}/parts/p${i}` });
    writes.push({ set: path, data: { n, size: s.length, updatedAt: obj.updatedAt || 0, savedAt: Date.now(), ...extra } });
    await Cloud.commit(writes);
  },
  async loadBlob(name, meta) {
    const path = Cloud.blobPath(name);
    meta = meta || (await Cloud.getDoc(path));
    if (!meta) return null;
    const parts = await Cloud.listDocs(`${path}/parts`);
    const by = Object.fromEntries(parts.map((p) => [p._id, p.s || ""]));
    let s = "";
    for (let i = 0; i < (meta.n || 1); i++) s += by[`p${i}`] || "";
    return JSON.parse(s);
  },
  async deleteBlob(name, meta) {
    const path = Cloud.blobPath(name);
    const writes = [];
    for (let i = 0; i < (meta?.n || 1); i++) writes.push({ del: `${path}/parts/p${i}` });
    writes.push({ del: path });
    await Cloud.commit(writes);
  },

  /* ---------- school directory: who is behind a mobile number / Gmail (for subject teachers' marks) ---------- */
  dirKey(v) {
    const m = Cloud.mobileOf(v);
    if (m) return "m91" + m;
    const e = String(v || "").trim().toLowerCase();
    return /^[^\s@/]+@[^\s@/]+\.[^\s@/]{2,}$/.test(e) ? "e" + e : "";
  },
  async publishDirectory() {
    const a = Cloud.account();
    if (!a) return;
    const c = Auth.account(a.id).cloud;
    const data = { uid: c.uid, name: App.state?.settings?.teacherName || a.name || "", school: App.state?.settings?.schoolName || "", udise: App.state?.settings?.udise || "" };
    const keys = [c.mobile ? "m91" + c.mobile : "", c.gmail ? "e" + c.gmail : ""].filter(Boolean);
    const sig = JSON.stringify([keys, data]);
    if (localStorage.getItem(`srm_dir:${a.id}`) === sig) return;
    for (const k of keys) await Cloud.commit([{ set: `directory/${k}`, data }]).catch((e) => console.warn("directory", k, e));
    localStorage.setItem(`srm_dir:${a.id}`, sig);
  },
  /** a mobile number or Gmail → {uid, name, school} of a registered teacher, or null */
  async lookup(v) {
    const k = Cloud.dirKey(v);
    if (!k) return null;
    return Cloud.getDoc(`directory/${k}`);
  },

  /* ================= keeping this device and the cloud in step ================= */
  isEmpty(st) {
    return !st || (!(st.classes || []).length && !(st.register || []).length);
  },
  /** v = time stamp of the copy this device and the cloud both have; s = that copy (kept to merge two devices' changes later) */
  setBase(v, s) {
    const a = Cloud.account();
    if (!a) return;
    Auth.update(a.id, { cloud: { ...Auth.account(a.id).cloud, base: v } });
    if (s !== undefined && Cloud._baseAt?.[a.id] !== v) {
      (Cloud._baseAt = Cloud._baseAt || {})[a.id] = v;
      Cloud.idb("readwrite", (os) => os.put({ stamp: v, s: typeof s === "string" ? s : JSON.stringify(s) }, a.id)).catch(() => {});
    }
  },
  /** the browser's own database (much more room than localStorage) – only for the last shared copy */
  idb(mode, fn) {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error("no indexedDB"));
      const rq = indexedDB.open("srm-sync", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("base");
      rq.onerror = () => rej(rq.error);
      rq.onsuccess = () => {
        const tx = rq.result.transaction("base", mode);
        const r = fn(tx.objectStore("base"));
        tx.oncomplete = () => { rq.result.close(); res(r?.result); };
        tx.onerror = () => { rq.result.close(); rej(tx.error); };
      };
    });
  },
  async getBase(stamp) {
    try {
      const v = await Cloud.idb("readonly", (os) => os.get(Cloud.account().id));
      return v && v.stamp === stamp ? JSON.parse(v.s) : null;
    } catch (e) { return null; }
  },
  setStatus(s) {
    Cloud.status = s;
    if (s === "ok") Cloud.lastOk = Date.now();
    Cloud.paint();
  },
  /** did the teacher change anything by hand since this device and the cloud were last in step?
      (marks that came in by themselves from subject teachers can always be brought in again) */
  manualKey() {
    return `srm_manual:${Auth.current?.id || ""}`;
  },
  manual() {
    return localStorage.getItem(Cloud.manualKey()) === "1";
  },
  setManual(v) {
    try { v ? localStorage.setItem(Cloud.manualKey(), "1") : localStorage.removeItem(Cloud.manualKey()); } catch (e) { /* ignore */ }
  },
  /** called after every save: send a few seconds later */
  changed({ auto = false } = {}) {
    if (!Cloud.account()) return;
    if (!auto) Cloud.setManual(true);
    clearTimeout(Cloud._timer);
    Cloud._timer = setTimeout(() => Cloud.sync(), 2500);
    if (Cloud.status === "ok") Cloud.setStatus("pending");
  },
  /** sends the data as it is right now; returns the time stamp of exactly what was sent */
  async upload(state) {
    const stamp = state.updatedAt || 0;
    const copy = JSON.stringify(state); // exactly what is sent, taken before any waiting
    await Cloud.saveBlob("main", JSON.parse(copy), { auto: !Cloud.manual() });
    return [stamp, copy];
  },
  /** read the teacher's data: {state, stamp} or null */
  async pull() {
    const meta = await Cloud.getDoc(Cloud.blobPath("main"));
    if (!meta) return null;
    const state = await Cloud.loadBlob("main", meta);
    return { state, stamp: meta.updatedAt || state?.updatedAt || 0 };
  },
  async sync() {
    const acc = Cloud.account();
    if (!acc) return;
    clearTimeout(Cloud._timer);
    if (!navigator.onLine) return Cloud.setStatus("offline");
    if (Cloud.busy) { Cloud.again = true; return; }
    Cloud.busy = true;
    if (Cloud.status !== "ok") Cloud.setStatus("saving");
    try {
      const meta = await Cloud.getDoc(Cloud.blobPath("main"));
      const R = meta ? meta.updatedAt || 0 : null;
      const L = App.state.updatedAt || 0;
      const B = Auth.account(acc.id).cloud.base || 0;
      // every save has its own time stamp, so "different from the last synced stamp" means "changed since then"
      const remoteChanged = R !== null && R !== B && R !== L;
      const localChanged = L !== B && R !== L && !(B === 0 && Cloud.isEmpty(App.state));
      let again = false;
      Cloud.setStatus("saving");
      if (R === null) {
        Cloud.setBase(...(await Cloud.upload(App.state)));
      } else if (R === L) {
        Cloud.setBase(L, (App.state.updatedAt || 0) === L ? App.state : undefined);
      } else if (remoteChanged && localChanged) {
        // both copies changed (two devices used at the same time): put both together – no question for the teacher
        const remote = await Cloud.loadBlob("main", meta);
        if (Cloud.manual() && meta.auto !== true) await Cloud.backup(remote); // the online copy as it was, just in case
        Cloud.mergeIn(remote, R);
        again = true;
      } else if (remoteChanged || (B === 0 && Cloud.isEmpty(App.state))) {
        const remote = await Cloud.loadBlob("main", meta);
        if ((App.state.updatedAt || 0) !== L && !Cloud.isEmpty(App.state)) Cloud.mergeIn(remote, R); // typed something meanwhile: keep it
        else { Cloud.apply(remote, R); UI.toast(t("cl.pulled")); }
      } else if (localChanged) {
        Cloud.setBase(...(await Cloud.upload(App.state)));
      }
      if ((App.state.updatedAt || 0) === (Auth.account(acc.id).cloud.base || 0)) Cloud.setManual(false);
      Cloud.setStatus("ok");
      Cloud.publishDirectory().catch(() => {});
      Cloud.dailyBackup().catch((e) => console.warn("daily backup", e));
      if (typeof SchoolSync !== "undefined") SchoolSync.run({ force: again }); // marks to / from the other teachers
      if (typeof Inbox !== "undefined") Inbox.check(); // class lists / marks other teachers sent to me
    } catch (e) {
      console.warn("cloud sync", e);
      Cloud.setStatus(e.code === "login" ? "login" : e.code === "offline" || !navigator.onLine ? "offline" : "error");
    } finally {
      Cloud.busy = false;
      if (Cloud.again) { Cloud.again = false; Cloud._timer = setTimeout(() => Cloud.sync(), 300); }
    }
  },
  /** two copies met: subject teachers' marks connected in either copy stay connected */
  keepLinks(target, other) {
    for (const oc of other?.classes || []) {
      const c = (target.classes || []).find((x) => x.id === oc.id);
      if (!c) continue;
      c.links = Array.isArray(c.links) ? c.links : [];
      for (const l of oc.links || []) if (l?.id && !c.links.some((x) => x.id === l.id)) c.links.push({ id: l.id });
    }
  },
  /** use data that came from the cloud */
  apply(remote, stamp) {
    const st = Store.normalize(remote);
    st.updatedAt = stamp;
    Store.save(st, { stamp: false });
    App.state = st;
    App.clearSel?.();
    App.render();
    Cloud.setBase(stamp, remote);
  },
  summary(st, stamp) {
    const n = (st.classes || []).reduce((s, c) => s + (c.students || []).length, 0);
    const when = stamp ? new Date(stamp).toLocaleString(currentLang() === "mr" ? "mr-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }) : "–";
    return t("g.summary", { c: fmt((st.classes || []).length), n: fmt(n), when });
  },
  /** put the online copy and this device's copy together, then send the result */
  async mergeIn(remote, R) {
    const L = App.state.updatedAt || 0;
    const local = App.state;
    const base = await Cloud.getBase(Auth.account(Cloud.account().id).cloud.base || 0);
    if ((App.state.updatedAt || 0) !== L || App.state !== local) return Cloud.mergeIn(remote, R); // a mark was saved while reading: start again
    const st = Store.normalize(Cloud.merge3(base, local, remote, L >= R));
    Cloud.keepLinks(st, remote);
    Cloud.keepLinks(st, local);
    App.state = st;
    Store.save(App.state); // new stamp: this is now the newest copy everywhere
    App.render();
    Cloud.setBase(...(await Cloud.upload(App.state)));
    UI.toast(t("cl.merged"));
  },
  /** three-way merge: what changed on one side since the shared copy (base) is taken; what changed on both
      sides takes the newer side (preferLocal). Lists of items with an id (classes, students, subjects, register)
      are merged item by item, marks key by key. Without a base copy nothing is lost: everything from both is kept. */
  merge3(base, local, remote, preferLocal) {
    const J = (x) => (x === undefined ? undefined : JSON.stringify(x));
    const C = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
    const obj = (x) => x && typeof x === "object" && !Array.isArray(x);
    const idList = (x) => Array.isArray(x) && x.length > 0 && x.every((i) => obj(i) && i.id !== undefined);
    const m = (b, l, r) => {
      const jl = J(l), jr = J(r);
      if (jl === jr) return C(l);
      const jb = J(b);
      if (jl === jb) return C(r);
      if (jr === jb) return C(l);
      if (obj(l) && obj(r)) {
        const out = {};
        for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
          const v = m(obj(b) ? b[k] : undefined, l[k], r[k]);
          if (v !== undefined) out[k] = v;
        }
        return out;
      }
      if ((idList(l) || !l?.length) && (idList(r) || !r?.length) && Array.isArray(l) && Array.isArray(r) && (l.length || r.length)) {
        const by = (a) => new Map((Array.isArray(a) ? a : []).filter(obj).map((i) => [String(i.id), i]));
        const B = by(b), Lm = by(l), Rm = by(r);
        const ids = [...Lm.keys(), ...[...Rm.keys()].filter((k) => !Lm.has(k))];
        if (!preferLocal) ids.sort((x, y) => (Rm.has(x) ? [...Rm.keys()].indexOf(x) : 1e9) - (Rm.has(y) ? [...Rm.keys()].indexOf(y) : 1e9));
        return ids.map((k) => m(B.get(k), Lm.get(k), Rm.get(k))).filter((v) => v !== undefined);
      }
      return C(preferLocal ? l : r);
    };
    return m(base || undefined, local, remote);
  },

  /* ---------- backups ---------- */
  day(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  },
  /** the copy that was not chosen is kept */
  async backup(state) {
    const d = new Date();
    await Cloud.saveBlob(`copy-${Cloud.day(d)}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`, state, { kind: "copy" });
  },
  /** one copy a day (the newest 10 days are kept) – nothing to press */
  async dailyBackup() {
    const acc = Cloud.account();
    if (!acc || Cloud.isEmpty(App.state)) return;
    const day = Cloud.day();
    const key = `srm_daily:${acc.id}`;
    if (localStorage.getItem(key) === day) return;
    if (!(await Cloud.getDoc(Cloud.blobPath(`daily-${day}`)))) await Cloud.saveBlob(`daily-${day}`, App.state, { kind: "daily" });
    localStorage.setItem(key, day);
    const all = (await Cloud.listDocs(`users/${Cloud.uid()}/blobs`)).filter((b) => b.kind === "daily").sort((a, b) => b._id.localeCompare(a._id));
    for (const b of all.slice(10)) await Cloud.deleteBlob(b._id, b).catch(() => {});
  },
  async listBackups() {
    const acc = Cloud.account();
    return (await Cloud.listDocs(`users/${Cloud.uid()}/blobs`)).filter((b) => b.kind === "daily" || b.kind === "copy")
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  },
  /** Settings → online backups: open one */
  async openBackups() {
    if (!Cloud.account()) return;
    let list;
    try {
      list = await Cloud.listBackups();
    } catch (e) {
      return UI.toast(Cloud.errText(e), "err");
    }
    const lang = currentLang() === "mr" ? "mr-IN" : "en-IN";
    const when = (b) => new Date(b.savedAt || 0).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" });
    const m = UI.modal({
      title: t("cl.backupsTitle"),
      body: `<p class="muted">${esc(t("cl.backupsHelp"))}</p>
        ${list.length ? `<ul class="bk-list">${list.map((b) => `<li><span class="bk-ic">${b.kind === "daily" ? "🗓️" : "🗂️"}</span>
          <div><b>${esc(when(b))}</b><small>${esc(b.kind === "daily" ? t("g.dailyCopy") : t("g.otherCopy"))}</small></div>
          <button class="btn btn-ghost btn-sm" data-bk="${esc(b._id)}">♻️ ${esc(t("g.useCopy"))}</button></li>`).join("")}</ul>`
          : `<p class="empty">${esc(t("g.noBackups"))}</p>`}`,
    });
    m.querySelectorAll("[data-bk]").forEach((btn) => btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const b = list.find((x) => x._id === btn.dataset.bk);
        const data = await Cloud.loadBlob(b._id, b);
        if (!data || !Array.isArray(data.classes)) throw new Error("bad");
        m.remove();
        UI.modal({
          title: t("g.useCopy"),
          body: `<p>${esc(t("g.useCopyAsk", { s: Cloud.summary(data, data.updatedAt) }))}</p>`,
          actions: [
            { label: t("cancel"), cls: "btn-ghost" },
            {
              label: "♻️ " + t("g.useCopy"), cls: "btn-primary", onClick: async () => {
                await Cloud.backup(App.state).catch(() => {}); // today's data is kept too
                App.state = Store.normalize(data);
                App.save();
                App.render();
                UI.toast(t("restored"));
              },
            },
          ],
        });
      } catch (e) {
        btn.disabled = false;
        UI.toast(Cloud.errText(e), "err");
      }
    }));
  },

  /* ---------- status in the top bar ---------- */
  paint() {
    const el = document.getElementById("syncChip");
    if (!el) return;
    const acc = Cloud.account();
    el.hidden = !acc;
    if (!acc) return;
    const s = Cloud.status === "off" ? "pending" : Cloud.status;
    const time = Cloud.lastOk ? new Date(Cloud.lastOk).toLocaleTimeString(currentLang() === "mr" ? "mr-IN" : "en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
    const map = {
      ok: ["✓", t("cl.ok", { time })],
      pending: ["•", t("cl.saving")],
      saving: ["⟳", t("cl.saving")],
      login: ["⚠", t("cl.errSession")],
      offline: ["✕", t("cl.offline")],
      error: ["⚠", t("cl.error")],
    };
    const [ic, title] = map[s] || map.pending;
    el.className = `sync-chip s-${s === "login" ? "reconnect" : s}`;
    el.title = title;
    el.setAttribute("aria-label", title);
    el.innerHTML = `<span class="sc-cloud">☁️</span><span class="sc-icon">${ic}</span><span class="sc-text">${esc(s === "login" ? t("cl.chipLogin") : s === "offline" ? t("g.chipOffline") : t("cl.chip"))}</span>`;
  },

  init() {
    document.getElementById("syncChip")?.addEventListener("click", () => {
      if (Cloud.status === "login") return Auth.relogin();
      if (Cloud.status === "error" || Cloud.status === "offline") UI.toast(Cloud.status === "offline" ? t("cl.offline") : t("cl.error"));
      Cloud.sync();
    });
    document.addEventListener("visibilitychange", () => {
      if (!Cloud.account()) return;
      if (document.hidden) { if (Cloud._timer) Cloud.sync(); } else Cloud.sync();
    });
    window.addEventListener("online", () => Cloud.account() && Cloud.sync());
    window.addEventListener("offline", () => Cloud.account() && Cloud.setStatus("offline"));
    if (typeof SchoolSync !== "undefined") SchoolSync.init();
    if (Cloud.account()) Cloud.sync();
    Cloud.paint();
  },
};

/** "mr" or "en" for Google's button (currentLang may not exist yet on the login page) */
function currentLangSafe() {
  try { return currentLang() === "mr" ? "mr" : "en"; } catch (e) { return "mr"; }
}
