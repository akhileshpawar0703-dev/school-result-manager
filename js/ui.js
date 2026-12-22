/* Small UI helpers: escaping, modals, toasts, downloads, formatting */

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Format number for display; uses Marathi digits if enabled */
function fmt(n, { digits } = {}) {
  if (n === "" || n === null || n === undefined) return "";
  let s = typeof n === "number" && digits !== undefined ? n.toFixed(digits) : String(n);
  if (typeof n === "number" && digits === undefined && !Number.isInteger(n)) s = String(Math.round(n * 100) / 100);
  return typeof App !== "undefined" && App.state?.settings.marathiDigits ? toMarathiDigits(s) : s;
}

function statusLabel(status) {
  return t(status === "pass" ? "pass" : status === "fail" ? "fail" : "incomplete");
}

const UI = {
  /** Small message at the bottom. action: {label, onClick} adds a button (e.g. Undo). */
  toast(msg, type = "ok", action) {
    const root = document.getElementById("toastRoot");
    const d = document.createElement("div");
    d.className = `toast toast-${type}`;
    d.textContent = msg;
    if (action) {
      const b = document.createElement("button");
      b.className = "toast-btn";
      b.textContent = action.label;
      b.addEventListener("click", () => { action.onClick(); d.remove(); });
      d.appendChild(b);
    }
    root.appendChild(d);
    setTimeout(() => d.classList.add("show"), 10);
    setTimeout(() => {
      d.classList.remove("show");
      setTimeout(() => d.remove(), 300);
    }, action ? 8000 : 2800);
  },

  /** Read text aloud (helps teachers who prefer listening) */
  speak(text) {
    if (!("speechSynthesis" in window)) return UI.toast("🔇", "err");
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const lang = currentLang() === "mr" ? "mr-IN" : "en-IN";
    const voices = speechSynthesis.getVoices();
    u.voice = voices.find((v) => v.lang === lang) || voices.find((v) => v.lang.startsWith(lang.slice(0, 2))) || (lang === "mr-IN" ? voices.find((v) => v.lang === "hi-IN") : null) || null;
    u.lang = u.voice ? u.voice.lang : lang;
    u.rate = 0.9;
    speechSynthesis.speak(u);
  },

  /** Open a modal. body: HTML string. Returns the modal element. */
  modal({ title, body, actions = [], wide = false, onOpen }) {
    const root = document.getElementById("modalRoot");
    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.innerHTML = `
      <div class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="${esc(t("close"))}">✕</button></div>
        <div class="modal-body">${body}</div>
        <div class="modal-foot"></div>
      </div>`;
    const foot = wrap.querySelector(".modal-foot");
    const close = () => wrap.remove();
    actions.forEach((a) => {
      const b = document.createElement("button");
      b.className = `btn ${a.cls || ""}`;
      b.textContent = a.label;
      b.addEventListener("click", async () => {
        if (a.onClick) {
          const keepOpen = await a.onClick(wrap);
          if (keepOpen === false) return;
        }
        close();
      });
      foot.appendChild(b);
    });
    wrap.querySelector("[data-close]").addEventListener("click", close);
    wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    root.appendChild(wrap);
    const first = wrap.querySelector("input, select, textarea");
    if (first) setTimeout(() => first.focus(), 30);
    if (onOpen) onOpen(wrap);
    wrap.close = close;
    return wrap;
  },

  confirm(message, onYes, { danger = true } = {}) {
    UI.modal({
      title: t("delete"),
      body: `<p>${esc(message)}</p>`,
      actions: [
        { label: t("cancel"), cls: "btn-ghost" },
        { label: t("yes"), cls: danger ? "btn-danger" : "btn-primary", onClick: onYes },
      ],
    });
  },

  download(filename, content, mime = "text/plain") {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  },

  /** Send a file to another teacher: asks how (WhatsApp / other app, e-mail, save) – js/send.js.
      payload: the class list / marks inside the file, so a teacher using the app online gets it straight in the app */
  async shareFile(filename, blob, text = "", payload = null) {
    if (typeof Send !== "undefined") return Send.choose(filename, blob, text, payload);
    if (typeof Native !== "undefined" && Native.isApp()) return Native.saveAndShare(filename, blob);
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], title: filename, text });
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
    UI.download(filename, blob);
    UI.toast(t("share.downloaded"));
  },

  pickFile(accept, cb) {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = accept;
    inp.addEventListener("change", () => inp.files[0] && cb(inp.files[0]));
    inp.click();
  },
};

/** Generic table sort helper — keeps state per table key */
const SortState = {};
function sortRows(key, rows, getters) {
  const st = SortState[key];
  if (!st) return rows;
  const g = getters[st.col];
  if (!g) return rows;
  return [...rows].sort((a, b) => {
    const va = g(a), vb = g(b);
    let r;
    if (typeof va === "number" && typeof vb === "number") r = va - vb;
    else r = String(va ?? "").localeCompare(String(vb ?? ""), undefined, { numeric: true });
    return st.dir * r;
  });
}
function toggleSort(key, col) {
  const st = SortState[key];
  if (st && st.col === col) st.dir = -st.dir;
  else SortState[key] = { col, dir: 1 };
}
function sortIndicator(key, col) {
  const st = SortState[key];
  if (!st || st.col !== col) return "";
  return st.dir === 1 ? " ▲" : " ▼";
}
