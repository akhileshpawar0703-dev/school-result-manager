/* Login: teacher accounts on this device, a 4-digit PIN, then the app.
   Each teacher's classes and marks are kept separately (one storage key per account).
   The PIN keeps other people out of the app; it is stored only as a salted hash. */

const AUTH_KEY = "srm_accounts_v1";
const SESSION_KEY = "srm_session";
/* colour themes (Settings → रंगसंगती); the CSS has the shades of each */
const THEMES = [
  { id: "blue", color: "#1e3a8a" },
  { id: "teal", color: "#0f5e59" },
  { id: "purple", color: "#4c1d95" },
  { id: "saffron", color: "#9a3412" },
  { id: "maroon", color: "#881337" },
];
const AVATAR_COLORS = ["#1d4ed8", "#15803d", "#b45309", "#7c3aed", "#be185d", "#0e7490", "#b91c1c", "#4d7c0f"];

/* ---------- SHA-256 (small, dependency-free, works offline and on file://) ---------- */
const SHA = (() => {
  const primes = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n);
  const frac = (x) => ((x - Math.floor(x)) * 2 ** 32) | 0;
  return { K: primes.map((p) => frac(Math.cbrt(p))), H: primes.slice(0, 8).map((p) => frac(Math.sqrt(p))) };
})();

function sha256(str) {
  const bytes = new TextEncoder().encode(str);
  const len = bytes.length;
  const size = ((len + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(size);
  m.set(bytes);
  m[len] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(size - 4, (len * 8) >>> 0);
  dv.setUint32(size - 8, Math.floor(len / 0x20000000));
  const W = new Int32Array(64);
  const H = SHA.H.slice();
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let i = 0; i < size; i += 64) {
    for (let j = 0; j < 16; j++) W[j] = dv.getInt32(i + j * 4);
    for (let j = 16; j < 64; j++) {
      const a = W[j - 15], b = W[j - 2];
      W[j] = (W[j - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + W[j - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let j = 0; j < 64; j++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + SHA.K[j] + W[j]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, k) => (H[k] = (H[k] + v) | 0));
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}

const Auth = {
  current: null,
  ui: { screen: "welcome", id: null, pin: "", msg: "", shake: false, forgotOk: false },
  _lang: null,

  /* ---------- storage ---------- */
  db() {
    try {
      const d = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
      if (d && Array.isArray(d.accounts)) return d;
    } catch (e) { /* ignore broken data */ }
    return { accounts: [], remember: null, lang: null };
  },
  saveDb(d) {
    localStorage.setItem(AUTH_KEY, JSON.stringify(d));
  },
  accounts() {
    return Auth.db().accounts.slice().sort((a, b) => (b.last || 0) - (a.last || 0));
  },
  account(id) {
    return Auth.db().accounts.find((a) => a.id === id) || null;
  },
  update(id, patch) {
    const d = Auth.db();
    const a = d.accounts.find((x) => x.id === id);
    if (!a) return null;
    Object.assign(a, patch);
    Auth.saveDb(d);
    if (Auth.current?.id === id) Auth.current = a;
    return a;
  },
  dataOf(id) {
    try { return JSON.parse(localStorage.getItem(`${LEGACY_STORAGE_KEY}:${id}`) || "null"); } catch (e) { return null; }
  },
  legacy() {
    try { return JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "null"); } catch (e) { return null; }
  },

  lang() {
    if (Auth._lang) return Auth._lang;
    Auth._lang = Auth.db().lang || Auth.legacy()?.settings?.lang || "mr";
    return Auth._lang;
  },
  setLang(l) {
    Auth._lang = l;
    const d = Auth.db();
    if (d.lang !== l) { d.lang = l; Auth.saveDb(d); }
  },

  hash(secret, salt) {
    let h = sha256(`${salt}|${secret}`);
    for (let i = 0; i < 1000; i++) h = sha256(h + salt);
    return h;
  },
  salt() {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  },
  initials(name) {
    const w = String(name || "?").trim().split(/\s+/).filter(Boolean);
    // first letter with its vowel sign (सु, पा); Marathi names get one letter, English names two (SP)
    const first = (x) => (x.match(/^(?:.\u094D)*.[\u0900-\u0903\u093A-\u094C\u094E\u094F\u0955-\u0957\u0962\u0963]*/u) || ["?"])[0];
    if (/[\u0900-\u097F]/.test(w[0] || "")) return first(w[0]);
    return (first(w[0] || "?") + (w.length > 1 ? first(w[w.length - 1]) : "")).toUpperCase();
  },
  avatar(a, size = "") {
    return `<span class="avatar ${size}" style="background:${a.color || AVATAR_COLORS[0]}">${esc(Auth.initials(a.name))}</span>`;
  },

  /* ---------- start / enter / leave ---------- */
  start(onReady) {
    Auth.onReady = onReady;
    const d = Auth.db();
    const sid = sessionStorage.getItem(SESSION_KEY) || d.remember;
    const acc = sid && d.accounts.find((a) => a.id === sid);
    if (acc) return Auth.enter(acc, false);
    const list = Auth.accounts();
    if (!list.length) Auth.show("welcome");
    else if (list.length === 1) Auth.show("pin", list[0].id);
    else Auth.show("pick");
  },

  enter(acc, fresh) {
    const d = Auth.db();
    const a = d.accounts.find((x) => x.id === acc.id);
    a.last = Date.now();
    a.fails = 0;
    a.lockUntil = 0;
    Auth.saveDb(d);
    Auth.current = a;
    sessionStorage.setItem(SESSION_KEY, a.id);
    Store.useAccount(a.id, d.accounts.length === 1);
    document.removeEventListener("keydown", Auth.onKey);
    clearInterval(Auth._tick);
    document.getElementById("authRoot").innerHTML = "";
    document.body.classList.remove("auth-mode");
    if (fresh) history.replaceState(null, "", location.pathname + location.search + "#dashboard");
    if (Auth.onReady) { const f = Auth.onReady; Auth.onReady = null; f(); }
  },

  logout() {
    if (Auth.current?.temp) return Auth.leaveDevice();
    sessionStorage.removeItem(SESSION_KEY);
    const d = Auth.db();
    if (d.remember === Auth.current?.id) d.remember = null;
    Auth.saveDb(d);
    location.replace(location.pathname + location.search);
  },

  /** someone else's phone / computer: save to Drive, then take this teacher's data off the device */
  async leaveDevice() {
    const a = Auth.current;
    const unsaved = () => (App.state?.updatedAt || 0) !== (Auth.account(a.id)?.google?.base || 0);
    if (unsaved() && GDrive.token && Date.now() < GDrive.exp && navigator.onLine) {
      UI.toast(t("g.saving"));
      await GDrive.sync();
    }
    const go = () => {
      Auth.removeLocal(a.id);
      sessionStorage.removeItem(SESSION_KEY);
      location.replace(location.pathname + location.search);
    };
    if (!unsaved()) return go();
    UI.modal({
      title: t("auth.logout"),
      body: `<p>⚠ ${esc(t("auth.tempUnsaved"))}</p>`,
      actions: [
        { label: "☁️ " + t("g.chipConnect"), cls: "btn-primary", onClick: () => { GDrive.reconnect(); } },
        { label: t("auth.tempLeaveAnyway"), cls: "btn-danger", onClick: go },
      ],
    });
  },

  /** remove an account and its data from this device (Google Drive keeps its copy) */
  removeLocal(id) {
    const d = Auth.db();
    d.accounts = d.accounts.filter((x) => x.id !== id);
    if (d.remember === id) d.remember = null;
    Auth.saveDb(d);
    localStorage.removeItem(`${LEGACY_STORAGE_KEY}:${id}`);
    localStorage.removeItem(`srm_outbox:${id}`);
  },

  /** Keep the account name / school / language in step with the app settings */
  sync(settings) {
    if (!Auth.current) return;
    const d = Auth.db();
    const a = d.accounts.find((x) => x.id === Auth.current.id);
    if (!a) return;
    let changed = false;
    if (settings.teacherName && settings.teacherName.trim() && settings.teacherName.trim() !== a.name) { a.name = settings.teacherName.trim(); changed = true; }
    if ((settings.schoolName || "") !== (a.school || "")) { a.school = settings.schoolName || ""; changed = true; }
    if (settings.lang && settings.lang !== d.lang) { d.lang = settings.lang; Auth._lang = settings.lang; changed = true; }
    if (settings.theme && settings.theme !== d.theme) { d.theme = settings.theme; changed = true; }
    if (changed) { Auth.saveDb(d); Auth.current = a; }
  },

  /* ---------- screens ---------- */
  show(screen, id) {
    Object.assign(Auth.ui, { screen, id: id ?? Auth.ui.id, pin: "", msg: "", shake: false, forgotOk: false });
    Auth.render();
  },

  render() {
    const root = document.getElementById("authRoot");
    const u = Auth.ui;
    const lang = Auth.lang();
    document.body.classList.add("auth-mode");
    if (GDrive.available()) GDrive.load().then((ok) => {
      document.querySelectorAll(".btn-google").forEach((b) => (b.disabled = !ok));
      if (!ok && document.getElementById("auNewReg")) Auth.info(t("g.errOffline"));
    });
    document.body.classList.toggle("lang-mr", lang === "mr");
    document.documentElement.lang = lang;
    clearInterval(Auth._tick);
    document.removeEventListener("keydown", Auth.onKey);
    const acc = u.id ? Auth.account(u.id) : null;
    let card = "";
    if (u.screen === "welcome") card = Auth.welcomeHtml();
    else if (u.screen === "signup") card = Auth.signupHtml();
    else if (u.screen === "pick") card = Auth.pickHtml();
    else if (u.screen === "pin" && acc) card = Auth.pinHtml(acc);
    else if (u.screen === "forgot" && acc) card = Auth.forgotHtml(acc);
    else if (u.screen === "gpin" && u.pending) card = Auth.gpinHtml();
    else if (u.screen === "gnone" && u.pending) card = Auth.gnoneHtml();
    else if (u.screen === "restore") card = Auth.restoreHtml();
    else { Auth.ui.screen = "pick"; return Auth.render(); }
    // animate only when a new screen opens (not when the language changes or a PIN was wrong)
    const key = u.screen + ":" + (u.id || "");
    const enter = Auth._shown !== key;
    const first = !Auth._shown;
    Auth._shown = key;
    Auth.applyTheme();
    const g = GDrive.available();
    root.innerHTML = `
      <div class="auth-wrap ${enter ? "enter" : ""} ${first ? "first" : ""}" data-screen="${u.screen}">
        <div class="auth-bg" aria-hidden="true">${ART.floaters()}</div>
        <div class="auth-top">
          <div class="auth-brand"><img src="icons/icon.svg" alt="" /><span>${esc(t("appName"))}</span></div>
          <div class="lang-toggle" role="group" aria-label="Language">
            <button data-alang="en" class="${lang === "en" ? "active" : ""}">EN</button>
            <button data-alang="mr" class="${lang === "mr" ? "active" : ""}">मराठी</button>
          </div>
        </div>
        <div class="auth-main">
          <section class="auth-hero">
            <div class="hero-art">${ART.school(t("auth.schoolSign"))}</div>
            <div class="hero-text">
              <h1 class="hero-title">${esc(t("appName"))}</h1>
              <p class="hero-sub">${esc(t("auth.tagline"))}</p>
              <ul class="hero-points">
                <li><span class="hp-ic c1">${icon("students")}</span>${esc(t("auth.p1"))}</li>
                <li><span class="hp-ic c2">${icon("notebook")}</span>${esc(t("auth.p2"))}</li>
                <li><span class="hp-ic c3">${icon("camera")}</span>${esc(t("auth.p3"))}</li>
                <li><span class="hp-ic c4">${icon(g ? "cloud" : "shield")}</span>${esc(t(g ? "auth.p4g" : "auth.p4"))}</li>
                <li><span class="hp-ic c5">${icon("print")}</span>${esc(t("auth.p5"))}</li>
              </ul>
            </div>
          </section>
          <div class="auth-card ${u.screen === "pick" ? "wide" : ""}" data-screen="${u.screen}">${card}</div>
        </div>
        <p class="auth-foot">🔒 ${esc(t(g ? "auth.privateG" : "auth.private"))}</p>
      </div>`;
    root.querySelectorAll("[data-alang]").forEach((b) => b.addEventListener("click", () => {
      Auth.keepForm();
      Auth.setLang(b.dataset.alang);
      Auth.render();
    }));
    Auth.bind(root, acc);
  },

  welcomeHtml() {
    const old = Auth.legacy();
    const oldNote = old && (old.classes || []).length
      ? `<div class="note">📁 ${esc(t("auth.oldData", { c: fmt(old.classes.length), n: fmt(old.classes.reduce((s, c) => s + (c.students || []).length, 0)) }))}</div>` : "";
    const lang = Auth.lang();
    const g = GDrive.available();
    return `
      <div class="welcome-head">
        <img src="icons/icon.svg" alt="" class="auth-logo" />
        <div><h2 class="auth-h">${esc(t("auth.hi"))}</h2><p class="muted">${esc(t("auth.hiSub"))}</p></div>
      </div>
      <p class="auth-label">${esc(t("auth.chooseLang"))} / Choose language</p>
      <div class="auth-langs">
        <button class="big-choice ${lang === "en" ? "active" : ""}" data-alang2="en"><span>A</span>English</button>
        <button class="big-choice ${lang === "mr" ? "active" : ""}" data-alang2="mr"><span>अ</span>मराठी</button>
      </div>
      ${oldNote}
      <div class="auth-choices">
        <button class="auth-choice new ${g ? "g-need" : ""}" id="auNewReg"><span class="ac-ic">${icon("userPlus")}</span><span class="ac-t"><b>${esc(t("auth.newReg"))}</b><small>${esc(t(g ? "auth.newRegG" : "auth.newRegHelp"))}</small></span><span class="ac-go">›</span></button>
        <button class="auth-choice have ${g ? "g-need" : ""}" id="auHaveReg"><span class="ac-ic">${icon("key")}</span><span class="ac-t"><b>${esc(t("auth.haveReg"))}</b><small>${esc(t(g ? "auth.haveRegG" : "auth.haveRegHelp"))}</small></span><span class="ac-go">›</span></button>
      </div>
      ${g ? `<p class="muted small center g-help">☁️ ${esc(t("g.withGoogle"))}</p>` : ""}
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      ${Auth.accounts().length ? `<button class="link-btn" id="auBack">← ${esc(t("auth.haveAcc"))}</button>` : ""}`;
  },

  /** colours chosen in Settings (also used on this login page) */
  applyTheme(theme) {
    const th = theme || App.state?.settings?.theme || Auth.db().theme || "blue";
    document.documentElement.dataset.theme = th;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = (THEMES.find((x) => x.id === th) || THEMES[0]).color;
  },

  /** "I have already registered" when Google login cannot be used here: open a backup file */
  restoreHtml() {
    const cfg = typeof SRM_CONFIG !== "undefined" ? SRM_CONFIG : {};
    const web = GDrive.native() && cfg.googleClientId && cfg.webUrl;
    return `
      <h2 class="auth-h">🔑 ${esc(t("auth.haveReg"))}</h2>
      ${web ? `<div class="note ok">☁️ ${esc(t("auth.useWebsite"))}<br/><a href="${esc(cfg.webUrl)}" target="_blank" rel="noopener"><b>${esc(cfg.webUrl.replace(/^https?:\/\//, ""))}</b></a></div>`
        : `<p class="muted center">${esc(t("auth.noGoogleYet"))}</p>`}
      <ol class="auth-steps">
        <li>${esc(t("auth.restore1"))}</li>
        <li>${esc(t("auth.restore2"))}</li>
        <li>${esc(t("auth.restore3"))}</li>
      </ol>
      <label class="btn btn-primary btn-lg btn-block file-btn"><input type="file" id="auRestoreFile" accept=".json,application/json" hidden />📂 ${esc(t("auth.openBackup"))}</label>
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      ${Auth.accounts().length ? `<button class="link-btn" id="auBack">👥 ${esc(t("auth.onThisDevice"))}</button>` : ""}
      <button class="link-btn" id="auHome">← ${esc(t("back"))}</button>`;
  },

  /** signed in with Google, but that Google account has no data yet */
  gnoneHtml() {
    const u = Auth.ui.pending.user;
    const acc = { name: u.name || u.email, color: AVATAR_COLORS[Auth.db().accounts.length % AVATAR_COLORS.length] };
    return `
      ${Auth.avatar(acc, "xl")}
      <h2 class="auth-h">${esc(acc.name)}</h2>
      <p class="muted center">${esc(u.email || "")}</p>
      <div class="note warn">☁️ ${esc(t("g.noData"))}</div>
      <p class="muted center">${esc(t("g.noDataHelp"))}</p>
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      <button class="btn btn-primary btn-lg btn-block" id="auGOther">🔄 ${esc(t("g.otherAccount"))}</button>
      <button class="btn btn-ghost btn-lg btn-block" id="auGAsNew">🆕 ${esc(t("g.registerThis"))}</button>
      <button class="link-btn" id="auGCancel">← ${esc(t("back"))}</button>`;
  },

  /** another account on this device that already has the school list */
  registerSource() {
    let best = null;
    for (const a of Auth.accounts()) {
      const st = Auth.dataOf(a.id);
      const n = (st?.register || []).length;
      if (n && (!best || n > best.n)) best = { id: a.id, n, school: st.settings?.schoolName || "" };
    }
    return best;
  },

  signupHtml() {
    const f = Auth.ui.form || {};
    const old = Auth.ui.restore || (!Auth.accounts().length ? Auth.legacy() : null);
    const src = Auth.ui.restore ? null : Auth.registerSource();
    const name = f.name ?? old?.settings?.teacherName ?? "";
    const school = f.school ?? old?.settings?.schoolName ?? src?.school ?? "";
    const today = new Date().toISOString().slice(0, 10);
    const g = GDrive.available();
    return `
      <h2 class="auth-h">👩‍🏫 ${esc(t("auth.signupTitle"))}</h2>
      <p class="muted center">${esc(t(g ? "auth.signupHelpG" : "auth.signupHelp"))}</p>
      ${Auth.ui.restore ? `<div class="note ok">📁 ${esc(t("auth.backupFound", { c: fmt((old.classes || []).length), n: fmt((old.classes || []).reduce((a, c) => a + (c.students || []).length, 0)) }))}</div>` : ""}
      ${g && !Auth.ui.restore ? `
        <button class="btn btn-google btn-lg btn-block g-big" id="auGoogleReg"><span class="g-ic">${Auth.gIcon()}</span>${esc(t("auth.withGoogle"))}</button>
        <div class="or-line"><span>${esc(t("auth.orEmail"))}</span></div>` : ""}
      <div class="form-row"><label for="auName">${esc(t("auth.name"))} *</label><input id="auName" class="input-lg" autocomplete="name" value="${esc(name)}" /></div>
      <div class="form-row"><label for="auEmail">${esc(t("auth.email"))} *</label><input id="auEmail" class="input-lg" type="email" inputmode="email" autocomplete="email" placeholder="name@gmail.com" value="${esc(f.email ?? old?.settings?.email ?? "")}" /></div>
      <div class="form-row"><label for="auSchool">${esc(t("auth.school"))}</label><input id="auSchool" class="input-lg" value="${esc(school)}" /></div>
      <div class="form-row"><label for="auDob">${esc(t("auth.dob"))} *</label><input id="auDob" class="input-lg" type="date" max="${today}" value="${esc(f.dob || "")}" />
        <small class="muted">${esc(t("auth.dobHelp"))}</small></div>
      <div class="grid-2">
        <div class="form-row"><label for="auPin">${esc(t("auth.pinNew"))} *</label><input id="auPin" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••" value="${esc(f.pin || "")}" /></div>
        <div class="form-row"><label for="auPin2">${esc(t("auth.pinAgain"))} *</label><input id="auPin2" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••" value="${esc(f.pin2 || "")}" /></div>
      </div>
      <label class="check"><input type="checkbox" id="auShow" /> ${esc(t("auth.showPin"))}</label>
      ${src ? `<label class="check"><input type="checkbox" id="auReg" ${f.reg === false ? "" : "checked"} /> ${esc(t("auth.useReg", { n: fmt(src.n) }))}</label>` : ""}
      <label class="check"><input type="checkbox" id="auRemember" ${f.remember ? "checked" : ""} /> ${esc(t("auth.remember"))}</label>
      ${g ? `<label class="check g-check"><input type="checkbox" id="auLinkG" ${f.linkG === false ? "" : "checked"} /> ☁️ ${esc(t("auth.linkG"))}</label>` : ""}
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      <button class="btn btn-primary btn-lg btn-block" id="auCreate">✔ ${esc(t("auth.create"))}</button>
      <button class="link-btn" id="${Auth.ui.restore ? "auHome" : "auBack"}">← ${esc(Auth.accounts().length && !Auth.ui.restore ? t("auth.haveAcc") : t("back"))}</button>`;
  },

  pickHtml() {
    return `
      <h2 class="auth-h">${esc(t("auth.who"))}</h2>
      <div class="acct-grid">
        ${Auth.accounts().map((a) => `
          <button class="acct-card" data-acc="${a.id}">${Auth.avatar(a, "lg")}<b>${esc(a.name)}</b><small>${esc(a.school || "")}</small>${a.google ? `<span class="g-badge">☁️ Google Drive</span>` : ""}</button>`).join("")}
        <button class="acct-card add" id="auNew"><span class="avatar lg add">＋</span><b>${esc(t("auth.newTeacher"))}</b><small>${esc(t("auth.newTeacherHelp"))}</small></button>
      </div>`;
  },

  lockLeft(acc) {
    return Math.max(0, Math.ceil(((acc.lockUntil || 0) - Date.now()) / 1000));
  },

  pinHtml(acc) {
    const u = Auth.ui;
    const left = Auth.lockLeft(acc);
    const d = Auth.db();
    return `
      ${Auth.avatar(acc, "xl")}
      <h2 class="auth-h">${esc(t("auth.hello", { name: acc.name }))}</h2>
      ${acc.school ? `<p class="muted center">${esc(acc.school)}</p>` : ""}
      <p class="auth-label">${esc(t("auth.enterPin"))}</p>
      <div class="pin-dots ${u.shake ? "shake" : ""}" aria-live="polite">${[0, 1, 2, 3].map((i) => `<i class="${i < u.pin.length ? "on" : ""}"></i>`).join("")}</div>
      <p class="auth-err" id="auErr" role="alert">${esc(left ? t("auth.locked", { s: fmt(left) }) : u.msg)}</p>
      <div class="pin-pad ${left ? "off" : ""}">
        ${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => `<button data-k="${k}" ${left ? "disabled" : ""}>${k}</button>`).join("")}
        <button data-k="del" class="pad-fn" aria-label="Delete" ${left ? "disabled" : ""}>⌫</button>
        <button data-k="0" ${left ? "disabled" : ""}>0</button>
        <button data-k="ok" class="pad-ok" ${left ? "disabled" : ""}>${esc(t("auth.open"))}</button>
      </div>
      <label class="check center-check"><input type="checkbox" id="auRemember" ${d.remember === acc.id || u.remember ? "checked" : ""} /> ${esc(t("auth.remember"))}</label>
      <div class="auth-links">
        ${acc.google ? `<button class="link-btn" id="auGForgot">${esc(t("g.forgot"))}</button>` : `<button class="link-btn" id="auForgot">${esc(t("auth.forgot"))}</button>`}
        <button class="link-btn" id="auOther">👥 ${esc(t("auth.other"))}</button>
      </div>`;
  },

  forgotHtml(acc) {
    const u = Auth.ui;
    const left = Auth.lockLeft(acc);
    const today = new Date().toISOString().slice(0, 10);
    return `
      ${Auth.avatar(acc, "xl")}
      <h2 class="auth-h">🔑 ${esc(t("auth.forgotTitle"))}</h2>
      ${!u.forgotOk ? `
        <p class="muted center">${esc(t("auth.forgotHelp"))}</p>
        <div class="form-row"><label for="auDob">${esc(t("auth.dob"))}</label><input id="auDob" class="input-lg" type="date" max="${today}" /></div>
        <p class="auth-err" id="auErr" role="alert">${esc(left ? t("auth.locked", { s: fmt(left) }) : u.msg)}</p>
        <button class="btn btn-primary btn-lg btn-block" id="auDobGo" ${left ? "disabled" : ""}>${esc(t("next"))} →</button>` : `
        <div class="grid-2">
          <div class="form-row"><label for="auPin">${esc(t("auth.pinNew"))}</label><input id="auPin" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••" /></div>
          <div class="form-row"><label for="auPin2">${esc(t("auth.pinAgain"))}</label><input id="auPin2" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••" /></div>
        </div>
        <label class="check"><input type="checkbox" id="auShow" /> ${esc(t("auth.showPin"))}</label>
        <p class="auth-err" id="auErr" role="alert">${esc(u.msg)}</p>
        <button class="btn btn-primary btn-lg btn-block" id="auNewPin">✔ ${esc(t("auth.savePin"))}</button>`}
      <button class="link-btn" id="auBackPin">← ${esc(t("back"))}</button>`;
  },

  /** after Google: make a PIN for this device (new account), or a new PIN (forgot PIN) */
  gpinHtml() {
    const p = Auth.ui.pending;
    const u = p.user;
    const acc = p.accId ? Auth.account(p.accId) : { name: u.name || u.email, color: AVATAR_COLORS[Auth.db().accounts.length % AVATAR_COLORS.length] };
    const rs = p.remote?.state;
    const fresh = p.mode === "new" && !rs; // a new registration: ask the name and school too
    const counts = rs ? { c: fmt((rs.classes || []).length), n: fmt((rs.classes || []).reduce((s, c) => s + (c.students || []).length, 0)) } : null;
    const found = p.mode !== "new" ? "" : rs
      ? `<div class="note ok">☁️ ${esc(t(p.reg === "new" ? "g.foundReg" : "g.found", counts))}</div>`
      : `<div class="note ok">☁️ ${esc(t("g.notFound"))}</div>`;
    const f = p.form || {};
    return `
      ${Auth.avatar(acc, "xl")}
      <h2 class="auth-h">${esc(fresh ? t("auth.signupTitle") : t("auth.hello", { name: acc.name }))}</h2>
      <p class="muted center">${esc(u.email || "")}</p>
      ${found}
      ${fresh ? `
        <div class="form-row"><label for="auName">${esc(t("auth.name"))} *</label><input id="auName" class="input-lg" autocomplete="name" value="${esc(f.name ?? u.name ?? "")}" /></div>
        <div class="form-row"><label for="auSchool">${esc(t("auth.school"))}</label><input id="auSchool" class="input-lg" value="${esc(f.school || "")}" /></div>` : ""}
      <p class="center auth-label">${esc(p.mode === "new" ? t("g.setPin") : t("auth.forgotTitle"))}</p>
      <div class="grid-2">
        <div class="form-row"><label for="auPin">${esc(t("auth.pinNew"))}</label><input id="auPin" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••" /></div>
        <div class="form-row"><label for="auPin2">${esc(t("auth.pinAgain"))}</label><input id="auPin2" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••" /></div>
      </div>
      <label class="check"><input type="checkbox" id="auShow" /> ${esc(t("auth.showPin"))}</label>
      <label class="check"><input type="checkbox" id="auRemember" ${f.remember ? "checked" : ""} /> ${esc(t("auth.remember"))}</label>
      ${p.mode === "new" ? `<label class="check"><input type="checkbox" id="auTemp" ${f.temp ? "checked" : ""} /> ${esc(t("auth.tempDevice"))}</label>` : ""}
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      <button class="btn btn-primary btn-lg btn-block" id="auGSave">✔ ${esc(t("g.savePin"))}</button>
      <button class="link-btn" id="auGCancel">← ${esc(t("back"))}</button>`;
  },

  /** remember what was typed in the sign-up form when the screen is redrawn (language switch) */
  keepForm() {
    const v = (id) => document.getElementById(id);
    if (Auth.ui.screen === "gpin" && Auth.ui.pending) {
      Auth.ui.pending.form = { name: v("auName")?.value, school: v("auSchool")?.value, remember: v("auRemember")?.checked, temp: v("auTemp")?.checked };
      return;
    }
    if (Auth.ui.screen !== "signup" || !v("auName")) return;
    Auth.ui.form = {
      name: v("auName").value, email: v("auEmail")?.value, school: v("auSchool").value, dob: v("auDob").value,
      pin: v("auPin").value, pin2: v("auPin2").value, linkG: v("auLinkG") ? v("auLinkG").checked : undefined,
      reg: v("auReg") ? v("auReg").checked : undefined, remember: v("auRemember").checked,
    };
  },

  info(msg) {
    const e = document.getElementById("auErr");
    if (e) { e.textContent = msg; e.classList.add("info"); }
  },

  err(msg, focusId) {
    Auth.ui.msg = msg;
    const e = document.getElementById("auErr");
    if (e) { e.textContent = msg; e.classList.remove("info"); }
    if (focusId) { const el = document.getElementById(focusId); el?.classList.add("invalid"); el?.focus(); }
  },

  bind(root, acc) {
    const $ = (id) => root.querySelector("#" + id);
    const digitsOnly = (el) => el && el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, "").slice(0, 4); el.classList.remove("invalid"); });
    root.querySelectorAll(".pin-input").forEach(digitsOnly);
    root.querySelectorAll("input").forEach((el) => el.addEventListener("input", () => el.classList.remove("invalid")));
    $("auShow")?.addEventListener("change", (e) => root.querySelectorAll(".pin-input").forEach((p) => (p.type = e.target.checked ? "text" : "password")));
    root.querySelectorAll("[data-alang2]").forEach((b) => b.addEventListener("click", () => { Auth.setLang(b.dataset.alang2); Auth.render(); }));
    $("auStart")?.addEventListener("click", () => { Auth.ui.form = null; Auth.ui.restore = null; Auth.show("signup"); });
    $("auNew")?.addEventListener("click", () => { Auth.ui.form = null; Auth.show("welcome"); });
    $("auNewReg")?.addEventListener("click", () => { Auth.ui.form = null; Auth.ui.restore = null; Auth.show("signup"); });
    $("auGoogleReg")?.addEventListener("click", () => { Auth.keepForm(); Auth.googleLogin("new"); });
    $("auHaveReg")?.addEventListener("click", () => (GDrive.available() ? Auth.googleLogin("login") : Auth.show("restore")));
    $("auHome")?.addEventListener("click", () => { Auth.ui.restore = null; Auth.ui.form = null; Auth.show("welcome"); });
    $("auRestoreFile")?.addEventListener("change", (e) => e.target.files[0] && Auth.openBackup(e.target.files[0]));
    $("auGOther")?.addEventListener("click", () => Auth.googleLogin("login", { prompt: "select_account" }));
    $("auGAsNew")?.addEventListener("click", () => { Object.assign(Auth.ui.pending, { mode: "new", reg: "new" }); Auth.show("gpin"); });
    $("auTemp")?.addEventListener("change", (e) => { const r = $("auRemember"); if (e.target.checked && r) r.checked = false; if (r) r.disabled = e.target.checked; });
    if ($("auTemp")?.checked && $("auRemember")) $("auRemember").disabled = true;
    $("auGForgot")?.addEventListener("click", () => Auth.googleForgot(acc));
    $("auGSave")?.addEventListener("click", () => Auth.googleSave());
    $("auGCancel")?.addEventListener("click", () => { GDrive.token = null; Auth.ui.pending = null; Auth.accounts().length ? Auth.start(Auth.onReady) : Auth.show("welcome"); });
    if (Auth.ui.screen === "gpin") {
      root.querySelectorAll(".pin-input, #auName, #auSchool").forEach((el) => el.addEventListener("keydown", (e) => { if (e.key === "Enter") Auth.googleSave(); }));
      setTimeout(() => ($("auName") && !Auth.ui.pending?.form ? $("auName") : $("auPin"))?.focus(), 60);
    }
    root.querySelectorAll("[data-acc]").forEach((b) => b.addEventListener("click", () => Auth.show("pin", b.dataset.acc)));
    $("auBack")?.addEventListener("click", () => { Auth.ui.form = null; Auth.accounts().length ? Auth.start(Auth.onReady) : Auth.show("welcome"); });
    $("auCreate")?.addEventListener("click", () => Auth.create());
    if (Auth.ui.screen === "signup") {
      root.querySelectorAll("input").forEach((el) => el.addEventListener("keydown", (e) => { if (e.key === "Enter") Auth.create(); }));
      setTimeout(() => (Auth.ui.form ? null : $("auName"))?.focus(), 60);
    }

    // PIN screen
    if (Auth.ui.screen === "pin" && acc) {
      root.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => Auth.key(b.dataset.k)));
      Auth.onKey = (e) => {
        if (e.target.matches("input:not([type=checkbox])")) return;
        if (/^\d$/.test(e.key)) Auth.key(e.key);
        else if (e.key === "Backspace") Auth.key("del");
        else if (e.key === "Enter") Auth.key("ok");
        else return;
        e.preventDefault();
      };
      document.addEventListener("keydown", Auth.onKey);
      $("auRemember")?.addEventListener("change", (e) => (Auth.ui.remember = e.target.checked));
      $("auForgot")?.addEventListener("click", () => Auth.show("forgot", acc.id));
      $("auOther").addEventListener("click", () => Auth.show("pick"));
      if (Auth.ui.shake) setTimeout(() => root.querySelector(".pin-dots")?.classList.remove("shake"), 450);
    }
    if ((Auth.ui.screen === "pin" || Auth.ui.screen === "forgot") && acc && Auth.lockLeft(acc)) {
      Auth._tick = setInterval(() => {
        const left = Auth.lockLeft(Auth.account(acc.id));
        if (!left) return Auth.render();
        const e = document.getElementById("auErr");
        if (e) e.textContent = t("auth.locked", { s: fmt(left) });
      }, 1000);
    }

    // Forgot PIN
    $("auBackPin")?.addEventListener("click", () => Auth.show("pin", acc.id));
    $("auDobGo")?.addEventListener("click", () => {
      const v = $("auDob").value;
      if (!v) return Auth.err(t("auth.errDob"), "auDob");
      const a = Auth.account(acc.id);
      if (Auth.lockLeft(a)) return Auth.render();
      if (Auth.hash(v, a.salt) !== a.dob) {
        Auth.fail(a);
        Auth.ui.msg = t("auth.dobWrong");
        return Auth.render();
      }
      Object.assign(Auth.ui, { forgotOk: true, msg: "" });
      Auth.render();
      setTimeout(() => document.getElementById("auPin")?.focus(), 50);
    });
    $("auNewPin")?.addEventListener("click", () => {
      const p1 = $("auPin").value, p2 = $("auPin2").value;
      if (!/^\d{4}$/.test(p1)) return Auth.err(t("auth.errPin"), "auPin");
      if (p1 !== p2) return Auth.err(t("auth.errPin2"), "auPin2");
      const a = Auth.account(acc.id);
      Auth.update(a.id, { pin: Auth.hash(p1, a.salt), fails: 0, lockUntil: 0 });
      Auth.enter(Auth.account(a.id), true);
      setTimeout(() => UI.toast(t("auth.pinChanged")), 300);
    });
  },

  fail(a) {
    const fails = (a.fails || 0) + 1;
    Auth.update(a.id, { fails, lockUntil: fails % 5 === 0 ? Date.now() + 30000 : a.lockUntil || 0 });
  },

  key(k) {
    const u = Auth.ui;
    const acc = Auth.account(u.id);
    if (!acc || Auth.lockLeft(acc)) return;
    if (k === "del") u.pin = u.pin.slice(0, -1);
    else if (k === "ok") { if (u.pin.length === 4) return Auth.check(); return; }
    else if (u.pin.length < 4) u.pin += k;
    u.msg = "";
    u.shake = false;
    const dots = document.querySelectorAll(".pin-dots i");
    dots.forEach((d, i) => d.classList.toggle("on", i < u.pin.length));
    const e = document.getElementById("auErr");
    if (e) e.textContent = "";
    if (u.pin.length === 4) setTimeout(() => Auth.ui.pin.length === 4 && Auth.check(), 120);
  },

  check() {
    const u = Auth.ui;
    const acc = Auth.account(u.id);
    if (!acc || u.pin.length !== 4 || Auth._checking) return;
    Auth._checking = true;
    const ok = Auth.hash(u.pin, acc.salt) === acc.pin;
    Auth._checking = false;
    if (ok) {
      const remember = document.getElementById("auRemember")?.checked;
      const d = Auth.db();
      d.remember = remember ? acc.id : d.remember === acc.id ? null : d.remember;
      Auth.saveDb(d);
      if (acc.google && GDrive.ready() && navigator.onLine) {
        GDrive.signIn({ hint: acc.google.email })
          .then((g) => { if (g.sub === acc.google.sub) GDrive.sync(); else { GDrive.token = null; GDrive.setStatus("reconnect"); } })
          .catch(() => GDrive.setStatus("reconnect"));
      }
      return Auth.enter(acc, true);
    }
    Auth.fail(acc);
    Object.assign(u, { pin: "", msg: t("auth.wrong"), shake: true });
    Auth.render();
  },

  create() {
    const v = (id) => document.getElementById(id);
    const name = v("auName").value.trim().replace(/\s+/g, " ");
    const email = (v("auEmail")?.value || "").trim().toLowerCase();
    const school = v("auSchool").value.trim();
    const dob = v("auDob").value;
    const p1 = v("auPin").value, p2 = v("auPin2").value;
    if (name.length < 2) return Auth.err(t("auth.errName"), "auName");
    if (v("auEmail") && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return Auth.err(t("auth.errEmail"), "auEmail");
    if (!dob) return Auth.err(t("auth.errDob"), "auDob");
    if (!/^\d{4}$/.test(p1)) return Auth.err(t("auth.errPin"), "auPin");
    if (p1 !== p2) return Auth.err(t("auth.errPin2"), "auPin2");

    const d = Auth.db();
    const first = !d.accounts.length;
    const id = "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const salt = Auth.salt();
    // "save in Google Drive": Google's window must open straight from this tap
    const linkG = !!v("auLinkG")?.checked && GDrive.available() && GDrive.ready() && navigator.onLine;
    const gWait = linkG ? GDrive.signIn({ hint: email }) : null;
    const acc = {
      id, name, school, email,
      pin: Auth.hash(p1, salt), dob: Auth.hash(dob, salt), salt,
      color: AVATAR_COLORS[d.accounts.length % AVATAR_COLORS.length],
      created: Date.now(), last: Date.now(), fails: 0, lockUntil: 0,
    };

    // this teacher's data: old data on this device (first account) or a fresh start
    const restored = Auth.ui.restore;
    const old = restored || (first ? Auth.legacy() : null);
    const st = old ? Store.normalize(old) : defaultState();
    if (restored) st.updatedAt = Date.now();
    st.settings.lang = Auth.lang();
    st.settings.teacherName = name;
    if (email) st.settings.email = email;
    if (school) st.settings.schoolName = school;
    st.settings.signupDone = true;
    const src = v("auReg")?.checked ? Auth.registerSource() : null;
    if (src) {
      const other = Auth.dataOf(src.id);
      st.register = other.register || [];
      if (!st.settings.udise) st.settings.udise = other.settings?.udise || "";
      if (!st.settings.schoolName) st.settings.schoolName = other.settings?.schoolName || "";
      if (!school) acc.school = st.settings.schoolName || "";
    }
    try {
      localStorage.setItem(`${LEGACY_STORAGE_KEY}:${id}`, JSON.stringify(st));
    } catch (e) {
      return Auth.err("⚠ " + (e.message || e));
    }
    if (old && !restored) localStorage.removeItem(LEGACY_STORAGE_KEY);
    d.accounts.push(acc);
    if (v("auRemember").checked) d.remember = id;
    Auth.saveDb(d);
    Auth.ui.form = null;
    Auth.ui.restore = null;
    Auth.enter(acc, true);
    setTimeout(() => UI.toast(t("auth.created", { name })), 300);
    if (gWait) gWait.then((u) => GDrive.linkUser(u)).catch((e) => { GDrive.setStatus("reconnect"); UI.toast(GDrive.errText(e) + " " + t("g.linkLater"), "err"); });
    else if (v("auLinkG")?.checked && GDrive.available()) setTimeout(() => UI.toast(t("g.linkLater"), "err"), 600);
  },

  /** a small neutral "Google account" picture for the buttons */
  gIcon() {
    return `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="9.5" r="3.4" fill="currentColor"/><path d="M5.6 18.6c1.3-2.6 3.7-4 6.4-4s5.1 1.4 6.4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  },

  /* ---------- Google ---------- */
  googleNotReady() {
    if (GDrive.ready()) return false;
    Auth.err(navigator.onLine ? t("g.loading") : t("g.errOffline"));
    GDrive.load().then((ok) => ok && Auth.info(t("g.tapAgain")));
    return true;
  },

  /** mode "new": नवीन नोंदणी · mode "login": मी आधीच नोंदणी केली आहे. Both start with Google's window. */
  googleLogin(mode = "login", { prompt = "" } = {}) {
    if (Auth.googleNotReady()) return;
    Auth.info(t("g.loading"));
    GDrive.signIn({ prompt })
      .then(async (user) => {
        const known = Auth.db().accounts.find((a) => a.google?.sub === user.sub);
        if (known) {
          // already on this device: Google is the password, open it
          Auth.update(known.id, { google: { ...known.google, email: user.email, picture: user.picture || "" } });
          Auth.enter(Auth.account(known.id), true);
          setTimeout(() => UI.toast(t("g.welcomeBack2", { name: known.name })), 300);
          return;
        }
        Auth.info(t("g.checking"));
        let remote = null;
        try {
          remote = await GDrive.pull();
        } catch (e) {
          GDrive.token = null;
          return Auth.err(GDrive.errText(e));
        }
        Auth.ui.pending = { mode: "new", reg: mode, user, remote };
        // "already registered", but this Google account has nothing yet: maybe another Google account was used
        Auth.show(!remote && mode === "login" ? "gnone" : "gpin");
      })
      .catch((e) => Auth.err(GDrive.errText(e)));
  },

  /** "already registered" without Google: a backup file from the old phone / computer */
  async openBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.classes) || !data.settings) throw new Error("bad");
      Auth.ui.restore = data;
      Auth.ui.form = { name: data.settings.teacherName || "", school: data.settings.schoolName || "" };
      Auth.show("signup");
    } catch (e) {
      Auth.err(t("auth.badBackup"));
    }
  },

  googleForgot(acc) {
    if (Auth.googleNotReady()) return;
    GDrive.signIn({ hint: acc.google.email })
      .then((user) => {
        if (user.sub !== acc.google.sub) {
          GDrive.token = null;
          return Auth.err(t("g.wrongUser", { email: user.email, want: acc.google.email }));
        }
        Auth.ui.pending = { mode: "reset", user, accId: acc.id };
        Auth.show("gpin", acc.id);
      })
      .catch((e) => Auth.err(GDrive.errText(e)));
  },

  googleSave() {
    const v = (id) => document.getElementById(id);
    const p1 = v("auPin").value, p2 = v("auPin2").value;
    if (!/^\d{4}$/.test(p1)) return Auth.err(t("auth.errPin"), "auPin");
    if (p1 !== p2) return Auth.err(t("auth.errPin2"), "auPin2");
    const p = Auth.ui.pending;
    const remember = v("auRemember").checked;
    const d = Auth.db();
    if (p.mode === "reset") {
      const a = d.accounts.find((x) => x.id === p.accId);
      Object.assign(a, { pin: Auth.hash(p1, a.salt), fails: 0, lockUntil: 0 });
      if (remember) d.remember = a.id;
      Auth.saveDb(d);
      Auth.ui.pending = null;
      Auth.enter(a, true);
      setTimeout(() => UI.toast(t("auth.pinChanged")), 300);
      return;
    }
    const u = p.user;
    const nameIn = v("auName") ? v("auName").value.trim().replace(/\s+/g, " ") : "";
    if (v("auName") && nameIn.length < 2) return Auth.err(t("auth.errName"), "auName");
    const schoolIn = v("auSchool") ? v("auSchool").value.trim() : "";
    const temp = !!v("auTemp")?.checked;
    const first = !d.accounts.length;
    const id = "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const salt = Auth.salt();
    const acc = {
      id, name: u.name || u.email, school: "", pin: Auth.hash(p1, salt), dob: "", salt,
      color: AVATAR_COLORS[d.accounts.length % AVATAR_COLORS.length],
      created: Date.now(), last: Date.now(), fails: 0, lockUntil: 0,
      email: u.email || "",
      google: { sub: u.sub, email: u.email || "", picture: u.picture || "", base: 0 },
      ...(temp ? { temp: true } : {}),
    };
    const old = first ? Auth.legacy() : null;
    let st;
    if (p.remote && GDrive.isEmpty(old)) {
      st = Store.normalize(p.remote.state);
      st.updatedAt = p.remote.stamp;
      acc.google.base = p.remote.stamp;
    } else {
      // a fresh start, or older data on this device (if Drive has data too, the app asks which to keep)
      st = old ? Store.normalize(old) : defaultState();
      st.settings.lang = Auth.lang();
      if (nameIn) st.settings.teacherName = nameIn;
      if (!st.settings.email) st.settings.email = u.email || "";
      if (schoolIn) st.settings.schoolName = schoolIn;
      if (!st.settings.teacherName) st.settings.teacherName = acc.name;
      st.settings.signupDone = true;
      st.updatedAt = Date.now();
    }
    acc.name = st.settings.teacherName || acc.name;
    acc.school = st.settings.schoolName || "";
    try {
      localStorage.setItem(`${LEGACY_STORAGE_KEY}:${id}`, JSON.stringify(st));
    } catch (e) {
      return Auth.err("⚠ " + (e.message || e));
    }
    if (old) localStorage.removeItem(LEGACY_STORAGE_KEY);
    d.accounts.push(acc);
    if (remember && !temp) d.remember = id;
    Auth.saveDb(d);
    Auth.ui.pending = null;
    Auth.enter(acc, true);
    setTimeout(() => UI.toast(t(p.remote ? "g.welcomeBack" : "auth.created", { name: acc.name })), 300);
  },

  /* ---------- inside the app: account menu ---------- */
  openMenu() {
    const a = Auth.current;
    if (!a) return;
    const d = Auth.db();
    const m = UI.modal({
      title: t("auth.account"),
      body: `
        <div class="acct-head">${Auth.avatar(a, "lg")}<div><b>${esc(a.name)}</b><div class="muted">${esc(a.school || "")}</div>
          ${a.google ? `<div class="g-line">☁️ ${esc(a.google.email)}</div>` : a.email ? `<div class="g-line">✉️ ${esc(a.email)}</div>` : ""}</div></div>
        <div class="acct-actions">
          ${a.google ? `<p class="note ok small">☁️ ${esc(t("g.autoNote"))}</p>`
            : GDrive.available() ? `<button class="btn btn-google btn-block" id="amLink" ${GDrive.ready() ? "" : "disabled"}><span class="g-mark">☁️</span>${esc(t("g.link"))}</button><p class="muted small center">${esc(t("g.linkHelp"))}</p>` : ""}
          <button class="btn btn-ghost btn-block" id="amEdit">✏️ ${esc(t("auth.editInfo"))}</button>
          <button class="btn btn-ghost btn-block" id="amPin">🔑 ${esc(t("auth.changePin"))}</button>
          <button class="btn btn-ghost btn-block" id="amSwitch">👥 ${esc(t("auth.switch"))}</button>
          <label class="check"><input type="checkbox" id="amRemember" ${d.remember === a.id ? "checked" : ""} /> ${esc(t("auth.remember"))}</label>
          <button class="btn btn-primary btn-lg btn-block" id="amLogout">🚪 ${esc(t("auth.logout"))}</button>
          <button class="link-btn danger" id="amDelete">🗑 ${esc(t("auth.delete"))}</button>
        </div>`,
    });
    const $ = (id) => m.querySelector("#" + id);
    $("amEdit").addEventListener("click", () => { m.close(); Auth.editInfo(); });
    $("amSync")?.addEventListener("click", () => { m.close(); GDrive.token && Date.now() < GDrive.exp ? GDrive.sync() : GDrive.reconnect(); });
    $("amLink")?.addEventListener("click", () => { m.close(); GDrive.link(); });
    if ($("amLink") && !GDrive.ready()) GDrive.load().then((ok) => { if ($("amLink")) $("amLink").disabled = !ok; });
    $("amPin").addEventListener("click", () => { m.close(); Auth.changePin(); });
    $("amSwitch").addEventListener("click", () => Auth.logout());
    $("amLogout").addEventListener("click", () => Auth.logout());
    $("amRemember").addEventListener("change", (e) => {
      const db = Auth.db();
      db.remember = e.target.checked ? a.id : db.remember === a.id ? null : db.remember;
      Auth.saveDb(db);
      UI.toast(t("saved"));
    });
    $("amDelete").addEventListener("click", () => { m.close(); Auth.deleteAccount(); });
  },

  editInfo() {
    const a = Auth.current;
    const today = new Date().toISOString().slice(0, 10);
    UI.modal({
      title: t("auth.editInfo"),
      body: `
        <div class="form-row"><label>${esc(t("auth.name"))}</label><input id="aeName" value="${esc(a.name)}" /></div>
        ${a.google ? "" : `<div class="form-row"><label>${esc(t("auth.email"))}</label><input id="aeEmail" type="email" value="${esc(a.email || "")}" /></div>`}
        <div class="form-row"><label>${esc(t("auth.school"))}</label><input id="aeSchool" value="${esc(a.school || "")}" /></div>
        ${a.google ? "" : `<div class="form-row"><label>${esc(t("auth.dob"))}</label><input id="aeDob" type="date" max="${today}" />
          <small class="muted">${esc(t("auth.dobKeep"))}</small></div>`}`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: t("save"), cls: "btn-primary", onClick: (w) => {
            const name = w.querySelector("#aeName").value.trim().replace(/\s+/g, " ");
            if (name.length < 2) { w.querySelector("#aeName").classList.add("invalid"); return false; }
            const school = w.querySelector("#aeSchool").value.trim();
            const dob = w.querySelector("#aeDob")?.value || "";
            const em = w.querySelector("#aeEmail");
            if (em && em.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em.value.trim())) { em.classList.add("invalid"); return false; }
            Auth.update(a.id, { name, school, ...(em ? { email: em.value.trim().toLowerCase() } : {}), ...(dob ? { dob: Auth.hash(dob, a.salt) } : {}) });
            App.state.settings.teacherName = name;
            App.state.settings.schoolName = school;
            App.save();
            App.render();
            UI.toast(t("auth.savedInfo"));
          },
        },
      ],
    });
  },

  changePin() {
    const a = Auth.current;
    const pinField = (id, label) => `<div class="form-row"><label>${esc(label)}</label><input id="${id}" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" /></div>`;
    const w = UI.modal({
      title: t("auth.changePin"),
      body: pinField("acOld", t("auth.oldPin")) + pinField("acNew", t("auth.pinNew")) + pinField("acNew2", t("auth.pinAgain")) + `<p class="auth-err" id="acErr"></p>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: t("save"), cls: "btn-primary", onClick: (w) => {
            const g = (id) => w.querySelector("#" + id).value;
            const bad = (msg, id) => { w.querySelector("#acErr").textContent = msg; w.querySelector("#" + id).classList.add("invalid"); w.querySelector("#" + id).focus(); return false; };
            const acc = Auth.account(a.id);
            if (Auth.hash(g("acOld"), acc.salt) !== acc.pin) return bad(t("auth.wrong"), "acOld");
            if (!/^\d{4}$/.test(g("acNew"))) return bad(t("auth.errPin"), "acNew");
            if (g("acNew") !== g("acNew2")) return bad(t("auth.errPin2"), "acNew2");
            Auth.update(a.id, { pin: Auth.hash(g("acNew"), acc.salt) });
            UI.toast(t("auth.pinChanged"));
          },
        },
      ],
    });
    w.querySelectorAll(".pin-input").forEach((el) => el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, "").slice(0, 4); el.classList.remove("invalid"); }));
  },

  deleteAccount() {
    const a = Auth.current;
    UI.modal({
      title: t("auth.delete"),
      body: `<p>${esc(t("auth.deleteWarn", { name: a.name }))}</p>${a.google ? `<p class="note ok">☁️ ${esc(t("g.deleteNote"))}</p>` : ""}
        <button class="btn btn-ghost" id="adBackup">💾 ${esc(t("backupDownload"))}</button>
        <div class="form-row mt"><label>${esc(t("auth.enterPin"))}</label><input id="adPin" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" /></div>
        <p class="auth-err" id="adErr"></p>`,
      onOpen: (w) => w.querySelector("#adBackup").addEventListener("click", () => {
        const dt = new Date().toISOString().slice(0, 10);
        UI.download(`school-result-backup-${dt}.json`, JSON.stringify(App.state, null, 2), "application/json");
      }),
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: t("delete"), cls: "btn-danger", onClick: (w) => {
            const acc = Auth.account(a.id);
            if (Auth.hash(w.querySelector("#adPin").value, acc.salt) !== acc.pin) {
              w.querySelector("#adErr").textContent = t("auth.wrong");
              return false;
            }
            Auth.removeLocal(a.id);
            Auth.current = null;
            sessionStorage.removeItem(SESSION_KEY);
            location.replace(location.pathname + location.search);
          },
        },
      ],
    });
  },
};
