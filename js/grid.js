/* Heading cells of a subject's columns, typed and merged like Excel.
   grid = { rows: [[text per column], …], merges: [{r, c, rs, cs}] }
   Column c of the grid is the subject's column c (components[c]); the last row holds the column names
   (a merged cell counts for every column it covers). Loaded before store.js. */
const Grid = {
  valid(g, n) {
    return !!g && Array.isArray(g.rows) && g.rows.length > 0 && g.rows.every((r) => Array.isArray(r) && r.length === n) && Array.isArray(g.merges);
  },
  H(g) { return g.rows.length; },
  cover(g, r, c) { return g.merges.find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs) || null; },
  text(g, r, c) { const m = Grid.cover(g, r, c); return m ? g.rows[m.r][m.c] : g.rows[r][c]; },
  setText(g, r, c, v) { const m = Grid.cover(g, r, c); if (m) g.rows[m.r][m.c] = v; else g.rows[r][c] = v; },
  name(g, c) { return Grid.text(g, g.rows.length - 1, c); },
  /** a new empty column before index i (a merge across i grows, like Excel) */
  insertCol(g, i, name = "") {
    g.rows.forEach((row, r) => row.splice(i, 0, r === g.rows.length - 1 ? name : ""));
    for (const m of g.merges) { if (m.c >= i) m.c++; else if (m.c + m.cs > i) m.cs++; }
  },
  deleteCol(g, i) {
    for (const m of g.merges) if (m.c === i && m.cs > 1) g.rows[m.r][i + 1] = g.rows[m.r][i]; // keep the merged text
    g.rows.forEach((row) => row.splice(i, 1));
    g.merges = g.merges.filter((m) => {
      if (m.c > i) m.c--;
      else if (m.c + m.cs > i) m.cs--;
      return m.cs > 0 && m.rs * m.cs > 1;
    });
  },
  /** swap two columns (merges touching them are opened, their text kept) */
  swapCols(g, i, j) {
    const touch = (m) => (i >= m.c && i < m.c + m.cs) || (j >= m.c && j < m.c + m.cs);
    g.merges = g.merges.filter((m) => !touch(m));
    for (const row of g.rows) [row[i], row[j]] = [row[j], row[i]];
  },
  insertRow(g, r) {
    const n = g.rows[0].length;
    g.rows.splice(r, 0, new Array(n).fill(""));
    for (const m of g.merges) { if (m.r >= r) m.r++; else if (m.r + m.rs > r) m.rs++; }
  },
  deleteRow(g, r) {
    if (g.rows.length < 2) return;
    for (const m of g.merges) if (m.r === r && m.rs > 1) g.rows[r + 1][m.c] = g.rows[r][m.c];
    g.rows.splice(r, 1);
    g.merges = g.merges.filter((m) => {
      if (m.r > r) m.r--;
      else if (m.r + m.rs > r) m.rs--;
      return m.rs > 0 && m.rs * m.cs > 1;
    });
  },
  /** merge a block of cells: the first text (left to right, top to bottom) stays, the rest go */
  merge(g, r1, c1, r2, c2) {
    // grow the block over merges it cuts through
    let grown = true;
    while (grown) {
      grown = false;
      for (const m of g.merges) {
        if (m.r > r2 || m.r + m.rs - 1 < r1 || m.c > c2 || m.c + m.cs - 1 < c1) continue;
        const nr1 = Math.min(r1, m.r), nc1 = Math.min(c1, m.c), nr2 = Math.max(r2, m.r + m.rs - 1), nc2 = Math.max(c2, m.c + m.cs - 1);
        if (nr1 !== r1 || nc1 !== c1 || nr2 !== r2 || nc2 !== c2) { [r1, c1, r2, c2] = [nr1, nc1, nr2, nc2]; grown = true; }
      }
    }
    let keep = "";
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const v = g.rows[r][c]; if (!keep && v) keep = v; g.rows[r][c] = ""; }
    g.rows[r1][c1] = keep;
    g.merges = g.merges.filter((m) => m.r > r2 || m.r + m.rs - 1 < r1 || m.c > c2 || m.c + m.cs - 1 < c1);
    if (r2 > r1 || c2 > c1) g.merges.push({ r: r1, c: c1, rs: r2 - r1 + 1, cs: c2 - c1 + 1 });
  },
  unmerge(g, r1, c1, r2, c2) {
    g.merges = g.merges.filter((m) => m.r > r2 || m.r + m.rs - 1 < r1 || m.c > c2 || m.c + m.cs - 1 < c1);
  },
  /** headings of only some columns (one सत्र): merges cut to what stays */
  clip(g, keep) {
    const pos = new Map(keep.map((c, k) => [c, k]));
    const rows = g.rows.map((row) => keep.map((c) => row[c]));
    const merges = [];
    for (const m of g.merges) {
      const inside = keep.filter((c) => c >= m.c && c < m.c + m.cs);
      if (!inside.length) continue;
      const k0 = pos.get(inside[0]);
      rows[m.r][k0] = g.rows[m.r][m.c];
      if (m.rs * inside.length > 1) merges.push({ r: m.r, c: k0, rs: m.rs, cs: inside.length });
    }
    return { rows, merges };
  },
  /** from columns with headings (form): converted columns get a रूपांतर formula column, headings their एकूण,
      and a सत्र एकूण formula column – so the numbers stay the same in the table. Returns {cols, grid}. */
  fromCols(cols0, lang) {
    const newId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const cols = [];
    const counted = []; // what the सत्र total adds
    let i = 0;
    while (i < cols0.length) {
      const g = cols0[i].group || "";
      const top = cols0[i].top || "";
      const block = [];
      while (i < cols0.length && (cols0[i].group || "") === g && (cols0[i].top || "") === top && (g || block.length === 0)) block.push(cols0[i++]);
      const inBlock = [];
      for (const c0 of block) {
        const c = JSON.parse(JSON.stringify(c0));
        const conv = isConverted(c);
        const out = compOut(c);
        delete c.out;
        cols.push(c);
        if (c.formula || c.info) continue;
        if (conv) {
          const f = { id: newId(), name: t("cfg.conv", { n: fmt(out) }), max: 0, formula: `{${c.id}}*${out}/${c.max}`, ...(c.group ? { group: c.group } : {}), ...(c.top ? { top: c.top } : {}), ...(c.terms ? { terms: [...c.terms] } : {}) };
          cols.push(f);
          inBlock.push(f.id);
        } else inBlock.push(c.id);
      }
      if (g && inBlock.length >= 2 && !cols0.some((c) => c.formula)) {
        const f = { id: newId(), name: t("total"), max: 0, formula: `SUM(${inBlock.map((x) => `{${x}}`).join(",")})`, group: g, ...(top ? { top } : {}) };
        cols.push(f);
        counted.push(f.id);
      } else counted.push(...inBlock);
    }
    if (!cols.some((c) => c.isTotal) && !cols0.some((c) => c.formula) && counted.length) {
      cols.push({ id: newId(), name: t("total"), max: 0, formula: `SUM(${counted.map((x) => `{${x}}`).join(",")})`, isTotal: true });
    }
    // heading rows: big heading, heading, name – cells merged where columns share them
    const hasTop = cols.some((c) => c.top), hasGroup = cols.some((c) => c.group);
    const levels = [...(hasTop ? ["top"] : []), ...(hasGroup ? ["group"] : []), "name"];
    const H = levels.length, n = cols.length;
    const grid = { rows: levels.map(() => new Array(n).fill("")), merges: [] };
    cols.forEach((c, k) => levels.forEach((lv, r) => { grid.rows[r][k] = c[lv] || ""; }));
    for (let r = 0; r < H - 1; r++) {
      for (let k = 0; k < n; ) {
        const v = grid.rows[r][k];
        let e = k + 1;
        while (v && e < n && grid.rows[r][e] === v && levels.slice(0, r).every((lv, rr) => grid.rows[rr][e] === grid.rows[rr][k])) e++;
        if (v && e - k > 1) { for (let x = k + 1; x < e; x++) grid.rows[r][x] = ""; grid.merges.push({ r, c: k, rs: 1, cs: e - k }); }
        k = e;
      }
    }
    // a column without headings: its name reaches up (merged down the column)
    cols.forEach((c, k) => {
      const first = levels.findIndex((lv) => c[lv]);
      if (first > 0 && levels.slice(0, first).every((lv) => !c[lv]) && !grid.merges.some((m) => k >= m.c && k < m.c + m.cs && m.r < first)) {
        grid.rows[0][k] = grid.rows[first][k];
        for (let r = 1; r <= first; r++) grid.rows[r][k] = "";
        grid.merges.push({ r: 0, c: k, rs: first + 1, cs: 1 });
      }
    });
    for (const c of cols) { delete c.group; delete c.top; }
    return { cols, grid };
  },
};
