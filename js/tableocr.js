/* Handwritten marks-table reader.
 * 1. clean the photo (black & white, remove ruled / drawn lines)
 * 2. find each handwritten digit, group digits into numbers
 * 3. read digits with a small neural network (models/digits-model.json, trained on handwritten digits)
 * 4. work out the table: columns repeat as  Roll | Subject 1 | Subject 2 ...  across the page
 *    (e.g. Roll | History | Geography | Roll | History | Geography ...)
 * 5. fix roll numbers using their sequence (1, 2, 3 ...) and flag anything uncertain
 */

const DigitNet = {
  P: null,
  nets: [],
  /** Two independently trained networks; their answers are averaged */
  async load() {
    if (DigitNet.nets.length) return;
    for (const f of ["models/digits-model.json", "models/digits-model-b.json"]) {
      const res = await fetch(f);
      if (!res.ok) throw new Error("Digit model not found");
      DigitNet.nets.push(DigitNet.decode(await res.json()));
    }
  },

  predict(img) {
    const out = new Array(10).fill(0);
    for (const P of DigitNet.nets) {
      DigitNet.P = P;
      const p = DigitNet.predictOne(img);
      for (let i = 0; i < 10; i++) out[i] += p[i] / DigitNet.nets.length;
    }
    return out;
  },

  decode(raw) {
    const P = {};
    for (const [k, v] of Object.entries(raw)) {
      const bin = atob(v.data);
      const arr = new Float32Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        let b = bin.charCodeAt(i);
        if (b > 127) b -= 256;
        arr[i] = b * v.scale;
      }
      P[k] = { shape: v.shape, w: arr };
    }
    return P;
  },

  /** img: Float32Array(784) 0..1 (ink = 1). Returns probabilities[10]. */
  predictOne(img) {
    const P = DigitNet.P;
    const conv = (input, C, H, W, wt, b, OC) => {
      const out = new Float32Array(OC * H * W);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const acc = new Float32Array(OC);
          for (let o = 0; o < OC; o++) acc[o] = b[o];
          for (let c = 0; c < C; c++)
            for (let ky = 0; ky < 3; ky++) {
              const yy = y + ky - 1;
              if (yy < 0 || yy >= H) continue;
              for (let kx = 0; kx < 3; kx++) {
                const xx = x + kx - 1;
                if (xx < 0 || xx >= W) continue;
                const v = input[c * H * W + yy * W + xx];
                if (v === 0) continue;
                const row = (c * 9 + ky * 3 + kx) * OC;
                for (let o = 0; o < OC; o++) acc[o] += v * wt[row + o];
              }
            }
          for (let o = 0; o < OC; o++) out[o * H * W + y * W + x] = acc[o] > 0 ? acc[o] : 0; // ReLU
        }
      return out;
    };
    const pool = (input, C, H, W) => {
      const h = H >> 1, w = W >> 1, out = new Float32Array(C * h * w);
      for (let c = 0; c < C; c++)
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = c * H * W + 2 * y * W + 2 * x;
            out[c * h * w + y * w + x] = Math.max(input[i], input[i + 1], input[i + W], input[i + W + 1]);
          }
      return out;
    };
    const dense = (input, wt, b, n, relu) => {
      const out = new Float32Array(n);
      for (let o = 0; o < n; o++) out[o] = b[o];
      for (let i = 0; i < input.length; i++) {
        const v = input[i];
        if (v === 0) continue;
        const row = i * n;
        for (let o = 0; o < n; o++) out[o] += v * wt[row + o];
      }
      if (relu) for (let o = 0; o < n; o++) if (out[o] < 0) out[o] = 0;
      return out;
    };
    let a = conv(img, 1, 28, 28, P.c1w.w, P.c1b.w, 16);
    a = pool(a, 16, 28, 28);
    a = conv(a, 16, 14, 14, P.c2w.w, P.c2b.w, 32);
    a = pool(a, 32, 14, 14);
    a = dense(a, P.f1w.w, P.f1b.w, 64, true);
    a = dense(a, P.f2w.w, P.f2b.w, 10, false);
    const m = Math.max(...a);
    let s = 0;
    const p = Array.from(a, (v) => { const e = Math.exp(v - m); s += e; return e; });
    return p.map((v) => v / s);
  },
};

const TableOCR = {
  /** Gray (0..255) array from canvas */
  gray(canvas) {
    const { width: w, height: h } = canvas;
    const d = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const g = new Uint8ClampedArray(w * h);
    // darkest colour channel: makes red and blue pen ink equally dark on white paper
    // and coloured ink (saturated) darker than greyish paper
    for (let i = 0, j = 0; j < g.length; i += 4, j++) {
      const mn = Math.min(d[i], d[i + 1], d[i + 2]), mx = Math.max(d[i], d[i + 1], d[i + 2]);
      g[j] = Math.max(0, mn - 0.6 * (mx - mn));
    }
    return g;
  },

  /** Adaptive threshold (Bradley). Returns Uint8Array mask: 1 = ink */
  binarize(g, w, h, T = 0.18) {
    const integ = new Float64Array(w * h);
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = 0; x < w; x++) {
        sum += g[y * w + x];
        integ[y * w + x] = sum + (y ? integ[(y - 1) * w + x] : 0);
      }
    }
    const half = Math.max(8, Math.round(w / 30));
    const m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y1 = Math.max(0, y - half), y2 = Math.min(h - 1, y + half);
      for (let x = 0; x < w; x++) {
        const x1 = Math.max(0, x - half), x2 = Math.min(w - 1, x + half);
        const cnt = (x2 - x1 + 1) * (y2 - y1 + 1);
        const A = y1 && x1 ? integ[(y1 - 1) * w + x1 - 1] : 0, B = y1 ? integ[(y1 - 1) * w + x2] : 0, C = x1 ? integ[y2 * w + x1 - 1] : 0;
        const sum = integ[y2 * w + x2] - B - C + A;
        m[y * w + x] = g[y * w + x] * cnt <= sum * (1 - T) ? 1 : 0;
      }
    }
    return m;
  },

  /** Connected components (8-connected). Returns [{x0,y0,x1,y1,n,pix:[idx]}] */
  components(m, w, h, keepPixels = true) {
    const label = new Int32Array(w * h);
    const comps = [];
    const stack = new Int32Array(w * h);
    let id = 0;
    for (let i = 0; i < m.length; i++) {
      if (!m[i] || label[i]) continue;
      id++;
      let sp = 0;
      stack[sp++] = i;
      label[i] = id;
      const c = { x0: w, y0: h, x1: 0, y1: 0, n: 0, pix: keepPixels ? [] : null };
      while (sp) {
        const p = stack[--sp];
        const x = p % w, y = (p / w) | 0;
        c.n++;
        if (keepPixels) c.pix.push(p);
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            const q = yy * w + xx;
            if (m[q] && !label[q]) { label[q] = id; stack[sp++] = q; }
          }
        }
      }
      comps.push(c);
    }
    return comps;
  },

  /** Typical handwritten digit height, from blob sizes */
  digitHeight(comps, w, h) {
    const hs = comps
      .filter((c) => c.n > 25)
      .map((c) => ({ h: c.y1 - c.y0 + 1, w: c.x1 - c.x0 + 1 }))
      .filter((c) => c.h > h / 150 && c.h < h / 8 && c.w < w / 8 && c.h > c.w * 0.5)
      .map((c) => c.h)
      .sort((a, b) => a - b);
    return hs.length ? hs[Math.floor(hs.length * 0.6)] : Math.round(h / 40);
  },

  /** Remove long straight-ish lines (allowing 1px drift per step). Returns {mask, lineH} */
  removeLines(m, w, h, L) {
    const out = m.slice();
    const lineH = new Uint8Array(w * h);
    // horizontal: longest path through each pixel moving left->right with dy in {-1,0,1}
    const fw = new Uint16Array(w * h), bw = new Uint16Array(w * h);
    for (let x = 0; x < w; x++)
      for (let y = 0; y < h; y++) {
        const i = y * w + x;
        if (!m[i]) continue;
        let best = 0;
        if (x) for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy >= 0 && yy < h) best = Math.max(best, fw[yy * w + x - 1]); }
        fw[i] = best + 1;
      }
    for (let x = w - 1; x >= 0; x--)
      for (let y = 0; y < h; y++) {
        const i = y * w + x;
        if (!m[i]) continue;
        let best = 0;
        if (x < w - 1) for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy >= 0 && yy < h) best = Math.max(best, bw[yy * w + x + 1]); }
        bw[i] = best + 1;
        if (fw[i] + bw[i] - 1 >= L) { out[i] = 0; lineH[i] = 1; }
      }
    // vertical: run on the original mask (hand-drawn column lines cross the ruled rows),
    // with a longer minimum length so a stack of "1"s touching the row lines is not taken as a line
    const m2 = m;
    const fv = new Uint16Array(w * h), bv = new Uint16Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!m2[i]) continue;
        let best = 0;
        if (y) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) best = Math.max(best, fv[(y - 1) * w + xx]); }
        fv[i] = best + 1;
      }
    for (let y = h - 1; y >= 0; y--)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!m2[i]) continue;
        let best = 0;
        if (y < h - 1) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) best = Math.max(best, bv[(y + 1) * w + xx]); }
        bv[i] = best + 1;
        if (fv[i] + bv[i] - 1 >= L * 1.6) out[i] = 0;
      }
    return { mask: out, lineH };
  },

  /** Estimate page tilt from the horizontal ruled lines (degrees) */
  skew(lineH, w, h) {
    let best = 0, bestScore = -1;
    const pts = [];
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 4) if (lineH[y * w + x]) pts.push(x, y);
    if (pts.length < 50) return 0;
    for (let a = -6; a <= 6; a += 0.25) {
      const t = Math.tan((a * Math.PI) / 180);
      const hist = new Float32Array(h + 2 * w);
      for (let i = 0; i < pts.length; i += 2) {
        const yy = Math.round(pts[i + 1] - pts[i] * t + w);
        hist[yy]++;
      }
      let s = 0;
      for (const v of hist) s += v * v;
      if (s > bestScore) { bestScore = s; best = a; }
    }
    return best;
  },

  /** y positions (deskewed) of the printed row lines; null if the page has no clear ruled lines */
  ruledLines(lineH, w, h, angle, dh) {
    const t = Math.tan((angle * Math.PI) / 180);
    const hist = new Float32Array(h + w);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) if (lineH[y * w + x]) { const yy = Math.round(y - x * t + w * 0.5); if (yy >= 0 && yy < hist.length) hist[yy]++; }
    // smooth & find peaks
    const sm = new Float32Array(hist.length);
    for (let i = 2; i < hist.length - 2; i++) sm[i] = (hist[i - 2] + hist[i - 1] + hist[i] + hist[i + 1] + hist[i + 2]) / 5;
    const thr = (w / 2) * 0.25;
    let peaks = [];
    for (let i = 1; i < sm.length - 1; i++) if (sm[i] > thr && sm[i] >= sm[i - 1] && sm[i] > sm[i + 1]) peaks.push(i - w * 0.5);
    // merge peaks closer than half a digit
    const merged = [];
    for (const p of peaks) { if (merged.length && p - merged[merged.length - 1] < dh * 0.5) continue; merged.push(p); }
    if (merged.length < 6) return null;
    const gaps = merged.slice(1).map((p, i) => p - merged[i]).sort((a, b) => a - b);
    const med = gaps[Math.floor(gaps.length / 2)];
    if (med < dh * 0.9 || med > dh * 3.5) return null;
    return merged;
  },

  /** Turn ink blobs into digit boxes */
  digits(comps, dh) {
    let ds = comps
      .map((c) => ({ ...c, bw: c.x1 - c.x0 + 1, bh: c.y1 - c.y0 + 1 }))
      .filter((c) => c.n > dh * 0.6 && c.bh < dh * 2.4 && c.bw < dh * 2.6 && !(c.bh < dh * 0.3));
    // merge pieces of one digit (e.g. a digit cut by a removed line, or "4"/"5" written in two strokes)
    let merged = true;
    while (merged) {
      merged = false;
      outer: for (let i = 0; i < ds.length; i++)
        for (let j = i + 1; j < ds.length; j++) {
          const a = ds[i], b = ds[j];
          const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
          const minW = Math.min(a.bw, b.bw);
          const gapY = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
          const H = Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) + 1;
          const W = Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0) + 1;
          if (ox > minW * 0.55 && gapY < dh * 0.3 && H < dh * 1.7 && W < dh * 1.4) {
            ds[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n, pix: a.pix.concat(b.pix), bw: W, bh: H };
            ds.splice(j, 1);
            merged = true;
            break outer;
          }
        }
    }
    // final size filter: drop specks and line leftovers
    // tails of "2" / underlines / strike marks: flat pieces
    return ds.filter((c) => c.bh >= dh * 0.4 && !(c.bw > dh * 1.6 && c.bh < dh * 0.6) && !(c.bh < dh * 0.45 && c.bw > c.bh * 1.8));
  },

  /** 28x28 MNIST-style image for a digit (crop, fit in 20x20, centre of mass) */
  digitImage(c, w) {
    const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
    const crop = new Float32Array(bw * bh);
    for (const p of c.pix) crop[(((p / w) | 0) - c.y0) * bw + (p % w) - c.x0] = 1;
    const s = 20 / Math.max(bw, bh);
    const nw = Math.max(1, Math.round(bw * s)), nh = Math.max(1, Math.round(bh * s));
    // area-average downscale (anti-aliased like MNIST)
    const small = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++) {
        const sx0 = (x * bw) / nw, sx1 = ((x + 1) * bw) / nw, sy0 = (y * bh) / nh, sy1 = ((y + 1) * bh) / nh;
        let sum = 0, cnt = 0;
        for (let yy = Math.floor(sy0); yy < Math.ceil(sy1); yy++)
          for (let xx = Math.floor(sx0); xx < Math.ceil(sx1); xx++) { sum += crop[yy * bw + xx] || 0; cnt++; }
        small[y * nw + x] = cnt ? Math.min(1, (sum / cnt) * 1.3) : 0;
      }
    let mx = 0, my = 0, tot = 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { const v = small[y * nw + x]; mx += x * v; my += y * v; tot += v; }
    mx = tot ? mx / tot : nw / 2; my = tot ? my / tot : nh / 2;
    let ox = Math.round(14 - mx), oy = Math.round(14 - my);
    ox = Math.min(Math.max(ox, 0), 28 - nw); oy = Math.min(Math.max(oy, 0), 28 - nh);
    const img = new Float32Array(784);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) img[(y + oy) * 28 + x + ox] = small[y * nw + x];
    return img;
  },

  best(p) {
    let k = 0;
    for (let i = 1; i < 10; i++) if (p[i] > p[k]) k = i;
    return k;
  },

  /** Read one blob. Wide blobs are often two joined digits ("24" written in one stroke) -> try splitting. */
  classify(d, w) {
    const read = (c) => {
      const p = DigitNet.predict(TableOCR.digitImage(c, w));
      const k = TableOCR.best(p);
      return { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, v: k, p: p[k] };
    };
    const whole = read(d);
    const ratio = (d.x1 - d.x0 + 1) / (d.y1 - d.y0 + 1);
    if (ratio < 0.95) return [whole];
    const parts = TableOCR.split(d, w, 0.5, 0.25);
    if (!parts) return [whole];
    const res = parts.map(read);
    const minSplit = Math.min(...res.map((r) => r.p));
    if (ratio >= 1.35 && minSplit > 0.5) return res;
    return whole.p < 0.85 && minSplit > 0.9 && parts.thin ? res : [whole];
  },

  /** Cut a blob in two near fraction f of its width, at the column with the least ink */
  split(d, w, f = 0.5, win = 0.06) {
    const bw = d.x1 - d.x0 + 1;
    const hist = new Int32Array(bw);
    for (const p of d.pix) hist[(p % w) - d.x0]++;
    let cut = -1, bestV = Infinity;
    const c0 = Math.floor(bw * (f - win)), c1 = Math.ceil(bw * (f + win));
    for (let x = Math.max(1, c0); x <= Math.min(bw - 2, c1); x++) {
      const v = hist[x] + Math.abs(x - bw * f) * 0.05;
      if (v < bestV) { bestV = v; cut = x; }
    }
    if (cut <= 0) return null;
    const L = [], R = [];
    for (const p of d.pix) ((p % w) - d.x0 < cut ? L : R).push(p);
    if (L.length < 15 || R.length < 15) return null;
    const maxH = Math.max(...hist);
    const box = (pix) => {
      let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
      for (const p of pix) { const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { x0, y0, x1, y1, n: pix.length, pix };
    };
    const parts = [box(L), box(R)];
    const hL = parts[0].y1 - parts[0].y0 + 1, hR = parts[1].y1 - parts[1].y0 + 1;
    if (Math.min(hL, hR) < Math.max(hL, hR) * 0.6) return null; // e.g. a "2" with a long tail
    parts.thin = hist[cut] <= maxH * 0.35;
    return parts;
  },

  /** Group digits into numbers (digits side by side on the same line) */
  numbers(ds, dh) {
    ds.sort((a, b) => a.x0 - b.x0);
    const used = new Set(), nums = [];
    for (let i = 0; i < ds.length; i++) {
      if (used.has(i)) continue;
      const group = [ds[i]];
      used.add(i);
      let last = ds[i];
      for (let j = i + 1; j < ds.length && group.length < 3; j++) {
        if (used.has(j)) continue;
        const b = ds[j];
        const gap = b.x0 - last.x1;
        if (gap > dh * 0.8) { if (b.x0 - last.x1 > dh * 3) break; continue; }
        const oy = Math.min(last.y1, b.y1) - Math.max(last.y0, b.y0);
        if (oy > Math.min(last.bh, b.bh) * 0.35) {
          // a low, small piece right after a digit is the tail of a "2" (or an underline), not a digit
          if (b.y0 > last.y0 + last.bh * 0.45 && b.bh < last.bh * 0.75) { used.add(j); continue; }
          group.push(b); used.add(j); last = b;
        }
      }
      nums.push(group);
    }
    return nums;
  },

  /** Main entry. canvas: upright photo. ncols: number of subject columns after roll. */
  async read(canvas, { subjects = 1, onProgress } = {}) {
    await DigitNet.load();
    const w = canvas.width, h = canvas.height;
    const step = (p) => onProgress && onProgress(p);
    step(5);
    const g = TableOCR.gray(canvas);
    const m = TableOCR.binarize(g, w, h);
    step(15);
    const dh0 = TableOCR.digitHeight(TableOCR.components(m, w, h, false), w, h);
    const { mask, lineH } = TableOCR.removeLines(m, w, h, Math.round(dh0 * 2.2));
    step(35);
    const comps = TableOCR.components(mask, w, h, true);
    const dh = TableOCR.digitHeight(comps, w, h) || dh0;
    const ds = TableOCR.digits(comps, dh);
    step(45);
    const groups = TableOCR.numbers(ds, dh);
    const items = [];
    let done = 0;
    for (const grp of groups) {
      let txt = "", conf = 1;
      const digits = [];
      for (const d of grp) {
        for (const part of TableOCR.classify(d, w)) {
          txt += part.v;
          conf = Math.min(conf, part.p);
          digits.push(part);
        }
      }
      const x0 = Math.min(...grp.map((d) => d.x0)), x1 = Math.max(...grp.map((d) => d.x1));
      const y0 = Math.min(...grp.map((d) => d.y0)), y1 = Math.max(...grp.map((d) => d.y1));
      items.push({ value: Number(txt), text: txt, conf: Math.round(conf * 100), x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, digits });
      if (++done % 20 === 0) { step(45 + Math.round((done / groups.length) * 45)); await new Promise((r) => setTimeout(r, 0)); }
    }
    const angle = TableOCR.skew(lineH, w, h);
    const lines = TableOCR.ruledLines(lineH, w, h, angle, dh);
    const layout = TableOCR.layout(items, { subjects, dh, angle, lines });
    step(100);
    return { ...layout, items, dh, angle, w, h };
  },

  /** Work out columns / rows / roles. Tries "roll numbers down columns" and "roll numbers across rows". */
  layout(items, { subjects, dh, angle, lines }) {
    const t = Math.tan((angle * Math.PI) / 180);
    // deskew item centres; band = which ruled row the number sits in
    const bandOf = (y) => {
      if (!lines) return null;
      let k = -1;
      for (let i = 0; i < lines.length; i++) if (lines[i] <= y) k = i;
      return k;
    };
    const base = items.map((it) => {
      const y = it.cy - it.cx * t;
      return { it, x: it.cx + it.cy * t, y, band: bandOf(y) };
    });
    const a = TableOCR.layoutDir(base, subjects, dh, false);
    const b = TableOCR.layoutDir(base.map((o) => ({ it: o.it, x: o.y, y: o.x, band: null })), subjects, dh, false);
    return b.score > a.score * 1.15 ? { ...b, direction: "rows" } : { ...a, direction: "cols" };
  },

  cluster1d(vals, gap) {
    const idx = vals.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const groups = [];
    let cur = [];
    for (let k = 0; k < idx.length; k++) {
      if (cur.length && idx[k][0] - idx[k - 1][0] > gap) { groups.push(cur); cur = []; }
      cur.push(idx[k][1]);
    }
    if (cur.length) groups.push(cur);
    return groups;
  },

  layoutDir(pts, subjects, dh, useBands) {
    const period = subjects + 1;
    // columns by x
    let cols = TableOCR.cluster1d(pts.map((p) => p.x), dh * 0.55).map((g) => g.map((i) => pts[i]));
    const maxN = Math.max(0, ...cols.map((c) => c.length));
    cols = cols.filter((c) => c.length >= Math.max(3, maxN * 0.18));
    // leftovers of a drawn line look like a column of thin "1"s in a perfectly straight line: drop
    cols = cols.filter((c) => {
      const ones = c.filter((p) => p.it.text === "1" && (p.it.x1 - p.it.x0) < dh * 0.25).length;
      if (ones < c.length * 0.7) return true;
      const mx = c.reduce((a, p) => a + p.x, 0) / c.length;
      const sd = Math.sqrt(c.reduce((a, p) => a + (p.x - mx) ** 2, 0) / c.length);
      return sd > dh * 0.15;
    });
    cols.forEach((c) => (c.mx = c.reduce((s, p) => s + p.x, 0) / c.length));
    cols.sort((p, q) => p.mx - q.mx);
    if (!cols.length) return { rows: [], score: 0, columns: [] };

    // choose which column is the first roll column: the one whose numbers look most like 1,2,3...
    const seqScore = (col) => {
      const v = [...col].sort((p, q) => p.y - q.y).map((p) => p.it.value);
      let s = 0;
      for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] >= 1 && v[i] - v[i - 1] <= 2) s++;
      return s;
    };
    let bestOff = 0, bestScore = -1;
    for (let off = 0; off < period; off++) {
      let s = 0;
      for (let ci = off; ci < cols.length; ci += period) s += seqScore(cols[ci]);
      if (s > bestScore) { bestScore = s; bestOff = off; }
    }

    const rows = [];
    const columns = [];
    for (let start = bestOff; start < cols.length; start += period) {
      const block = cols.slice(start, start + period);
      block.forEach((c, k) => c.forEach((p) => columns.push({ it: p.it, role: k })));
      // rows: cluster y of all items in the block
      const all = block.flatMap((c, k) => c.map((p) => ({ ...p, role: k })));
      let rg;
      if (useBands) {
        const byBand = new Map();
        for (const p of all) { if (!byBand.has(p.band)) byBand.set(p.band, []); byBand.get(p.band).push(p); }
        rg = [...byBand.values()];
      } else rg = TableOCR.cluster1d(all.map((p) => p.y), dh * 0.5).map((g) => g.map((i) => all[i]));
      const blockRows = rg.map((g) => {
        const r = { roll: "", rollConf: 0, values: new Array(subjects).fill(""), conf: new Array(subjects).fill(100), y: g.reduce((s, p) => s + p.y, 0) / g.length, band: useBands ? g[0].band : null };
        for (const p of g) {
          if (p.role === 0) {
            if (r.roll === "" || p.it.conf > r.rollConf) { r.roll = p.it.value; r.rollConf = p.it.conf; }
          } else if (r.values[p.role - 1] === "" || p.it.conf > r.conf[p.role - 1]) {
            r.values[p.role - 1] = p.it.value;
            r.conf[p.role - 1] = p.it.conf;
          }
        }
        return r;
      }).filter((r) => r.roll !== "" || r.values.some((v) => v !== ""));
      TableOCR.fixRolls(blockRows);
      rows.push(...blockRows);
    }
    // the same roll twice (e.g. header text taken as a row): keep the confirmed one
    const byRoll = new Map();
    for (const r of rows) {
      const k = String(r.roll);
      if (k === "") continue;
      const o = byRoll.get(k);
      const score = (x) => (x.corrected ? 0 : 2) + x.values.filter((v) => v !== "").length * 0.5;
      if (!o || score(r) > score(o)) byRoll.set(k, r);
    }
    const kept = rows.filter((r) => String(r.roll) === "" || byRoll.get(String(r.roll)) === r);
    return { rows: kept, score: bestScore + kept.length * 0.01, columns };
  },

  /** Roll numbers usually go 1,2,3… down the block: use that to correct misread ones */
  fixRolls(rows) {
    if (rows.length < 3) return;
    rows.sort((a, b) => a.y - b.y);
    // merge pieces that are much closer together than normal row spacing
    {
      const g0 = [];
      for (let i = 1; i < rows.length; i++) g0.push(rows[i].y - rows[i - 1].y);
      const sp0 = [...g0].sort((a, b) => a - b)[Math.floor(g0.length / 2)] || 1;
      for (let i = rows.length - 1; i > 0; i--) {
        const a = rows[i - 1], b = rows[i];
        if (b.y - a.y < sp0 * 0.6) {
          const nA = a.values.filter((v) => v !== "").length + (a.roll !== "" ? 1 : 0);
          const nB = b.values.filter((v) => v !== "").length + (b.roll !== "" ? 1 : 0);
          const [keep, drop] = nA >= nB ? [a, b] : [b, a];
          if (keep.roll === "" || (drop.roll !== "" && drop.rollConf > keep.rollConf && keep.roll === "")) { keep.roll = drop.roll; keep.rollConf = drop.rollConf; }
          drop.values.forEach((v, k) => { if (keep.values[k] === "" && v !== "") { keep.values[k] = v; keep.conf[k] = drop.conf[k]; } });
          rows.splice(rows.indexOf(drop), 1);
        }
      }
    }
    // spacing between rows -> row index (handles a skipped/blank row)
    const gaps = [];
    for (let i = 1; i < rows.length; i++) gaps.push(rows[i].y - rows[i - 1].y);
    const sp = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)] || 1;
    if (rows.every((r) => r.band !== null && r.band !== undefined)) rows.forEach((r) => (r.idx = r.band));
    else {
      let idx = 0;
      rows[0].idx = 0;
      for (let i = 1; i < rows.length; i++) { idx += Math.max(1, Math.round(gaps[i - 1] / sp)); rows[i].idx = idx; }
    }
    const votes = {};
    for (const r of rows) if (r.roll !== "") { const b = r.roll - r.idx; votes[b] = (votes[b] || 0) + (r.rollConf > 60 ? 2 : 1); }
    const [bestBase, n] = Object.entries(votes).sort((p, q) => q[1] - p[1])[0] || [];
    if (bestBase === undefined || n < 3) return;
    const base = +bestBase;
    for (const r of rows) {
      const exp = base + r.idx;
      if (exp < 1) continue;
      r.ocrRoll = r.roll;
      if (r.roll !== exp) { r.roll = exp; r.rollConf = 40; r.corrected = true; }
      else r.rollConf = Math.max(r.rollConf, 90);
    }
  },

  /** Draw detected numbers on top of the photo (colour = column role) */
  overlay(canvas, result) {
    const c = document.createElement("canvas");
    c.width = canvas.width; c.height = canvas.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(canvas, 0, 0);
    const colors = ["#dc2626", "#2563eb", "#16a34a", "#9333ea", "#ea580c"];
    const role = new Map(result.columns.map((x) => [x.it, x.role]));
    ctx.lineWidth = Math.max(2, result.dh / 14);
    ctx.font = `bold ${Math.round(result.dh * 0.55)}px sans-serif`;
    for (const it of result.items) {
      const r = role.get(it);
      const col = r === undefined ? "#94a3b8" : colors[r % colors.length];
      ctx.strokeStyle = col;
      ctx.strokeRect(it.x0 - 3, it.y0 - 3, it.x1 - it.x0 + 6, it.y1 - it.y0 + 6);
      ctx.fillStyle = "rgba(255,255,255,.85)";
      const tw = ctx.measureText(it.text).width + 6;
      ctx.fillRect(it.x1 + 4, it.y0 - 2, tw, result.dh * 0.65);
      ctx.fillStyle = it.conf < 60 ? "#b45309" : col;
      ctx.fillText(it.text, it.x1 + 7, it.y0 + result.dh * 0.5);
    }
    return c;
  },
};
