/* Login screens for online accounts (Firebase): Gmail, or mobile number + 6-digit PIN.
   Shown instead of the device-only screens of js/auth.js when js/config.js has the Firebase settings. */

Object.assign(Auth, {
  /* ---------- screens ---------- */
  loginHtml() {
    const f = Auth.ui.form || {};
    const lang = Auth.lang();
    const g = Cloud.googleOk();
    const old = Auth.accounts().filter((a) => !a.cloud);
    return `
      <div class="welcome-head">
        <img src="icons/icon.svg" alt="" class="auth-logo" />
        <div><h2 class="auth-h">${esc(t("auth.hi"))}</h2><p class="muted">${esc(t("cl.loginSub"))}</p></div>
      </div>
      <div class="auth-langs compact">
        <button class="big-choice ${lang === "en" ? "active" : ""}" data-alang2="en"><span>A</span>English</button>
        <button class="big-choice ${lang === "mr" ? "active" : ""}" data-alang2="mr"><span>अ</span>मराठी</button>
      </div>
      ${g ? `<p class="auth-label">${esc(t("cl.withGmail"))}</p><div class="g-btn" id="gBtn"><span class="g-wait">${esc(t("g.loading"))}</span></div>
        <div class="or-line"><span>${esc(t("cl.orMobile"))}</span></div>` : ""}
      ${Auth.mobileFields(f, "current-password")}
      <label class="check"><input type="checkbox" id="clTemp" ${f.temp ? "checked" : ""} /> ${esc(t("auth.tempDevice"))}</label>
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      <button class="btn btn-primary btn-lg btn-block" id="clLogin">${icon("key")} ${esc(t("cl.login"))}</button>
      <div class="auth-links"><button class="link-btn" id="clForgot">${esc(t("auth.forgot"))}</button></div>
      <button class="auth-choice new" id="clNew"><span class="ac-ic">${icon("userPlus")}</span><span class="ac-t"><b>${esc(t("auth.newReg"))}</b><small>${esc(t("cl.newRegHelp"))}</small></span><span class="ac-go">›</span></button>
      ${old.length ? `<button class="link-btn" id="clOld">👥 ${esc(t("cl.oldAccounts", { n: fmt(old.length) }))}</button>` : ""}`;
  },

  mobileFields(f, ac, { again = false } = {}) {
    return `
      <div class="form-row"><label for="clMobile">📱 ${esc(t("cl.mobile"))}</label>
        <div class="mobile-in"><span>+91</span><input id="clMobile" class="input-lg" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="16" placeholder="98XXXXXXXX" value="${esc(f.mobile ?? (again ? "" : Auth.db().lastMobile || ""))}" /></div></div>
      <div class="${again ? "grid-2" : ""}">
        <div class="form-row"><label for="clPin">🔑 ${esc(t(again ? "cl.pinNew" : "cl.pin"))}</label><input id="clPin" class="pin-input pin6" type="password" inputmode="numeric" maxlength="6" autocomplete="${ac}" placeholder="••••••" value="${esc(f.pin || "")}" /></div>
        ${again ? `<div class="form-row"><label for="clPin2">${esc(t("auth.pinAgain"))}</label><input id="clPin2" class="pin-input pin6" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••••" value="${esc(f.pin2 || "")}" /></div>` : ""}
      </div>
      <label class="check"><input type="checkbox" id="auShow" /> ${esc(t("auth.showPin"))}</label>`;
  },

  cregHelp() {
    return Cloud.googleOk() ? t("cl.regHelpG") : t("cl.regHelp");
  },

  cregHtml() {
    const f = Auth.ui.form || {};
    const g = Cloud.googleOk();
    const old = !Auth.accounts().length ? Auth.legacy() : null;
    return `
      <h2 class="auth-h">👩‍🏫 ${esc(t("auth.newReg"))}</h2>
      <p class="muted center">${esc(Auth.cregHelp())}</p>
      ${g ? `<div class="g-btn" id="gBtn"><span class="g-wait">${esc(t("g.loading"))}</span></div>
        <div class="or-line"><span>${esc(t("cl.orMobile"))}</span></div>` : ""}
      <div class="form-row"><label for="auName">${esc(t("auth.name"))} *</label><input id="auName" class="input-lg" autocomplete="name" value="${esc(f.name ?? old?.settings?.teacherName ?? "")}" /></div>
      <div class="form-row"><label for="auSchool">${esc(t("auth.school"))}</label><input id="auSchool" class="input-lg" value="${esc(f.school ?? old?.settings?.schoolName ?? "")}" /></div>
      ${Auth.mobileFields(f, "new-password", { again: true })}
      <p class="note small">💡 ${esc(t("cl.pinNote"))}</p>
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      <button class="btn btn-primary btn-lg btn-block" id="clRegister">✔ ${esc(t("cl.register"))}</button>
      <button class="link-btn" id="clBack">← ${esc(t("cl.haveAccount"))}</button>`;
  },

  cforgotHtml() {
    const g = Cloud.googleOk();
    return `
      <h2 class="auth-h">🔑 ${esc(t("auth.forgotTitle"))}</h2>
      <p class="muted center">${esc(t(g ? "cl.forgotHelp" : "cl.forgotHelpNoG"))}</p>
      ${g ? `<div class="g-btn" id="gBtn"><span class="g-wait">${esc(t("g.loading"))}</span></div>` : ""}
      <div class="note small">ℹ️ ${esc(t("cl.forgotOther"))}</div>
      <p class="auth-err" id="auErr" role="alert">${esc(Auth.ui.msg)}</p>
      <button class="link-btn" id="clBack">← ${esc(t("back"))}</button>`;
  },

  keepCloudForm() {
    const v = (id) => document.getElementById(id);
    if (!["login", "creg"].includes(Auth.ui.screen)) return;
    Auth.ui.form = { name: v("auName")?.value, school: v("auSchool")?.value, mobile: v("clMobile")?.value, pin: v("clPin")?.value, pin2: v("clPin2")?.value, temp: v("clTemp")?.checked };
  },

  bindCloud(root) {
    const $ = (id) => root.querySelector("#" + id);
    const scr = Auth.ui.screen;
    $("clMobile")?.addEventListener("input", (e) => { e.target.value = Auth.cleanMobile(e.target.value); });
    $("clLogin")?.addEventListener("click", () => Auth.mobileLogin());
    $("clRegister")?.addEventListener("click", () => Auth.mobileRegister());
    $("clNew")?.addEventListener("click", () => { Auth.keepCloudForm(); Auth.ui.form = { ...Auth.ui.form, pin: "", pin2: "" }; Auth.show("creg"); });
    $("clForgot")?.addEventListener("click", () => Auth.show("cforgot"));
    $("clBack")?.addEventListener("click", () => { Auth.ui.form = null; Auth.show("login"); });
    $("clOld")?.addEventListener("click", () => Auth.show("pick"));
    if (scr === "login" || scr === "creg") {
      root.querySelectorAll("input").forEach((el) => el.addEventListener("keydown", (e) => { if (e.key === "Enter") scr === "login" ? Auth.mobileLogin() : Auth.mobileRegister(); }));
      setTimeout(() => {
        const first = scr === "creg" ? (!$("auName").value ? $("auName") : !$("clMobile").value ? $("clMobile") : $("clPin")) : $("clMobile").value ? $("clPin") : $("clMobile");
        if (!Auth.ui.form || scr === "creg") first?.focus();
      }, 60);
    }
    const gb = $("gBtn");
    if (gb) {
      Cloud.googleButton(gb, {
        text: scr === "creg" ? "signup_with" : "continue_with",
        onCredential: (cred) => Auth.googleCred(cred, scr),
      });
    }
  },

  /* ---------- doing it ---------- */
  /** digits only; a +91 / 0 in front is dropped */
  cleanMobile(v) {
    const d = String(v || "").replace(/\D/g, "");
    return (d.length > 10 ? d.replace(/^(91|0)/, "") : d).slice(0, 10);
  },
  readMobile() {
    const v = (id) => document.getElementById(id);
    const m = Cloud.mobileOf(v("clMobile")?.value);
    if (!m) { Auth.err(t("cl.errMobile"), "clMobile"); return null; }
    const pin = v("clPin")?.value || "";
    if (!/^\d{6}$/.test(pin)) { Auth.err(t("cl.errPin"), "clPin"); return null; }
    return { m, pin };
  },

  busy(on) {
    document.querySelectorAll("#clLogin, #clRegister").forEach((b) => (b.disabled = on));
    if (on) Auth.info(t("cl.checking"));
  },

  async mobileLogin() {
    const x = Auth.readMobile();
    if (!x || Auth._busy) return;
    const temp = !!document.getElementById("clTemp")?.checked;
    Auth._busy = true;
    Auth.busy(true);
    try {
      const r = await Cloud.signInMobile(x.m, x.pin);
      await Auth.cloudEnter(r, { method: "mobile", mobile: x.m, pin: x.pin, temp });
    } catch (e) {
      // no internet: this device may already know the number and PIN
      const acc = e.code === "offline" && Auth.accounts().find((a) => a.cloud?.mobile === x.m);
      if (acc && acc.cloud.pinHash && Auth.hash(x.pin, acc.salt) === acc.cloud.pinHash) {
        Auth._busy = false;
        return Auth.enterCloud(acc, { temp, offline: true });
      }
      Auth.busy(false);
      Auth.err(Cloud.errText(e), e.code === "offline" ? null : "clPin");
    }
    Auth._busy = false;
  },

  async mobileRegister() {
    const v = (id) => document.getElementById(id);
    const name = v("auName").value.trim().replace(/\s+/g, " ");
    const school = v("auSchool").value.trim();
    if (name.length < 2) return Auth.err(t("auth.errName"), "auName");
    const x = Auth.readMobile();
    if (!x) return;
    if (x.pin !== v("clPin2").value) return Auth.err(t("auth.errPin2"), "clPin2");
    if (Auth._busy) return;
    Auth._busy = true;
    Auth.busy(true);
    try {
      const r = await Cloud.signUpMobile(x.m, x.pin);
      await Auth.cloudEnter(r, { method: "mobile", mobile: x.m, pin: x.pin, name, school, isNew: true });
    } catch (e) {
      Auth.busy(false);
      Auth.err(Cloud.errText(e), /EMAIL_EXISTS/.test(e.code) ? "clMobile" : null);
    }
    Auth._busy = false;
  },

  async googleCred(cred, scr) {
    if (Auth._busy) return;
    Auth._busy = true;
    Auth.info(t("cl.checking"));
    try {
      const r = await Cloud.signInGoogle(cred);
      Auth.keepCloudForm();
      const f = Auth.ui.form || {};
      await Auth.cloudEnter(r, { method: "google", temp: !!f.temp, name: scr === "creg" ? f.name : "", school: scr === "creg" ? f.school : "", after: scr === "cforgot" ? "newpin" : null });
    } catch (e) {
      Auth.err(Cloud.errText(e));
    }
    Auth._busy = false;
  },

  /** after a login: find or make this teacher's account on this device, bring the data, open the app */
  async cloudEnter(r, o) {
    Cloud._uid = r.uid;
    const d = Auth.db();
    const first = !d.accounts.length;
    let acc = d.accounts.find((a) => a.cloud?.uid === r.uid);
    const existed = !!acc;
    // which ways this login has (mobile and / or Gmail)
    let ways = {};
    try { ways = await Cloud.ways(); } catch (e) { /* not needed to open */ }
    const mobile = o.mobile || ways.mobile || acc?.cloud?.mobile || "";
    const gmail = ways.gmail || (o.method === "google" ? r.email : "") || acc?.cloud?.gmail || "";
    let remote = null;
    if (!acc) {
      try {
        remote = await Cloud.pull();
      } catch (e) {
        throw e;
      }
      acc = {
        id: "c" + r.uid, name: o.name || r.name || gmail || mobile, school: o.school || "", salt: Auth.salt(),
        color: AVATAR_COLORS[d.accounts.length % AVATAR_COLORS.length], created: Date.now(), last: Date.now(), fails: 0, lockUntil: 0,
        cloud: { uid: r.uid, base: 0 },
      };
      let st;
      if (remote) {
        st = Store.normalize(remote.state);
        st.updatedAt = remote.stamp;
        acc.cloud.base = remote.stamp;
      } else {
        // a new teacher: older data on this device (first account) or a fresh start
        const old = first ? Auth.legacy() : null;
        st = old ? Store.normalize(old) : defaultState();
        st.settings.lang = Auth.lang();
        st.settings.teacherName = o.name || st.settings.teacherName || r.name || "";
        if (o.school) st.settings.schoolName = o.school;
        st.settings.signupDone = true;
        st.updatedAt = Date.now();
        if (old) localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
      acc.name = st.settings.teacherName || acc.name;
      acc.school = st.settings.schoolName || "";
      try {
        localStorage.setItem(`${LEGACY_STORAGE_KEY}:${acc.id}`, JSON.stringify(st));
      } catch (e) {
        throw Cloud.err("storage", e.message);
      }
      d.accounts.push(acc);
    }
    Object.assign(acc.cloud, { method: o.method, mobile, gmail, picture: r.picture || acc.cloud.picture || "", refresh: r.refresh });
    if (o.pin && o.mobile) acc.cloud.pinHash = Auth.hash(o.pin, acc.salt);
    if (mobile) d.lastMobile = mobile;
    Auth.saveDb(d);
    Auth.ui.form = null;
    Auth.enterCloud(Auth.account(acc.id), { temp: o.temp });
    setTimeout(() => UI.toast(t(remote ? "g.welcomeBack" : existed ? "g.welcomeBack2" : "auth.created", { name: acc.name })), 300);
    if (o.after === "newpin") setTimeout(() => Auth.cloudPin({ fresh: true }), 600);
  },

  enterCloud(acc, { temp = false } = {}) {
    const d = Auth.db();
    const a = d.accounts.find((x) => x.id === acc.id);
    if (temp) a.temp = true; else delete a.temp;
    d.remember = temp ? (d.remember === a.id ? null : d.remember) : a.id;
    Auth.saveDb(d);
    Auth.enter(a, true);
  },

  /** the saved login ran out (or the PIN was changed on another phone): log in again */
  relogin() {
    const a = Cloud.account();
    if (!a) return;
    const c = Auth.account(a.id).cloud;
    const g = Cloud.googleOk() && c.gmail;
    const m = UI.modal({
      title: t("cl.reloginTitle"),
      body: `<p class="muted">${esc(t("cl.reloginHelp"))}</p>
        ${g ? `<div class="g-btn" id="rlG"></div>` : ""}
        ${c.mobile ? `${g ? `<div class="or-line"><span>${esc(t("cl.orMobile"))}</span></div>` : ""}
          <p><b>📱 +91 ${esc(c.mobile)}</b></p>
          <div class="form-row"><label>${esc(t("cl.pin"))}</label><input id="rlPin" class="pin-input pin6" type="password" inputmode="numeric" maxlength="6" placeholder="••••••" /></div>` : ""}
        <p class="auth-err" id="rlErr"></p>`,
      actions: c.mobile ? [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: t("cl.login"), cls: "btn-primary", onClick: async (w) => {
            const pin = w.querySelector("#rlPin").value;
            try {
              const r = await Cloud.signInMobile(c.mobile, pin);
              if (r.uid !== c.uid) throw Cloud.err("INVALID_LOGIN_CREDENTIALS");
              Auth.update(a.id, { cloud: { ...Auth.account(a.id).cloud, refresh: r.refresh, pinHash: Auth.hash(pin, Auth.account(a.id).salt) } });
              Cloud.sync();
            } catch (e) {
              w.querySelector("#rlErr").textContent = Cloud.errText(e);
              return false;
            }
          },
        },
      ] : [],
    });
    m.querySelectorAll(".pin6").forEach((el) => el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, "").slice(0, 6); }));
    const gb = m.querySelector("#rlG");
    if (gb) Cloud.googleButton(gb, {
      onCredential: async (cred) => {
        try {
          const r = await Cloud.signInGoogle(cred);
          if (r.uid !== c.uid) { Cloud.idToken = null; return UI.toast(t("cl.wrongUser"), "err"); }
          Auth.update(a.id, { cloud: { ...Auth.account(a.id).cloud, refresh: r.refresh } });
          m.close();
          Cloud.sync();
        } catch (e) { UI.toast(Cloud.errText(e), "err"); }
      },
    });
  },

  /** a new 6-digit PIN for the mobile login (after the old PIN, or straight after a Gmail login) */
  cloudPin({ fresh = false, add = false } = {}) {
    const a = Cloud.account();
    if (!a) return;
    const c = Auth.account(a.id).cloud;
    const pinField = (id, label) => `<div class="form-row"><label>${esc(label)}</label><input id="${id}" class="pin-input pin6" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••••" /></div>`;
    const needOld = !fresh && !add && c.mobile && c.method === "mobile";
    const w = UI.modal({
      title: t(add || !c.mobile ? "cl.addMobile" : "auth.changePin"),
      body: `${add || !c.mobile ? `<p class="muted">${esc(t("cl.addMobileHelp"))}</p>
          <div class="form-row"><label>📱 ${esc(t("cl.mobile"))}</label><div class="mobile-in"><span>+91</span><input id="cpMobile" type="tel" inputmode="numeric" maxlength="16" placeholder="98XXXXXXXX" /></div></div>`
          : `<p class="muted">📱 +91 ${esc(c.mobile)}</p>`}
        ${needOld ? pinField("cpOld", t("auth.oldPin")) : ""}${pinField("cpNew", t("cl.pinNew"))}${pinField("cpNew2", t("auth.pinAgain"))}
        <p class="auth-err" id="cpErr"></p>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        {
          label: t("save"), cls: "btn-primary", onClick: async (w) => {
            const g = (id) => w.querySelector("#" + id)?.value || "";
            const bad = (msg, id) => { w.querySelector("#cpErr").textContent = msg; if (id) { w.querySelector("#" + id)?.classList.add("invalid"); w.querySelector("#" + id)?.focus(); } return false; };
            const m = add || !c.mobile ? Cloud.mobileOf(g("cpMobile")) : c.mobile;
            if (!m) return bad(t("cl.errMobile"), "cpMobile");
            if (needOld && !/^\d{6}$/.test(g("cpOld"))) return bad(t("cl.errPin"), "cpOld");
            if (!/^\d{6}$/.test(g("cpNew"))) return bad(t("cl.errPin"), "cpNew");
            if (g("cpNew") !== g("cpNew2")) return bad(t("auth.errPin2"), "cpNew2");
            try {
              if (needOld) {
                const r = await Cloud.signInMobile(m, g("cpOld")); // checks the old PIN and gives a fresh key
                if (r.uid !== c.uid) return bad(t("auth.wrong"), "cpOld");
              }
              await Cloud.setPin(m, g("cpNew"));
              const acc = Auth.account(a.id);
              Auth.update(a.id, { cloud: { ...acc.cloud, mobile: m, pinHash: Auth.hash(g("cpNew"), acc.salt) } });
              const d = Auth.db(); d.lastMobile = m; Auth.saveDb(d);
              localStorage.removeItem(`srm_dir:${a.id}`);
              Cloud.publishDirectory().catch(() => {});
              UI.toast(t(add || !c.mobile ? "cl.mobileAdded" : "auth.pinChanged"));
              App.render();
            } catch (e) {
              return bad(/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/.test(e.code) ? t("auth.wrong") : Cloud.errText(e), needOld ? "cpOld" : null);
            }
          },
        },
      ],
    });
    w.querySelectorAll(".pin6, #cpMobile").forEach((el) => el.addEventListener("input", () => { el.value = el.id === "cpMobile" ? Auth.cleanMobile(el.value) : el.value.replace(/\D/g, "").slice(0, 6); el.classList.remove("invalid"); }));
  },

  /** add Gmail to a mobile login (useful when the PIN is forgotten) */
  linkGmail() {
    const a = Cloud.account();
    if (!a) return;
    const m = UI.modal({
      title: t("cl.addGmail"),
      body: `<p class="muted">${esc(t("cl.addGmailHelp"))}</p><div class="g-btn" id="lgG"></div><p class="auth-err" id="lgErr"></p>`,
    });
    Cloud.googleButton(m.querySelector("#lgG"), {
      onCredential: async (cred) => {
        try {
          const r = await Cloud.signInGoogle(cred, await Cloud.token());
          const acc = Auth.account(a.id);
          if (r.uid !== acc.cloud.uid) throw Cloud.err("FEDERATED_USER_ID_ALREADY_LINKED");
          Auth.update(a.id, { cloud: { ...acc.cloud, gmail: r.email, refresh: r.refresh || acc.cloud.refresh } });
          m.close();
          UI.toast(t("cl.gmailAdded", { email: r.email }));
          App.render();
        } catch (e) {
          m.querySelector("#lgErr").textContent = Cloud.errText(e);
        }
      },
    });
  },

  /** a device-only account → also online (new online login, or an online login made earlier) */
  attachCloud() {
    const a = Auth.current;
    const g = Cloud.googleOk();
    const m = UI.modal({
      title: t("cl.attachTitle"),
      body: `<p class="muted">${esc(t("cl.attachHelp"))}</p>
        ${g ? `<div class="g-btn" id="atG"></div><div class="or-line"><span>${esc(t("cl.orMobile"))}</span></div>` : ""}
        <div class="form-row"><label>📱 ${esc(t("cl.mobile"))}</label><div class="mobile-in"><span>+91</span><input id="atMobile" type="tel" inputmode="numeric" maxlength="16" placeholder="98XXXXXXXX" /></div></div>
        <div class="form-row"><label>🔑 ${esc(t("cl.pin"))}</label><input id="atPin" class="pin-input pin6" type="password" inputmode="numeric" maxlength="6" placeholder="••••••" /></div>
        <p class="muted small">${esc(t("cl.attachPinHelp"))}</p>
        <p class="auth-err" id="atErr"></p>`,
      actions: [
        { label: t("cl.attachLogin"), cls: "btn-ghost", onClick: (w) => go(w, false) },
        { label: t("cl.attachNew"), cls: "btn-primary", onClick: (w) => go(w, true) },
      ],
    });
    m.querySelectorAll("#atMobile, .pin6").forEach((el) => el.addEventListener("input", () => { el.value = el.id === "atMobile" ? Auth.cleanMobile(el.value) : el.value.replace(/\D/g, "").slice(0, 6); }));
    const done = (r, o) => {
      const acc = Auth.account(a.id);
      const other = Auth.accounts().find((x) => x.cloud?.uid === r.uid && x.id !== a.id);
      if (other) { Cloud.idToken = null; throw Cloud.err("usedHere", t("cl.usedHere", { name: other.name })); }
      Auth.update(a.id, { salt: acc.salt || Auth.salt(), cloud: { uid: r.uid, base: 0, method: o.method, mobile: o.mobile || "", gmail: o.gmail || "", refresh: r.refresh, picture: r.picture || "" } });
      const now = Auth.account(a.id);
      if (o.pin) Auth.update(a.id, { cloud: { ...now.cloud, pinHash: Auth.hash(o.pin, now.salt) } });
      Auth.current = Auth.account(a.id);
      Cloud._uid = r.uid;
      Cloud.setManual(true); // data on this device counts as the teacher's own
      m.close();
      UI.toast(t("cl.attached"));
      App.render();
      Cloud.sync();
    };
    const go = async (w, isNew) => {
      const mob = Cloud.mobileOf(w.querySelector("#atMobile").value);
      const pin = w.querySelector("#atPin").value;
      const bad = (msg) => { w.querySelector("#atErr").textContent = msg; return false; };
      if (!mob) return bad(t("cl.errMobile"));
      if (!/^\d{6}$/.test(pin)) return bad(t("cl.errPin"));
      try {
        const r = isNew ? await Cloud.signUpMobile(mob, pin) : await Cloud.signInMobile(mob, pin);
        done(r, { method: "mobile", mobile: mob, pin });
      } catch (e) {
        return bad(e.code === "usedHere" ? e.message : Cloud.errText(e));
      }
      return false;
    };
    if (g) Cloud.googleButton(m.querySelector("#atG"), {
      text: "signup_with",
      onCredential: async (cred) => {
        try {
          const r = await Cloud.signInGoogle(cred);
          done(r, { method: "google", gmail: r.email });
        } catch (e) {
          m.querySelector("#atErr").textContent = e.code === "usedHere" ? e.message : Cloud.errText(e);
        }
      },
    });
  },
});
