/* OCR: read handwritten "Roll No  Marks" sheets using Tesseract.js, then let the teacher review */

const OCR = {
  workers: {},
  progressCb: null,
  image: null, // HTMLCanvasElement of the source (after rotation)
  rows: [],
  rawText: "",
  overlayUrl: "",
  detected: 0,

  async getWorker(lang) {
    if (OCR.workers[lang]) return OCR.workers[lang];
    if (typeof Tesseract === "undefined") throw new Error("Tesseract not loaded");
    const w = await Tesseract.createWorker(lang, 1, {
      logger: (m) => {
        if (m.status === "recognizing text" && OCR.progressCb) OCR.progressCb(Math.round(m.progress * 100));
      },
    });
    OCR.workers[lang] = w;
    return w;
  },

  /** Load a File into a canvas, scaled to a sensible size for OCR */
  async loadImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = url;
      });
      const maxDim = 2200, minDim = 1200;
      let scale = 1;
      const big = Math.max(img.width, img.height);
      if (big > maxDim) scale = maxDim / big;
      else if (big < minDim) scale = minDim / big;
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      OCR.image = c;
      return c;
    } finally {
      URL.revokeObjectURL(url);
    }
  },

  rotate() {
    if (OCR.image) OCR.image = OCR.rotateCanvas(OCR.image);
  },

  /** Grayscale + adaptive (Bradley) threshold – handles shadows / uneven light */
  enhance(src) {
    const w = src.width, h = src.height;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const gray = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) gray[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;

    const integral = new Float64Array(w * h);
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = 0; x < w; x++) {
        sum += gray[y * w + x];
        integral[y * w + x] = sum + (y > 0 ? integral[(y - 1) * w + x] : 0);
      }
    }
    const s = Math.max(16, Math.round(w / 16)), half = s >> 1, T = 0.15;
    for (let y = 0; y < h; y++) {
      const y1 = Math.max(0, y - half), y2 = Math.min(h - 1, y + half);
      for (let x = 0; x < w; x++) {
        const x1 = Math.max(0, x - half), x2 = Math.min(w - 1, x + half);
        const count = (x2 - x1 + 1) * (y2 - y1 + 1);
        const A = y1 > 0 && x1 > 0 ? integral[(y1 - 1) * w + (x1 - 1)] : 0;
        const B = y1 > 0 ? integral[(y1 - 1) * w + x2] : 0;
        const C = x1 > 0 ? integral[y2 * w + (x1 - 1)] : 0;
        const sum = integral[y2 * w + x2] - B - C + A;
        const v = gray[y * w + x] * count <= sum * (1 - T) ? 0 : 255;
        const k = (y * w + x) * 4;
        d[k] = d[k + 1] = d[k + 2] = v;
        d[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  },

  async recognize({ script, enhance, onProgress }) {
    const lang = script === "mr" ? "mar" : "eng";
    OCR.progressCb = onProgress;
    const worker = await OCR.getWorker(lang);
    await worker.setParameters({
      tessedit_char_whitelist: script === "mr" ? "०१२३४५६७८९0123456789ABab./- " : "0123456789ABab./- ",
      tessedit_pageseg_mode: "6", // uniform block of text
      preserve_interword_spaces: "1",
    });
    const input = enhance ? OCR.enhance(OCR.image) : OCR.image;
    const { data } = await worker.recognize(input, {}, { text: true, blocks: true });
    OCR.rawText = data.text || "";
    return OCR.parse(extractLines(data));
  },

  /** Handwritten table reader (English digits). Tries all 4 turns of the photo and keeps the best. */
  async recognizeTable({ subjects, autoRotate, onProgress }) {
    let turned = 0;
    if (autoRotate) {
      const scores = [];
      let probe = OCR.scaled(OCR.image, 1100);
      for (let r = 0; r < 4; r++) {
        const res = await TableOCR.read(probe, { subjects, onProgress: (p) => onProgress(Math.round((r * 100 + p) / 8)) });
        // a page is "upright" when many roll numbers were read directly and sit next to roll±1
        const rolls = new Set(res.rows.filter((x) => !x.corrected && x.roll !== "").map((x) => +x.roll));
        const good = [...rolls].filter((r) => rolls.has(r - 1) || rolls.has(r + 1)).length;
        const conf = res.items.length ? res.items.reduce((a, b) => a + b.conf, 0) / res.items.length : 0;
        scores.push(good * 2 + res.rows.length * 0.2 + conf / 10);
        probe = OCR.rotateCanvas(probe);
      }
      turned = scores.indexOf(Math.max(...scores));
      for (let r = 0; r < turned; r++) OCR.rotate();
    }
    const res = await TableOCR.read(OCR.image, { subjects, onProgress: (p) => onProgress(autoRotate ? 50 + Math.round(p / 2) : p) });
    OCR.overlayUrl = TableOCR.overlay(OCR.image, res).toDataURL("image/jpeg", 0.75);
    OCR.rawText = "";
    OCR.detected = res.rows.length;
    const rows = res.rows
      .filter((r) => r.roll !== "")
      .sort((a, b) => a.roll - b.roll)
      .map((r) => ({ roll: String(r.roll), rollConf: r.rollConf, corrected: !!r.corrected, values: r.values, conf: r.conf, include: true }));
    return { rows, turned };
  },

  scaled(src, maxDim) {
    const s = Math.min(1, maxDim / Math.max(src.width, src.height));
    const c = document.createElement("canvas");
    c.width = Math.round(src.width * s); c.height = Math.round(src.height * s);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return c;
  },

  rotateCanvas(src) {
    const c = document.createElement("canvas");
    c.width = src.height; c.height = src.width;
    const ctx = c.getContext("2d");
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  },

  /**
   * Parse OCR lines into rows: { roll, values: [..], conf: [..], rollConf }
   * Each line: first number = roll no, following numbers / AB = marks columns.
   */
  parse(lines) {
    const out = [];
    for (const line of lines) {
      const tokens = [];
      for (const w of line.words) {
        for (const tok of splitTokens(w.text)) tokens.push({ text: tok, conf: w.confidence });
      }
      const vals = tokens.map((tk) => ({ v: cleanToken(tk.text), conf: tk.conf })).filter((x) => x.v !== null);
      if (vals.length < 2) continue;
      const first = vals[0];
      if (first.v === "AB") continue;
      out.push({
        roll: String(first.v),
        rollConf: first.conf,
        values: vals.slice(1).map((x) => x.v),
        conf: vals.slice(1).map((x) => x.conf),
        include: true,
      });
    }
    return out;
  },
};

function extractLines(data) {
  if (Array.isArray(data.lines) && data.lines.length) return data.lines.map(normLine);
  const lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) lines.push(normLine(l));
  if (lines.length) return lines;
  // fallback: plain text, overall confidence
  return String(data.text || "")
    .split(/\r?\n/)
    .map((tx) => ({ words: tx.split(/\s+/).filter(Boolean).map((w) => ({ text: w, confidence: data.confidence ?? 50 })) }));
}
function normLine(l) {
  const words = (l.words && l.words.length ? l.words : String(l.text || "").split(/\s+/).filter(Boolean).map((w) => ({ text: w, confidence: l.confidence })))
    .map((w) => ({ text: w.text, confidence: w.confidence ?? l.confidence ?? 50 }));
  return { words };
}

/** Split a word into separate tokens on separators (keeps decimals) */
function splitTokens(text) {
  let s = fromMarathiDigits(String(text));
  // "45/50" -> keep the obtained marks only
  s = s.replace(/(\d+(?:\.\d+)?)\s*\/\s*\d+/g, "$1");
  return s.split(/[\s,;:|=()\[\]{}\-_/]+/).filter(Boolean);
}

/** Turn a raw OCR token into a number, "AB", or null (ignore) */
function cleanToken(tok) {
  let s = String(tok).trim();
  if (!s) return null;
  if (/^(ab|abs|a|a8|a6)$/i.test(s)) return "AB";
  // fix common handwriting misreads only when the token is mostly digits
  const digits = (s.match(/\d/g) || []).length;
  if (digits >= Math.ceil(s.replace(/\./g, "").length / 2)) {
    s = s.replace(/[OoDQ]/g, "0").replace(/[lI|i!\]]/g, "1").replace(/[Zz]/g, "2").replace(/[Ss]/g, "5").replace(/[G]/g, "6").replace(/[B]/g, "8").replace(/[gq]/g, "9").replace(/[T]/g, "7").replace(/[b]/g, "6");
  }
  s = s.replace(/\.+$/, "").replace(/^\.+/, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}

/* ---------------- OCR view ---------------- */

const OCR_COLORS = ["#dc2626", "#2563eb", "#16a34a", "#9333ea", "#ea580c"];

function renderOcrView(cls) {
  const ui = App.ui;
  if (!cls.terms.some((tm) => tm.id === ui.ocrTerm)) ui.ocrTerm = cls.terms[0].id;
  const allCols = columnsOf(cls, { termId: ui.ocrTerm, subjectIds: mySubjectsOf(cls).map((x) => x.id) });
  if (!ui.ocrCols || !ui.ocrCols.length || !ui.ocrCols.every((id) => allCols.some((c) => c.id === id))) {
    ui.ocrCols = allCols.slice(0, Math.min(2, allCols.length)).map((c) => c.id);
  }
  ui.ocrScript = ui.ocrScript || "en";
  if (ui.ocrEnhance === undefined) ui.ocrEnhance = true;
  if (ui.ocrAutoRotate === undefined) ui.ocrAutoRotate = true;
  const table = ui.ocrScript === "en";

  const subjOptions = (sel) => allCols.map((c) => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${esc(c.short)} (${fmt(c.max)})</option>`).join("");
  const colNames = ui.ocrCols.map((id) => getColumn(cls, id)?.short || "");
  const pic = [t("ocr.legendRoll"), ...colNames];
  const layoutPic = [0, 1].map(() => pic.map((n, i) => `<span style="border-color:${OCR_COLORS[i % 5]};color:${OCR_COLORS[i % 5]}">${esc(n)}</span>`).join("")).join("") + "<span style='border-color:#cbd5e1'>…</span>";

  return `
  <div class="page-head">
    <h2>${esc(t("ocr.title"))}</h2>
    <button class="btn btn-ghost" id="ocrHelp">❓ ${esc(t("help"))}</button>
  </div>
  <div class="ocr-grid">
    <section class="card">
      <p class="muted">${esc(t("ocr.help"))}</p>

      <div class="form-row">
        <label>① ${esc(t("ocr.script"))}</label>
        <div class="seg">
          <button data-script="en" class="${table ? "active" : ""}">${esc(t("ocr.english"))}</button>
          <button data-script="mr" class="${!table ? "active" : ""}">${esc(t("ocr.marathi"))}</button>
        </div>
        ${!table ? `<p class="muted small">${esc(t("ocr.marathiNote"))}</p>` : ""}
      </div>

      <div class="form-row">
        <label>${esc(t("entry.chooseTerm"))}</label>
        <div class="seg">${cls.terms.map((tm) => `<button data-oterm="${tm.id}" class="${tm.id === ui.ocrTerm ? "active" : ""}">${esc(tm.name)}</button>`).join("")}</div>
      </div>
      <div class="form-row">
        <label>② ${esc(t("ocr.columns"))}</label>
        <div id="ocrCols" class="ocr-cols">
          ${ui.ocrCols.map((id, i) => `
            <div class="ocr-col"><span class="pill" style="color:${OCR_COLORS[(i + 1) % 5]}">${i + 1}</span>
              <select data-col="${i}">${subjOptions(id)}</select>
              ${ui.ocrCols.length > 1 ? `<button class="icon-btn" data-remove-col="${i}" aria-label="remove">✕</button>` : ""}
            </div>`).join("")}
          ${ui.ocrCols.length < allCols.length ? `<button class="btn btn-ghost btn-sm" id="ocrAddCol">+ ${esc(t("subject"))}</button>` : ""}
        </div>
        ${table ? `<div class="layout-pic">${layoutPic}</div><p class="muted small">${esc(t("ocr.layoutHelp"))}</p>` : ""}
      </div>

      <label class="btn btn-primary btn-block btn-lg file-btn">
        ③ 📷 ${esc(t("ocr.choose"))}
        <input type="file" id="ocrFile" accept="image/*" hidden />
      </label>
      <div class="note">💡 ${esc(t("ocr.tips"))}</div>

      ${!table ? `<label class="check"><input type="checkbox" id="ocrEnhance" ${ui.ocrEnhance ? "checked" : ""}/> ${esc(t("ocr.enhance"))}</label>` : ""}

      <div class="ocr-preview-wrap ${OCR.image ? "" : "hidden"}">
        <div class="ocr-preview" id="ocrPreview"></div>
        <div class="row gap">
          <button class="btn btn-ghost" id="ocrRotate">⟳ ${esc(t("ocr.rotate"))}</button>
          <button class="btn btn-primary btn-lg grow" id="ocrRead">④ 🔍 ${esc(t("ocr.read"))}</button>
        </div>
        <div class="progress hidden" id="ocrProgress"><div class="bar"></div><span></span></div>
      </div>
    </section>

    <section class="card" id="ocrResults">${renderOcrResults(cls)}</section>
  </div>`;
}

function renderOcrResults(cls) {
  if (!OCR.rows.length) {
    return OCR.rawText || OCR.overlayUrl
      ? `<div class="empty">⚠️ ${esc(t("ocr.nothing"))}</div>${OCR.overlayUrl ? `<img class="ocr-overlay" src="${OCR.overlayUrl}" alt=""/>` : ""}${OCR.rawText ? `<details><summary>${esc(t("ocr.rawText"))}</summary><pre class="raw">${esc(OCR.rawText)}</pre></details>` : ""}`
      : `<div class="empty big">📄<br/>${esc(t("ocr.help"))}</div>`;
  }
  const cols = App.ui.ocrCols.map((id) => getColumn(cls, id)).filter(Boolean);
  const byRoll = new Map(cls.students.map((s) => [String(s.roll), s]));
  const nCheck = OCR.rows.reduce((n, r) => n + (r.corrected || r.rollConf < 60 ? 1 : 0) + r.conf.filter((c) => c < 60).length, 0);
  return `
    <h3>⑤ ${esc(t("ocr.review"))}</h3>
    <div class="ok-banner">✅ ${esc(t("ocr.detected", { r: fmt(OCR.rows.length) }))}${nCheck ? ` · ⚠️ ${fmt(nCheck)} ${esc(t("ocr.lowConf"))}` : ""}</div>
    ${OCR.overlayUrl ? `<details open><summary>${esc(t("ocr.checkPhoto"))}</summary>
      <div class="ocr-legend">${[t("ocr.legendRoll"), ...cols.map((s) => s.name)].map((n, i) => `<span><i style="border-color:${OCR_COLORS[i % 5]}"></i>${esc(n)}</span>`).join("")}</div>
      <img class="ocr-overlay" src="${OCR.overlayUrl}" alt=""/></details>` : ""}
    <div class="table-wrap">
    <table class="table ocr-table">
      <thead><tr>
        <th>${esc(t("ocr.include"))}</th><th>${esc(t("rollNo"))}</th><th>${esc(t("ocr.matched"))}</th>
        ${cols.map((s) => `<th>${esc(s.name)} <small>/${s.max}</small></th>`).join("")}
      </tr></thead>
      <tbody>
      ${OCR.rows.map((r, i) => {
        const st = byRoll.get(String(r.roll));
        const rollTip = r.corrected ? t("ocr.corrected") : r.rollConf < 60 ? t("ocr.lowConf") : "";
        return `<tr data-i="${i}" class="${r.include ? "" : "dim"}">
          <td><input type="checkbox" data-f="include" ${r.include ? "checked" : ""}/></td>
          <td><input class="cell-input ${rollTip ? "low" : ""}" data-f="roll" value="${esc(r.roll)}" title="${esc(rollTip)}" inputmode="numeric"/></td>
          <td class="left ${st ? "" : "warn-text"}">${st ? esc(stName(st)) : "⚠ " + esc(t("ocr.notFound"))}</td>
          ${cols.map((s, ci) => {
            const v = r.values[ci] ?? "";
            const conf = r.conf[ci] ?? 100;
            const over = typeof v === "number" && v > s.max;
            return `<td><input class="cell-input ${over ? "bad" : conf < 60 && v !== "" ? "low" : ""}" data-f="v" data-ci="${ci}" value="${esc(v)}" inputmode="decimal" title="${over ? esc(t("overMax")) : conf < 60 ? esc(t("ocr.lowConf")) : ""}"/></td>`;
          }).join("")}
        </tr>`;
      }).join("")}
      </tbody>
    </table>
    </div>
    <div class="legend"><span class="sw low"></span>${esc(t("ocr.lowConf"))} <span class="sw bad"></span>${esc(t("overMax"))}</div>
    <div class="row gap wrap">
      <button class="btn btn-ghost" id="ocrAddRow">+ ${esc(t("ocr.addRow"))}</button>
      <button class="btn btn-success btn-lg grow" id="ocrApply">⑥ ✔ ${esc(t("ocr.apply"))}</button>
    </div>
    ${OCR.rawText ? `<details><summary>${esc(t("ocr.rawText"))}</summary><pre class="raw">${esc(OCR.rawText)}</pre></details>` : ""}`;
}

function bindOcrView(root, cls) {
  const ui = App.ui;
  const showPreview = () => {
    const box = root.querySelector("#ocrPreview");
    if (box && OCR.image) {
      box.innerHTML = "";
      const img = document.createElement("img");
      img.src = OCR.scaled(OCR.image, 900).toDataURL("image/jpeg", 0.8);
      box.appendChild(img);
    }
  };
  showPreview();

  root.querySelector("#ocrHelp").addEventListener("click", openHelp);
  root.querySelector("#ocrFile").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    await OCR.loadImage(f);
    OCR.rows = [];
    OCR.rawText = "";
    OCR.overlayUrl = "";
    App.render();
    setTimeout(() => document.getElementById("ocrRead")?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
  });
  root.querySelectorAll("[data-script]").forEach((b) => b.addEventListener("click", () => { ui.ocrScript = b.dataset.script; App.render(); }));
  root.querySelectorAll("[data-oterm]").forEach((b) => b.addEventListener("click", () => {
    const tid = b.dataset.oterm;
    ui.ocrCols = ui.ocrCols.map((id) => id.replace(/^[^:]+:/, tid + ":"));
    ui.ocrTerm = tid;
    App.render();
  }));
  root.querySelectorAll("#ocrCols select").forEach((s) => s.addEventListener("change", () => { ui.ocrCols[+s.dataset.col] = s.value; App.render(); }));
  root.querySelectorAll("[data-remove-col]").forEach((b) => b.addEventListener("click", () => { ui.ocrCols.splice(+b.dataset.removeCol, 1); App.render(); }));
  root.querySelector("#ocrAddCol")?.addEventListener("click", () => {
    const next = columnsOf(cls, { termId: ui.ocrTerm, subjectIds: mySubjectsOf(cls).map((x) => x.id) }).find((c) => !ui.ocrCols.includes(c.id));
    if (next) ui.ocrCols.push(next.id);
    App.render();
  });
  root.querySelector("#ocrEnhance")?.addEventListener("change", (e) => { ui.ocrEnhance = e.target.checked; });
  root.querySelector("#ocrRotate")?.addEventListener("click", () => { OCR.rotate(); showPreview(); });

  root.querySelector("#ocrRead")?.addEventListener("click", async (e) => {
    if (!ui.ocrCols.length) return UI.toast(t("ocr.pickSubject"), "err");
    const btn = e.currentTarget;
    const prog = root.querySelector("#ocrProgress");
    const bar = prog.querySelector(".bar"), label = prog.querySelector("span");
    btn.disabled = true;
    prog.classList.remove("hidden");
    bar.style.width = "0%";
    label.textContent = t("ocr.loading");
    const onProgress = (p) => { bar.style.width = p + "%"; label.textContent = t("ocr.reading", { p }); };
    try {
      if (ui.ocrScript === "en") {
        const { rows, turned } = await OCR.recognizeTable({ subjects: ui.ocrCols.length, autoRotate: ui.ocrAutoRotate, onProgress });
        OCR.rows = rows;
        if (turned) { showPreview(); UI.toast(t("ocr.autoRotated")); }
      } else {
        OCR.overlayUrl = "";
        OCR.rows = await OCR.recognize({ script: ui.ocrScript, enhance: ui.ocrEnhance, onProgress });
      }
      root.querySelector("#ocrResults").innerHTML = renderOcrResults(cls);
      bindOcrResults(root, cls);
      root.querySelector("#ocrResults").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      console.error(err);
      UI.toast(t("ocr.failed"), "err");
    } finally {
      btn.disabled = false;
      prog.classList.add("hidden");
    }
  });

  bindOcrResults(root, cls);
}

function bindOcrResults(root, cls) {
  const box = root.querySelector("#ocrResults");
  box.querySelectorAll("tr[data-i]").forEach((tr) => {
    const r = OCR.rows[+tr.dataset.i];
    tr.querySelectorAll("input").forEach((inp) => {
      inp.addEventListener("change", () => {
        if (inp.dataset.f === "include") { r.include = inp.checked; tr.classList.toggle("dim", !r.include); return; }
        if (inp.dataset.f === "roll") { r.roll = fromMarathiDigits(inp.value.trim()); r.rollConf = 100; r.corrected = false; }
        if (inp.dataset.f === "v") {
          const v = parseMark(inp.value);
          r.values[+inp.dataset.ci] = v === null ? inp.value : v;
          r.conf[+inp.dataset.ci] = 100;
        }
        box.innerHTML = renderOcrResults(cls);
        bindOcrResults(root, cls);
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const all = [...box.querySelectorAll("input.cell-input")];
          const idx = all.indexOf(inp);
          inp.dispatchEvent(new Event("change"));
          setTimeout(() => box.querySelectorAll("input.cell-input")[idx + 1]?.focus(), 0);
        }
      });
    });
  });
  box.querySelector("#ocrAddRow")?.addEventListener("click", () => {
    OCR.rows.push({ roll: "", rollConf: 100, values: [], conf: [], include: true });
    box.innerHTML = renderOcrResults(cls);
    bindOcrResults(root, cls);
  });
  box.querySelector("#ocrApply")?.addEventListener("click", () => {
    const cols = App.ui.ocrCols;
    const byRoll = new Map(cls.students.map((s) => [String(s.roll), s]));
    App.pushUndo(cls);
    let n = 0;
    for (const r of OCR.rows) {
      if (!r.include) continue;
      const st = byRoll.get(String(r.roll));
      if (!st) continue;
      let any = false;
      cols.forEach((sid, ci) => {
        const v = parseMark(r.values[ci]);
        if (v === null || v === "") return;
        cls.marks[st.id] = cls.marks[st.id] || {};
        cls.marks[st.id][sid] = v;
        any = true;
      });
      if (any) n++;
    }
    App.save();
    UI.toast(t("ocr.applied", { n }));
    OCR.rows = [];
    OCR.rawText = "";
    OCR.overlayUrl = "";
    location.hash = "#marks";
  });
}
