/* ===== Desain berbasis susunan (scene): Executive, Explorer, Storytelling, Bento =====
   Berkas ini disisipkan ke dalam app.js pada penanda @@SCENES@@ oleh build_dashboard.py, sehingga memakai
   st, mask, group, val, fmtM, toggle, showTip yang sama dengan grafik klasik. Filter silang, KPI aktif,
   tabel, ekspor PDF, dan angka tetap berasal dari satu sumber. Peran kolom (waktu, kategori, wilayah,
   entitas) ditentukan otomatis dari spesifikasi dan data, bukan ditulis tetap untuk satu dataset. */
const RE_ID = /number|postal|zip|kode|row id|\bid\b|prefix|suffix|\bseq\b|sequence|urut/i;
const RE_TIME = /year|month|quarter|tahun|bulan|kuartal|weekday|hari|date|tanggal|minggu|week/i;
const MONTHS = S.locale === 'id' ? ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = l => { const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(l); return m ? MONTHS[+m[2] - 1] + ' ' + m[1].slice(2) : l; };
const mon3 = l => { const m = /^(\d{4})-(\d{2})/.exec(l); return m ? MONTHS[+m[2] - 1] : l; };
const pctA = x => persen(Math.abs(x) * 100) + '%';
const pctS = x => (x < 0 ? '-' : '') + pctA(x);
const ICO = {
  home: '<path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  chart: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  dollar: '<path d="M12 2.5v19M16.8 6.6C16 5.2 14.2 4.4 12 4.4c-2.7 0-4.4 1.2-4.4 3 0 4.4 8.8 2.2 8.8 6.7 0 1.9-1.8 3.2-4.4 3.2-2.3 0-4-.8-5-2.4"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>',
  cart: '<path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6M10 20.5h.01M17 20.5h.01"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  alert: '<path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  arrow: '<path d="M7 17L17 7M8 7h9v9"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
};
function ico(n, s) {
  const e = sv('svg', { viewBox: '0 0 24 24', width: s || 18, height: s || 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'ico', 'aria-hidden': 'true' });
  e.innerHTML = ICO[n] || ICO.chart; return e;
}
const mIcon = mc => { const s = mc.toLowerCase(); return /profit|laba|margin|net|selisih/.test(s) ? 'trend' : /qty|quantity|jumlah|unit|kuantitas/.test(s) ? 'box' : /discount|diskon/.test(s) ? 'tag' : /order|pesanan/.test(s) ? 'cart' : /sales|revenue|amount|harga|price|omzet|pendapatan|penjualan|bayar|total/.test(s) ? 'dollar' : 'chart'; };
const initials = s => (String(s).trim().split(/\s+/).map(x => x[0] || '').slice(0, 2).join('') || '?').toUpperCase();
const hueOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function avatar(name, cls) { const h = hueOf(name); return el('span', { class: 'av ' + (cls || ''), style: `background:hsl(${h} 70% 91%);color:hsl(${h} 55% 28%)`, text: initials(name) }); }
const polCol = () => (S.measures.find(m => m.polarity) || {}).col || null;
const sumMeasure = () => (S.measures.find(m => m.agg !== 'avg' && !m.polarity) || S.measures[0]).col;
const compMeasure = () => (M[st.measure].agg !== 'avg' && !M[st.measure].polarity) ? st.measure : sumMeasure(); /* komposisi hanya bermakna untuk ukuran jumlah non-selisih */
function scaled(sum, mc) { return sum / Math.pow(10, C[mc].d); }
function companion() { /* ukuran pendamping berskala sebanding, supaya dapat digambar pada satu sumbu */
  const a = st.measure, A = M[a]; if (A.agg === 'avg') return null;
  const ta = scaled(total(mask(null), a).sum, a);
  for (const m of S.measures) {
    if (m.col === a || m.agg === 'avg' || !(m.polarity || A.polarity)) continue;
    const r = Math.abs(scaled(total(mask(null), m.col).sum, m.col) / (ta || 1));
    if (r > 0.03 && r < 33) return m.col;
  }
  return null;
}
function groupRows(dim, mc, m) {
  const cc = C[dim], g = group(dim, m, mc);
  return cc.v.map((v, i) => ({ i, v: v === '' ? '(kosong)' : v, s: g.sum[i], c: g.cnt[i], x: val(g.sum[i], g.cnt[i], mc) })).filter(r => r.c > 0);
}
const tipOf = (r, mc, extra) => [[mlabel(mc), fmtM(r.s, r.c, mc)], ...(extra || []), ['Baris', grp(r.c)]];
function smoothPath(pts) {
  if (pts.length < 3) return 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
  let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1); const t = 0.16;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += `C${(p1[0] + (p2[0] - p0[0]) * t).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) * t).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) * t).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) * t).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
let gradId = 0;
function topRows(m, arr, k, dir) { /* indeks k baris dengan nilai terbesar (dir=1) atau terkecil (dir=-1) */
  const best = [];
  for (let r = 0; r < N; r++) if (m[r]) {
    const v = arr[r] * dir; let p = best.length;
    if (p === k && v <= best[p - 1][1]) continue;
    while (p > 0 && best[p - 1][1] < v) p--;
    best.splice(p, 0, [r, v]); if (best.length > k) best.pop();
  }
  return best.map(b => b[0]);
}
function squarify(items, x, y, w, h) {
  const out = [], total_ = items.reduce((a, b) => a + b.v, 0); if (!total_ || w <= 0 || h <= 0) return out;
  let rest = items.map(it => ({ it, a: it.v / total_ * w * h })), rx = x, ry = y, rw = w, rh = h;
  const worst = (s, arr, side) => { const mx = Math.max(...arr.map(r => r.a)), mn = Math.min(...arr.map(r => r.a)); return Math.max(side * side * mx / (s * s), s * s / (side * side * mn)); };
  while (rest.length) {
    const side = Math.min(rw, rh); let row = [rest[0]], sum = rest[0].a, k = 1;
    while (k < rest.length) { const nr = row.concat(rest[k]), ns = sum + rest[k].a; if (worst(ns, nr, side) <= worst(sum, row, side)) { row = nr; sum = ns; k++; } else break; }
    const thick = sum / side; let pos = 0;
    if (rw >= rh) { row.forEach(r => { const len = r.a / thick; out.push({ it: r.it, x: rx, y: ry + pos, w: thick, h: len }); pos += len; }); rx += thick; rw -= thick; }
    else { row.forEach(r => { const len = r.a / thick; out.push({ it: r.it, x: rx + pos, y: ry, w: len, h: thick }); pos += len; }); ry += thick; rh -= thick; }
    rest = rest.slice(row.length);
  }
  return out;
}

/* ---------- peran kolom ---------- */
let _roles = null, _rp = -1;
function roles() {
  if (_roles && _rp === pageNo) return _roles;
  const P = PAGES[pageNo], ch = P.charts || [], nd = c => C[c].v.length;
  const all = Object.keys(C).filter(c => C[c].k === 'd');
  const T = (ch.find(c => c.type === 'area' && c.x) || (S.charts || []).find(c => c.type === 'area' && c.x) || {}).x || null;
  const bar = ch.find(c => c.type === 'bar' && c.dims && c.dims.length);
  const A0 = bar ? bar.dims[0] : null;
  const okLow = c => nd(c) >= 2 && nd(c) <= 12 && !RE_ID.test(c) && !RE_TIME.test(c);
  const pool = [...(A0 ? [A0] : []), ...S.slicers, ...ch.flatMap(c => [c.dim, c.rows, c.cols, c.series, ...(c.dims || [])]), ...all].filter(c => c && C[c] && C[c].k === 'd');
  const uniq = [...new Set(pool)], low = uniq.filter(okLow);
  const A = A0 && C[A0] ? A0 : (low[0] || uniq.find(c => !RE_ID.test(c)) || all[0]);
  const L = low.filter(c => c !== A);
  const hier = bar && bar.dims.length > 1;
  const sub = hier ? bar.dims[1] : (uniq.find(c => c !== A && nd(c) > 7 && nd(c) <= 80 && !RE_ID.test(c) && !RE_TIME.test(c)) || null);
  const topc = ch.find(c => c.type === 'top');
  const ent = topc ? topc.dim : (uniq.find(c => nd(c) > 80 && !RE_ID.test(c) && !RE_TIME.test(c)) || null);
  _roles = { T, A, L1: L[0] || A, L2: L[1] || L[0] || A, L3: L[2] || L[1] || L[0] || A, sub: sub || A, parent: hier ? bar.dims[0] : null, ent: ent || sub || A };
  _rp = pageNo; return _roles;
}
function feedCols() {
  const dc = (typeof detailCols === 'function' ? detailCols() : []).filter(c => C[c] && C[c].k === 'd');
  const all = Object.keys(C).filter(c => C[c].k === 'd'), pool = dc.length ? dc : all;
  const free = c => !RE_TIME.test(c) && !RE_ID.test(c) && C[c].v.length > 12;
  const who = pool.find(c => /customer|pelanggan|client|nama|name|siswa|mahasiswa|student|employee|karyawan/i.test(c) && !/product|produk|item/i.test(c)) || pool.find(free) || pool[0];
  const what = pool.find(c => c !== who && /product|produk|item|barang|mata kuliah|course|subject|matkul|deskripsi|description|keterangan/i.test(c)) || pool.find(c => c !== who && free(c)) || null;
  const when = pool.find(c => /date|tanggal/i.test(c)) || null;
  const id = pool.find(c => /order id|id pesanan|invoice|no\.? ?(order|transaksi)|nomor/i.test(c)) || null;
  return { who, what, when, id };
}

/* ---------- periode, pertumbuhan, delta ---------- */
function activeIdx(T) { /* periode yang masih memiliki baris setelah saringan lain diterapkan */
  const g = group(T, mask(T), sumMeasure());
  return C[T].v.map((_, i) => i).filter(i => g.cnt[i] > 0);
}
function periods(T) {
  if (!T) return null;
  const L = C[T].v, act = activeIdx(T), ys = act.map(i => { const m = /^(\d{4})/.exec(L[i]); return m ? +m[1] : null; });
  if (ys.length && ys.every(y => y != null)) {
    const u = [...new Set(ys)].sort((a, b) => a - b);
    if (u.length >= 2) { const c = u[u.length - 1], p = u[u.length - 2]; return { cur: act.filter((_, q) => ys[q] === c), prev: act.filter((_, q) => ys[q] === p), lc: String(c), lp: String(p), years: u }; }
    if (u.length === 1) return { cur: act, prev: [], lc: String(u[0]), lp: '', years: u };
  }
  const n = act.length;
  if (n >= 24) return { cur: act.slice(n - 12), prev: act.slice(n - 24, n - 12), lc: '12 periode terakhir', lp: '12 periode sebelumnya' };
  if (n >= 2) return { cur: [act[n - 1]], prev: [act[n - 2]], lc: L[act[n - 1]], lp: L[act[n - 2]] };
  return null;
}
function growth(mc, T) {
  const P = periods(T); if (!P) return null;
  const g = group(T, mask(T), mc), agg = idx => { let s = 0, c = 0; idx.forEach(i => { s += g.sum[i]; c += g.cnt[i]; }); return { s, c }; };
  const a = agg(P.cur), b = agg(P.prev), x = val(a.s, a.c, mc), y = val(b.s, b.c, mc);
  if (!b.c || !a.c || !y) return null;
  return { cur: a, prev: b, pct: x / y - 1, lc: P.lc, lp: P.lp };
}
function periodStats(mc) { /* total tiga periode terakhir (tahun bila label berawalan tahun) */
  const T = roles().T; if (!T) return null;
  const P = periods(T), L = C[T].v, g = group(T, mask(T), mc);
  let out = [];
  if (P && P.years) out = P.years.slice(-3).map(y => { let s = 0, c = 0; L.forEach((l, i) => { if (l.startsWith(String(y))) { s += g.sum[i]; c += g.cnt[i]; } }); return [String(y), val(s, c, mc), s, c]; }).filter(r => r[3] > 0);
  else { const idx = L.map((_, i) => i).filter(i => g.cnt[i]).slice(-3); out = idx.map(i => [short(L[i]), val(g.sum[i], g.cnt[i], mc), g.sum[i], g.cnt[i]]); }
  return out;
}

/* ---------- grafik garis (dua ukuran sebanding) ---------- */
R.line = function (cfg, body, w, h, tbl) {
  const T = cfg.x; if (!T) return R.bar(Object.assign({}, cfg, { type: 'bar', dims: [cfg.dim || roles().A] }), body, w, h, tbl);
  const m = mask(T), m1 = cfg.measure || st.measure, m2 = cfg.two === false ? null : companion(), mcs = m2 ? [m1, m2] : [m1];
  cfg.titleOut = mcs.map(mlabel).join(' & ');
  const n = C[T].v.length, labels = C[T].v, cols = ['var(--acc)', 'var(--acc2)'];
  const gs = mcs.map(mc => group(T, m, mc)), vals = gs.map((g, k) => Array.from({ length: n }, (_, i) => val(g.sum[i], g.cnt[i], mcs[k])));
  if (mcs.length > 1) { const lg = legend(mcs.map((mc, k) => [mlabel(mc), cols[k]])); body.append(lg); h = Math.max(60, body.clientHeight - lg.offsetHeight - 2); }
  let lo = 0, hi = 0; vals.forEach(a => a.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
  const tk = ticks(lo, hi, Math.max(2, Math.floor(h / 52))); lo = tk[0]; hi = tk[tk.length - 1];
  const pl = 50, pr = 8, pt = 8, pb = 24, pw = w - pl - pr, ph = h - pt - pb;
  const X = i => pl + (n < 2 ? pw / 2 : pw * i / (n - 1)), Y = v => pt + ph * (1 - (v - lo) / (hi - lo));
  const svg = sv('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': cfg.titleOut }), defs = sv('defs'); svg.append(defs);
  tk.forEach(t => {
    svg.append(sv('line', { x1: pl, x2: w - pr, y1: Y(t), y2: Y(t), class: t === 0 ? 'axis' : 'grid', 'stroke-dasharray': t === 0 ? '' : '3 5' }));
    const tx = sv('text', { x: pl - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }); tx.textContent = compact(t, m1); svg.append(tx);
  });
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 60))));
  for (let i = 0; i < n; i += every) { const tx = sv('text', { x: X(i), y: h - 7, 'text-anchor': 'middle', class: 'tick' }); tx.textContent = short(labels[i]); svg.append(tx); }
  mcs.forEach((mc, k) => {
    const pts = vals[k].map((v, i) => [X(i), Y(v)]), d = smoothPath(pts), id = 'lg' + (++gradId);
    defs.append(sv('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, sv('stop', { offset: 0, 'stop-color': cols[k], 'stop-opacity': k ? 0.16 : 0.26 }), sv('stop', { offset: 1, 'stop-color': cols[k], 'stop-opacity': 0 })));
    if (n > 1) svg.append(sv('path', { d: `${d}L${X(n - 1)},${Y(0)}L${X(0)},${Y(0)}Z`, fill: `url(#${id})` }));
    svg.append(sv('path', { d, fill: 'none', stroke: cols[k], 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  });
  const sel = st.filters[T]; if (sel && sel.size) sel.forEach(i => mcs.forEach((mc, k) => svg.append(sv('circle', { cx: X(i), cy: Y(vals[k][i]), r: 5, fill: 'var(--surface)', stroke: cols[k], 'stroke-width': 2.4 }))));
  const cross = sv('line', { y1: pt, y2: pt + ph, class: 'cross', 'stroke-dasharray': '3 3', style: 'display:none' }); svg.append(cross);
  const hit = sv('rect', { x: pl, y: pt, width: pw, height: ph, fill: 'transparent', style: 'cursor:pointer' });
  const idxAt = ev => { const b = svg.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round(n < 2 ? 0 : (ev.clientX - b.left - pl) / pw * (n - 1)))); };
  hit.addEventListener('pointermove', ev => { const i = idxAt(ev); cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.style.display = ''; showTip(ev, short(labels[i]), mcs.map((mc, k) => [mlabel(mc), fmtM(gs[k].sum[i], gs[k].cnt[i], mc), cols[k]])); });
  hit.addEventListener('pointerleave', () => { cross.style.display = 'none'; hideTip(); });
  hit.addEventListener('click', ev => toggle(T, idxAt(ev), true));
  svg.append(hit); body.append(svg);
  tbl.head = [T, ...mcs.map(mlabel)];
  tbl.push(...labels.map((l, i) => [l, ...mcs.map((mc, k) => fmtM(gs[k].sum[i], gs[k].cnt[i], mc))]));
};

/* ---------- donat komposisi ---------- */
R.donut = function (cfg, body, w, h, tbl) {
  const dim = cfg.dim, mc = compMeasure(), m = mask(dim);
  cfg.titleOut = mlabel(mc) + ' per ' + dim;
  const rows = groupRows(dim, mc, m).filter(r => r.s > 0).sort((a, b) => b.s - a.s), tot = rows.reduce((a, r) => a + r.s, 0);
  const items = rows.slice(0, 5).map((r, k) => Object.assign({}, r, { col: 'var(--d' + (k + 1) + ')' }));
  if (rows.length > 5) { const rest = rows.slice(5); items.push({ i: -1, v: 'Lainnya', s: rest.reduce((a, r) => a + r.s, 0), c: rest.reduce((a, r) => a + r.c, 0), col: 'var(--d6)' }); }
  const foot = cfg.foot ? periodStats(mc) : null, footH = foot && foot.length ? 62 : 0;
  const side = w >= 250, size = Math.max(80, side ? Math.min(h - footH - 6, Math.floor(w * 0.44), 190) : Math.min(w - 6, h - footH - items.length * 24 - 6, 180));
  const th = Math.round(size * 0.15), r = (size - th) / 2, c = 2 * Math.PI * r, sel = st.filters[dim] || new Set();
  const svg = sv('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': cfg.titleOut });
  svg.append(sv('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'var(--grid)', 'stroke-width': th }));
  let off = 0;
  items.forEach(it => {
    const L = it.s / tot * c, d = Math.max(0, L - 3), on = !sel.size || it.i < 0 || sel.has(it.i);
    const seg = sv('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: it.col, 'stroke-width': th, 'stroke-dasharray': `${d} ${c - d}`, 'stroke-dashoffset': -off, transform: `rotate(-90 ${size / 2} ${size / 2})`, class: 'mark' + (on ? '' : ' dim'), style: it.i < 0 ? '' : 'cursor:pointer' });
    seg.addEventListener('pointermove', ev => showTip(ev, it.v, [[mlabel(mc), fmtM(it.s, it.c, mc), it.col], ['Porsi', pctS(it.s / tot)]]));
    seg.addEventListener('pointerleave', hideTip);
    if (it.i >= 0) seg.addEventListener('click', () => toggle(dim, it.i, true));
    svg.append(seg); off += L;
  });
  const wrap = el('div', { class: 'dnut' + (side ? ' side' : '') });
  const box = el('div', { class: 'dn-box', style: `width:${size}px;height:${size}px` }, svg, el('div', { class: 'dn-c' }, el('small', { text: 'Total' }), el('b', { text: compact(tot, mc) })));
  const lg = el('div', { class: 'dn-lg' });
  items.forEach(it => {
    const row = el('div', { class: 'lg-r' + (sel.size && it.i >= 0 && !sel.has(it.i) ? ' off' : '') }, el('i', { style: 'background:' + it.col }), el('span', { text: ellipsis(it.v, 18) }), el('b', { text: pctS(it.s / tot) }));
    if (it.i >= 0) row.addEventListener('click', () => toggle(dim, it.i, true));
    lg.append(row);
  });
  wrap.append(box, lg); body.append(wrap);
  if (foot && foot.length) body.append(el('div', { class: 'pstats' }, ...foot.map(f => el('div', {}, el('span', { text: f[0] }), el('b', { text: compact(f[1], mc) })))));
  tbl.head = [dim, mlabel(mc), 'Porsi']; tbl.push(...items.map(it => [it.v, fmtM(it.s, it.c, mc), pctS(it.s / tot)]));
};

/* ---------- daftar peringkat (beberapa gaya) ---------- */
R.rank = function (cfg, body, w, h, tbl) {
  const dim = cfg.dim, cc = C[dim], mc = cfg.measure || (cfg.style === 'num' ? (polCol() || st.measure) : st.measure), m = mask(dim);
  const rowH = { avatar: 62, ticks: 46, thin: 30, table: 40, num: 54 }[cfg.style] || 40, headH = cfg.style === 'table' ? 28 : 0;
  const rows = groupRows(dim, mc, m).sort((a, b) => b.x - a.x);
  const n = Math.max(1, Math.min(cfg.n || 8, Math.floor((h - headH) / rowH), rows.length)), top = rows.slice(0, n);
  const avg = M[mc].agg === 'avg', base = rows.reduce((a, r) => a + Math.max(0, r.s), 0), mx = Math.max(1e-9, ...top.map(r => Math.abs(r.x)));
  const share = r => avg || !base ? null : Math.max(0, r.s) / base;
  const sel = st.filters[dim] || new Set();
  let par = null; if (cfg.parent && C[cfg.parent]) { par = new Int32Array(cc.v.length).fill(-1); const pc_ = C[cfg.parent]; for (let r = 0; r < N; r++) par[cc.i[r]] = pc_.i[r]; }
  const m2 = cfg.style === 'table' ? (polCol() !== mc ? polCol() : null) : null, g2 = m2 ? group(dim, m, m2) : null;
  const list = el('div', { class: 'rk rk-' + cfg.style });
  if (cfg.style === 'table') list.append(el('div', { class: 'rk-r rk-h' }, el('span', { text: dim }), el('span', { text: mlabel(mc) }), el('span', { class: 'n', text: m2 ? mlabel(m2) : '' }), el('span', { class: 'n', text: m2 ? 'Rasio' : '' })));
  top.forEach((r, k) => {
    const on = !sel.size || sel.has(r.i), sh = share(r), pw = Math.max(2, Math.abs(r.x) / mx * 100) + '%';
    const nm = el('div', { class: 't' }, el('b', { text: ellipsis(r.v, 26) }), par && par[r.i] >= 0 ? el('small', { text: C[cfg.parent].v[par[r.i]] }) : (cfg.style === 'avatar' ? el('small', { text: fmtM(r.s, r.c, mc) }) : null));
    let row;
    if (cfg.style === 'avatar') row = el('div', { class: 'rk-r' }, avatar(r.v), el('div', { class: 't' }, el('b', { text: ellipsis(r.v, 22) }), el('small', { text: fmtM(r.s, r.c, mc) }), el('div', { class: 'bar2' }, el('i', { style: 'width:' + pw }))), el('b', { class: 'pc', text: sh != null ? pctS(sh) : '' }));
    else if (cfg.style === 'ticks') { const tk = el('div', { class: 'tk' }); const nt = 26, on_ = Math.round(Math.abs(r.x) / mx * nt); for (let q = 0; q < nt; q++) tk.append(el('span', { class: q < on_ ? 'on' : '' })); row = el('div', { class: 'rk-r' }, nm, tk, el('b', { class: 'pc', text: sh != null ? pctS(sh) : compact(r.x, mc) })); }
    else if (cfg.style === 'thin') row = el('div', { class: 'rk-r' }, el('span', { class: 'nm', text: ellipsis(r.v, 14) }), el('span', { class: 'trk' }, el('i', { style: 'width:' + pw })), el('b', { text: compact(r.x, mc) }));
    else if (cfg.style === 'num') row = el('div', { class: 'rk-r' }, el('span', { class: 'no', text: k + 1 }), el('div', { class: 't' }, el('b', { text: ellipsis(r.v, 30) }), el('small', { text: mlabel(mc) + ' ' + fmtM(r.s, r.c, mc) })));
    else { const v2 = m2 ? g2.sum[r.i] : null, ratio = m2 ? scaled(v2, m2) / (scaled(r.s, mc) || 1) : null; row = el('div', { class: 'rk-r' }, nm, el('div', { class: 'bc' }, el('span', { class: 'bb2', style: 'width:' + Math.max(6, Math.abs(r.x) / mx * 100 * 0.62) + '%' }), el('b', { text: compact(r.x, mc) })), el('span', { class: 'n', text: m2 ? fmtM(v2, 1, m2) : '' }), el('span', { class: 'n' }, ratio != null ? el('em', { class: 'chip ' + (ratio < 0 ? 'dn' : 'up'), text: pctS(ratio) }) : '')); }
    row.classList.toggle('dim', !on); row.setAttribute('role', 'button'); row.tabIndex = 0;
    row.addEventListener('click', () => toggle(dim, r.i, true));
    row.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(dim, r.i, true); } });
    row.addEventListener('pointermove', ev => showTip(ev, r.v, tipOf(r, mc, sh != null ? [['Porsi', pctS(sh)]] : null)));
    row.addEventListener('pointerleave', hideTip);
    list.append(row);
  });
  body.append(list);
  if (rows.length > n) body.append(el('div', { class: 'note', text: `${n} teratas dari ${rows.length}` }));
  tbl.head = [dim, mlabel(mc)]; tbl.push(...rows.map(r => [r.v, fmtM(r.s, r.c, mc)]));
};

/* ---------- peta tile (treemap) ---------- */
R.tiles = function (cfg, body, w, h, tbl) {
  const dim = cfg.dim, mc = compMeasure(), m = mask(dim), cc = C[dim];
  cfg.titleOut = 'Kinerja ' + dim;
  const rows = groupRows(dim, mc, m).filter(r => r.s > 0).sort((a, b) => b.s - a.s).slice(0, 9), sel = st.filters[dim] || new Set(), pc_ = polCol();
  const g2 = pc_ && pc_ !== mc ? group(dim, m, pc_) : null, mx = Math.max(1e-9, ...rows.map(r => r.s));
  const gap = 8, rects = squarify(rows.map(r => ({ v: r.s, r })), 0, 0, w, h);
  const map = el('div', { class: 'tl-map', style: `width:${w}px;height:${h}px` });
  rects.forEach(q => {
    const r = q.it.r, k = 38 + 57 * r.s / mx, on = !sel.size || sel.has(r.i), ratio = g2 ? scaled(g2.sum[r.i], pc_) / (scaled(r.s, mc) || 1) : null;
    const t = el('div', { class: 'tl' + (k > 62 ? ' inv' : '') + (on ? '' : ' dim'), role: 'button', tabindex: 0, style: `left:${q.x + gap / 2}px;top:${q.y + gap / 2}px;width:${Math.max(0, q.w - gap)}px;height:${Math.max(0, q.h - gap)}px;background:color-mix(in srgb, var(--acc) ${Math.round(k)}%, var(--card-bg))` },
      el('small', { text: ellipsis(r.v, 16) }), el('b', { text: compact(r.x, mc) }), ratio != null ? el('small', { class: 'sub', text: 'rasio ' + pctS(ratio) }) : null);
    t.addEventListener('click', () => toggle(dim, r.i, true));
    t.addEventListener('pointermove', ev => showTip(ev, r.v, tipOf(r, mc, [['Porsi', pctS(r.s / rows.reduce((a, b) => a + b.s, 0))]])));
    t.addEventListener('pointerleave', hideTip); map.append(t);
  });
  body.append(map);
  tbl.head = [dim, mlabel(mc)]; tbl.push(...rows.map(r => [r.v, fmtM(r.s, r.c, mc)]));
};

/* ---------- baris terbesar (tabel atau daftar aktivitas) ---------- */
R.feed = function (cfg, body, w, h, tbl) {
  const F = feedCols(), T = roles().T, mc = st.measure, m0 = mask(null), pc_ = polCol() && polCol() !== mc ? polCol() : null;
  let m = m0, lbl = '';
  if (cfg.recent && T && !(st.filters[T] && st.filters[T].size)) { /* batasi pada periode terakhir yang berisi data */
    let last = -1; const ti = C[T].i; for (let r = 0; r < N; r++) if (m0[r] && ti[r] > last) last = ti[r];
    if (last >= 0) { m = new Uint8Array(N); for (let r = 0; r < N; r++) if (m0[r] && ti[r] === last) m[r] = 1; lbl = short(C[T].v[last]); }
  }
  cfg.titleOut = (cfg.title || 'Baris terbesar').replace('{p}', lbl).replace(/\s·\s$/, '');
  const table = cfg.mode === 'table', rowH = table ? 43 : 58, k = Math.max(1, Math.min(cfg.n || 6, Math.floor((h - (table ? 30 : 0)) / rowH)));
  const idx = topRows(m, C[mc].a, k, 1), txt = (col, r) => col ? C[col].v[C[col].i[r]] : '';
  const amt = (c, r) => fmtCents(round2(C[c].a[r], C[c].d), Math.min(C[c].d, 2) > 0, M[c]);
  const status = r => /profit|laba|margin/i.test(pc_ || '') ? (C[pc_].a[r] < 0 ? 'Rugi' : 'Untung') : (C[pc_].a[r] < 0 ? 'Negatif' : 'Positif');
  if (table) {
    const cols = [F.who && 'Pelanggan', F.what && 'Produk', F.when && 'Tanggal', mlabel(mc), pc_ && mlabel(pc_), pc_ && 'Status'].filter(Boolean);
    const t = el('table', { class: 'ft' }, el('thead', {}, el('tr', {}, ...cols.map((x, q) => el('th', { text: x, class: q >= cols.length - (pc_ ? 3 : 1) ? 'num' : '' })))));
    const tb = el('tbody');
    idx.forEach(r => {
      const tr = el('tr'), who = txt(F.who, r);
      if (F.who) tr.append(el('td', {}, el('div', { class: 'who' }, avatar(who, 'sm'), el('span', {}, el('b', { text: ellipsis(who, 22) }), F.id ? el('small', { text: txt(F.id, r) }) : null))));
      if (F.what) tr.append(el('td', { class: 'wh', text: ellipsis(txt(F.what, r), 44) }));
      if (F.when) tr.append(el('td', { text: txt(F.when, r) }));
      tr.append(el('td', { class: 'num strong', text: amt(mc, r) }));
      if (pc_) { tr.append(el('td', { class: 'num ' + (C[pc_].a[r] < 0 ? 'dn' : 'up'), text: amt(pc_, r) })); tr.append(el('td', { class: 'num' }, el('span', { class: 'st ' + (C[pc_].a[r] < 0 ? 'bad' : ''), text: status(r) }))); }
      tb.append(tr);
    });
    t.append(tb); body.append(el('div', { class: 'scroll' }, t));
  } else {
    const list = el('div', { class: 'fd-list' });
    idx.forEach(r => {
      const who = txt(F.who, r);
      list.append(el('div', { class: 'fd' }, avatar(who), el('div', { class: 't' }, el('b', { text: ellipsis(who, 24) }), el('small', { text: ellipsis(txt(F.what, r) || txt(F.when, r), 40) })), el('b', { class: 'amt ' + (pc_ && C[pc_].a[r] < 0 ? 'dn' : ''), text: amt(mc, r) })));
    });
    body.append(list);
  }
  tbl.head = [F.who, F.what, F.when, mlabel(mc)].filter(Boolean);
  tbl.push(...idx.map(r => [txt(F.who, r), F.what ? txt(F.what, r) : null, F.when ? txt(F.when, r) : null, amt(mc, r)].filter(x => x != null)));
};

/* ---------- peringatan (anggota bernilai negatif, atau terendah) ---------- */
R.alerts = function (cfg, body, w, h, tbl) {
  const dim = cfg.dim, mc = polCol() || st.measure, m = mask(dim), rows = groupRows(dim, mc, m).sort((a, b) => a.x - b.x);
  const neg = rows.filter(r => r.x < 0), list = neg.length ? neg : rows.slice(0, 3);
  cfg.titleOut = neg.length ? 'Peringatan ' + mlabel(mc) : mlabel(mc) + ' terendah';
  const n = Math.max(1, Math.min(4, Math.floor((h - 34) / 74), list.length)), sel = st.filters[dim] || new Set();
  let par = null; if (cfg.parent && C[cfg.parent]) { par = new Int32Array(C[dim].v.length).fill(-1); const pc_ = C[cfg.parent]; for (let r = 0; r < N; r++) par[C[dim].i[r]] = pc_.i[r]; }
  const wrap = el('div', { class: 'al-list' });
  list.slice(0, n).forEach(r => {
    const it = el('div', { class: 'al' + (r.x < 0 ? ' neg' : '') + (sel.size && !sel.has(r.i) ? ' dim' : ''), role: 'button', tabindex: 0 }, el('span', { class: 'ci' }, ico('alert', 17)), el('div', { class: 't' }, el('b', { text: ellipsis(r.v, 22) }), el('small', { text: par && par[r.i] >= 0 ? C[cfg.parent].v[par[r.i]] : dim })), el('b', { class: 'v ' + (r.x < 0 ? 'dn' : ''), text: compact(r.x, mc) }));
    it.addEventListener('click', () => toggle(dim, r.i, true));
    it.addEventListener('pointermove', ev => showTip(ev, r.v, tipOf(r, mc))); it.addEventListener('pointerleave', hideTip);
    wrap.append(it);
  });
  body.append(wrap);
  body.append(el('div', { class: 'note', text: neg.length ? `${neg.length} ${dim} bernilai negatif · total ${fmtM(neg.reduce((a, r) => a + r.s, 0), 1, mc)}` : 'Tidak ada anggota bernilai negatif.' }));
  tbl.head = [dim, mlabel(mc)]; tbl.push(...rows.map(r => [r.v, fmtM(r.s, r.c, mc)]));
};

/* ---------- kartu anggota teratas ---------- */
R.feature = function (cfg, body, w, h, tbl) {
  const dim = cfg.dim, mc = compMeasure(), m = mask(dim), rows = groupRows(dim, mc, m).sort((a, b) => b.x - a.x), pc_ = polCol() !== mc ? polCol() : null;
  cfg.titleOut = dim + ' teratas';
  if (!rows.length) return;
  const r = rows[0], base = rows.reduce((a, q) => a + Math.max(0, q.s), 0), g2 = pc_ ? group(dim, m, pc_) : null, cnt2 = S.measures.find(x => x.col !== mc && x.agg !== 'avg' && !x.polarity);
  const gq = cnt2 ? group(dim, m, cnt2.col) : null, ratio = g2 ? scaled(g2.sum[r.i], pc_) / (scaled(r.s, mc) || 1) : null;
  const card = el('div', { class: 'ft-card', role: 'button', tabindex: 0 }, el('small', { text: dim + ' #1' }), el('em', { text: ellipsis(r.v, 14).toUpperCase() }), el('div', { class: 'n', text: fmtM(r.s, r.c, mc) }), el('small', { text: mlabel(mc) }),
    el('div', { class: 'mm' }, el('span', { text: ratio != null ? 'Rasio ' + pctS(ratio) : '' }), el('span', { text: gq ? fmtM(gq.sum[r.i], gq.cnt[r.i], cnt2.col) + ' ' + (cnt2.label || cnt2.col).replace(/^Total /, '').toLowerCase() : '' })));
  card.addEventListener('click', () => toggle(dim, r.i, true));
  const kv = el('div', { class: 'kvs' }, el('div', { class: 'kv' }, el('span', { text: 'Porsi ' + mlabel(mc).toLowerCase() }), el('b', { text: base ? pctS(Math.max(0, r.s) / base) : '-' })),
    pc_ ? el('div', { class: 'kv' }, el('span', { text: mlabel(pc_) }), el('b', { class: C[pc_].a ? '' : '', text: fmtM(g2.sum[r.i], g2.cnt[r.i], pc_) })) : null,
    el('div', { class: 'kv' }, el('span', { text: dim + ' lain' }), el('b', { text: (rows.length - 1) + ' ' + dim.toLowerCase() })));
  body.append(card, kv);
  tbl.head = [dim, mlabel(mc)]; tbl.push(...rows.map(q => [q.v, fmtM(q.s, q.c, mc)]));
};

/* ---------- angka besar dengan garis mini (Storytelling) ---------- */
function deltaText(mc, T) {
  const g = T ? growth(mc, T) : null; if (!g) return null;
  return { cls: g.pct >= 0 ? 'up' : 'dn', txt: (g.pct >= 0 ? '▲ ' : '▼ ') + pctA(g.pct), lp: g.lp, g };
}
R.flow = function (cfg, body, w, h, tbl) {
  const T = cfg.x, mc = cfg.measure || st.measure, x = total(mask(null), mc), d = deltaText(mc, T);
  cfg.titleOut = 'Arus ' + mlabel(mc).toLowerCase();
  body.append(el('div', { class: 'fl-top' }, el('div', { class: 'big', text: fmtM(x.sum, x.cnt, mc) }), d ? el('div', { class: 'dd ' + d.cls, text: `${d.txt} dibanding ${d.lp}` }) : el('div', { class: 'dd', text: M[mc].agg === 'avg' ? 'rata-rata' : 'jumlah' })));
  if (!T) return;
  const hh = Math.max(50, h - 84), n = C[T].v.length, g = group(T, mask(T), mc), vals = Array.from({ length: n }, (_, i) => val(g.sum[i], g.cnt[i], mc));
  let lo = Math.min(0, ...vals), hi = Math.max(...vals); if (hi === lo) hi = lo + 1;
  const pad = 6, X = i => pad + (n < 2 ? (w - 2 * pad) / 2 : (w - 2 * pad) * i / (n - 1)), Y = v => 6 + (hh - 12) * (1 - (v - lo) / (hi - lo));
  const svg = sv('svg', { width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, role: 'img', 'aria-label': cfg.titleOut }), id = 'lg' + (++gradId), d_ = smoothPath(vals.map((v, i) => [X(i), Y(v)]));
  svg.append(sv('defs', {}, sv('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, sv('stop', { offset: 0, 'stop-color': 'var(--acc)', 'stop-opacity': 0.34 }), sv('stop', { offset: 1, 'stop-color': 'var(--acc)', 'stop-opacity': 0 }))));
  if (n > 1) svg.append(sv('path', { d: `${d_}L${X(n - 1)},${Y(lo)}L${X(0)},${Y(lo)}Z`, fill: `url(#${id})` }));
  svg.append(sv('path', { d: d_, fill: 'none', stroke: 'var(--acc)', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const sel = st.filters[T]; if (sel && sel.size) sel.forEach(i => svg.append(sv('circle', { cx: X(i), cy: Y(vals[i]), r: 5, fill: '#fff', stroke: 'var(--acc)', 'stroke-width': 2.6 })));
  const cross = sv('line', { y1: 0, y2: hh, class: 'cross', 'stroke-dasharray': '3 3', style: 'display:none' }); svg.append(cross);
  const hit = sv('rect', { x: 0, y: 0, width: w, height: hh, fill: 'transparent', style: 'cursor:pointer' });
  const idxAt = ev => { const b = svg.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round(n < 2 ? 0 : (ev.clientX - b.left - pad) / (w - 2 * pad) * (n - 1)))); };
  hit.addEventListener('pointermove', ev => { const i = idxAt(ev); cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.style.display = ''; showTip(ev, short(C[T].v[i]), [[mlabel(mc), fmtM(g.sum[i], g.cnt[i], mc), 'var(--acc)']]); });
  hit.addEventListener('pointerleave', () => { cross.style.display = 'none'; hideTip(); });
  hit.addEventListener('click', ev => toggle(T, idxAt(ev), true));
  svg.append(hit); body.append(svg);
  tbl.head = [T, mlabel(mc)]; tbl.push(...C[T].v.map((l, i) => [l, fmtM(g.sum[i], g.cnt[i], mc)]));
};

/* ---------- matriks titik (12 periode terakhir) ---------- */
function lastWindow(T, k) { return activeIdx(T).slice(-k); }
R.dots = function (cfg, body, w, h, tbl) {
  const T = cfg.x, mc = cfg.measure || st.measure; if (!T) return;
  const win = lastWindow(T, 12), g = group(T, mask(T), mc), vals = win.map(i => val(g.sum[i], g.cnt[i], mc)), sel = st.filters[T] || new Set();
  if (!win.length) return;
  let pk = 0; vals.forEach((v, k) => { if (v > vals[pk]) pk = k; });
  const hot = sel.size ? win.findIndex(i => sel.has(i)) : pk, hi = hot >= 0 ? hot : pk;
  cfg.titleOut = mlabel(mc) + ' ' + win.length + ' periode terakhir';
  body.append(el('div', { class: 'fl-top' }, el('div', { class: 'big', text: fmtM(g.sum[win[hi]], g.cnt[win[hi]], mc) }), el('div', { class: 'dd', text: short(C[T].v[win[hi]]) + (sel.size ? ' · dipilih' : ' · tertinggi') })));
  const hh = Math.max(60, h - 84), rows = Math.max(5, Math.min(12, Math.floor((hh - 22) / 13))), cw = w / win.length, rh = (hh - 22) / rows, mxv = Math.max(1e-9, ...vals.map(v => Math.max(0, v)));
  const svg = sv('svg', { width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, role: 'img', 'aria-label': cfg.titleOut });
  win.forEach((ti, j) => {
    const f = Math.max(1, Math.round(Math.max(0, vals[j]) / mxv * rows)), cx = cw * (j + .5), isHot = j === hi, gg = sv('g', { class: 'mark' + (sel.size && !sel.has(ti) ? ' dim' : ''), style: 'cursor:pointer' });
    for (let r = 0; r < rows; r++) gg.append(sv('circle', { cx, cy: hh - 22 - rh * (r + .5), r: Math.min(cw, rh) * .27, fill: r < f ? (isHot ? 'var(--acc-hot)' : 'var(--acc)') : 'var(--dot-off)' }));
    const tx = sv('text', { x: cx, y: hh - 5, 'text-anchor': 'middle', class: 'tick' + (isHot ? ' hot' : '') }); tx.textContent = mon3(C[T].v[ti]); gg.append(tx);
    const hit = sv('rect', { x: cw * j, y: 0, width: cw, height: hh, fill: 'transparent' });
    hit.addEventListener('pointermove', ev => showTip(ev, short(C[T].v[ti]), [[mlabel(mc), fmtM(g.sum[ti], g.cnt[ti], mc), 'var(--acc)']]));
    hit.addEventListener('pointerleave', hideTip); hit.addEventListener('click', () => toggle(T, ti, true)); gg.append(hit); svg.append(gg);
  });
  body.append(svg);
  tbl.head = [T, mlabel(mc)]; tbl.push(...win.map(i => [C[T].v[i], fmtM(g.sum[i], g.cnt[i], mc)]));
};

/* ---------- batang periode (satu seri dengan penanda, atau dibandingkan dengan periode sebelumnya) ---------- */
R.bars12 = function (cfg, body, w, h, tbl) {
  const T = cfg.x, mc = cfg.measure || st.measure; if (!T) return;
  const act = activeIdx(T), k = Math.min(12, act.length), win = act.slice(act.length - k), pair = !!cfg.pair && act.length >= 2 * k && k > 0, prev = pair ? act.slice(act.length - 2 * k, act.length - k) : [];
  if (!win.length) return;
  const g = group(T, mask(T), mc), V = i => val(g.sum[i], g.cnt[i], mc), cur = win.map(V), pv = prev.map(V), sel = st.filters[T] || new Set();
  cfg.titleOut = cfg.pair ? 'Statistik ' + mlabel(mc).toLowerCase() : 'Kinerja ' + mlabel(mc).toLowerCase();
  let top = 0;
  if (cfg.pair) {
    const P = periods(T), pcol = polCol(), items = [[mc, mlabel(mc)]].concat(pcol && pcol !== mc ? [[pcol, mlabel(pcol)]] : []);
    const hd = el('div', { class: 'pr-head' });
    items.forEach(([c, lab]) => { const d = deltaText(c, T), a = total(mask(T), c); hd.append(el('div', {}, el('small', { text: lab + (P && d ? ' ' + P.lc : '') }), el('b', { text: d ? fmtM(d.g.cur.s, d.g.cur.c, c) : fmtM(a.sum, a.cnt, c) }), d ? el('span', {}, el('em', { class: d.cls, text: d.txt }), ' vs ' + fmtM(d.g.prev.s, d.g.prev.c, c) + ' di ' + d.lp) : el('span', { text: M[c].agg === 'avg' ? 'rata-rata' : 'jumlah' }))); });
    body.append(hd);
    const lg = legend([[P ? P.lc : 'Terbaru', 'var(--acc)']].concat(pair ? [[P ? P.lp : 'Sebelumnya', 'var(--acc2)']] : [])); lg.classList.add('pr-lg'); body.append(lg);
    top = hd.offsetHeight + lg.offsetHeight + 6;
  }
  const hh = Math.max(80, h - top), pl = 40, pr = 4, pt = cfg.pair ? 8 : 38, pb = 22, pw = w - pl - pr, ph = hh - pt - pb, band = pw / win.length;
  const mxv = Math.max(0, ...cur, ...pv), tk = ticks(Math.min(0, ...cur, ...pv), mxv, Math.max(2, Math.floor(ph / 52))), lo = tk[0], hi = tk[tk.length - 1], Y = v => pt + ph * (1 - (v - lo) / (hi - lo));
  const svg = sv('svg', { width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, role: 'img', 'aria-label': cfg.titleOut });
  tk.forEach(t => { svg.append(sv('line', { x1: pl, x2: w - pr, y1: Y(t), y2: Y(t), class: t === 0 ? 'axis' : 'grid', 'stroke-dasharray': t === 0 ? '' : '3 5' })); const tx = sv('text', { x: pl - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }); tx.textContent = compact(t, mc); svg.append(tx); });
  const bw = pair ? Math.max(4, Math.min(16, band * .3)) : Math.max(6, Math.min(24, band * .5)), pill = cfg.shape === 'pill';
  let hot = 0; cur.forEach((v, j) => { if (v > cur[hot]) hot = j; }); const hotI = sel.size ? Math.max(0, win.findIndex(i => sel.has(i))) : hot;
  let pin = null;
  win.forEach((ti, j) => {
    const cx = pl + band * (j + .5), on = !sel.size || sel.has(ti), gg = sv('g', { class: 'mark' + (on ? '' : ' dim'), style: 'cursor:pointer' }), bars = pair ? [[cur[j], 'var(--acc)', -bw / 2 - 1.5], [pv[j], 'var(--acc2)', bw / 2 + 1.5]] : [[cur[j], j === hotI && !pair ? 'var(--acc-hot)' : 'var(--acc)', 0]];
    bars.forEach(([v, col, dx]) => { const y = Y(Math.max(v, 0)), bh = Math.max(2, Math.abs(Y(v) - Y(0))), x0 = cx + dx - bw / 2; gg.append(sv('path', { d: pill ? `M${x0} ${y + bh}V${y + bw / 2}A${bw / 2} ${bw / 2} 0 0 1 ${x0 + bw} ${y + bw / 2}V${y + bh}Z` : endPath(x0, y, bw, bh, 't'), fill: col })); });
    const tx = sv('text', { x: cx, y: hh - 6, 'text-anchor': 'middle', class: 'tick' }); tx.textContent = mon3(C[T].v[ti]); gg.append(tx);
    const hit = sv('rect', { x: pl + band * j, y: pt, width: band, height: ph, fill: 'transparent' });
    hit.addEventListener('pointermove', ev => showTip(ev, short(C[T].v[ti]), [[mlabel(mc), fmtM(g.sum[ti], g.cnt[ti], mc), 'var(--acc)']].concat(pair ? [[short(C[T].v[prev[j]]), fmtM(g.sum[prev[j]], g.cnt[prev[j]], mc), 'var(--acc2)']] : [])));
    hit.addEventListener('pointerleave', hideTip); hit.addEventListener('click', () => toggle(T, ti, true)); gg.append(hit); svg.append(gg);
    if (!pair && j === hotI) pin = { x: cx, y: Y(Math.max(cur[j], 0)), t: fmtM(g.sum[ti], g.cnt[ti], mc) };
  });
  if (pin) { const pw_ = pin.t.length * 7.2 + 22, px = Math.min(Math.max(pin.x - pw_ / 2, pl), w - pw_ - 2); svg.append(sv('g', { 'pointer-events': 'none' }, sv('rect', { x: px, y: pin.y - 34, width: pw_, height: 26, rx: 9, fill: 'var(--pin-bg)' }), (() => { const t = sv('text', { x: px + pw_ / 2, y: pin.y - 17, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 600, fill: 'var(--pin-fg)', style: 'fill:var(--pin-fg)' }); t.textContent = pin.t; return t; })(), sv('circle', { cx: pin.x, cy: pin.y - 3, r: 3.5, fill: 'var(--pin-fg)', stroke: 'var(--pin-bg)', 'stroke-width': 2 }))); }
  body.append(svg);
  tbl.head = [T, mlabel(mc)].concat(pair ? ['Periode sebelumnya'] : []);
  tbl.push(...win.map((ti, j) => [C[T].v[ti], fmtM(g.sum[ti], g.cnt[ti], mc)].concat(pair ? [fmtM(g.sum[prev[j]], g.cnt[prev[j]], mc)] : [])));
};

/* ---------- gelembung (ukuran = ukuran selisih bila ada) ---------- */
R.bubbles = function (cfg, body, w, h, tbl) {
  const dim = cfg.dim, mc = polCol() || compMeasure(), m = mask(dim), rows = groupRows(dim, mc, m).sort((a, b) => b.x - a.x).slice(0, 4), sel = st.filters[dim] || new Set();
  cfg.titleOut = mlabel(mc) + ' per ' + dim;
  if (!rows.length) return;
  const R0 = Math.min(h * .47, w * .3), mx = Math.max(1e-9, rows[0].x), rad = rows.map(r => Math.max(26, R0 * Math.sqrt(Math.max(0, r.x) / mx)));
  const pos = [[.27, .5], [.66, .44], [.92, .84], [.07, .86]], cls = ['b1', 'b2', 'b3', 'b4'], wrap = el('div', { class: 'bb-wrap', style: `width:${w}px;height:${h}px` });
  const at = k => [Math.min(w - rad[k], Math.max(rad[k], pos[k][0] * w)), Math.min(h - rad[k], Math.max(rad[k], pos[k][1] * h))];
  const r0 = rad.slice();
  for (let it = 0; it < 400; it++) { /* kecilkan gelembung yang saling menimpa: yang bernilai lebih kecil dulu, lalu semuanya bila perlu */
    let bad = null; for (let i = 0; i < rows.length && !bad; i++) for (let j = i + 1; j < rows.length; j++) { const p = at(i), q = at(j); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < rad[i] + rad[j] + 4) { bad = [i, j]; break; } }
    if (!bad) break; const j = bad[1];
    if (rad[j] > 0.55 * r0[j] && rad[j] > 20) rad[j] *= 0.95; else for (let k = 0; k < rad.length; k++) rad[k] = Math.max(16, rad[k] * 0.95);
  }
  rows.forEach((r, k) => {
    const rr = rad[k], big = rr >= 58, [cx, cy] = at(k);
    const b = el('div', { class: 'bb ' + cls[k] + (sel.size && !sel.has(r.i) ? ' dim' : ''), role: 'button', tabindex: 0, style: `left:${cx - rr}px;top:${cy - rr}px;width:${2 * rr}px;height:${2 * rr}px;--bf:${big ? Math.min(32, Math.round(rr / 3.4)) : 14}px;--sf:${big ? 12 : 10}px` }, el('b', { text: compact(r.x, mc) }), el('small', { text: ellipsis(r.v, big ? 16 : 10) }));
    b.addEventListener('click', () => toggle(dim, r.i, true)); b.addEventListener('pointermove', ev => showTip(ev, r.v, tipOf(r, mc))); b.addEventListener('pointerleave', hideTip);
    wrap.append(b);
  });
  body.append(wrap);
  tbl.head = [dim, mlabel(mc)]; tbl.push(...rows.map(r => [r.v, fmtM(r.s, r.c, mc)]));
};

/* ---------- kartu sorotan (Storytelling): kalimat dihitung dari data yang sedang tersaring ---------- */
R.hero = function (cfg, body, w, h, tbl) {
  const R_ = roles(), T = R_.T, mc = st.measure, m = mask(null), x = total(m, mc), cm = compMeasure(), A = cfg.dim || R_.A;
  cfg.titleOut = ' ';
  const g = T ? growth(mc, T) : null, avg = M[mc].agg === 'avg';
  const judul = !x.cnt ? 'Tidak ada data.' : g ? (g.pct >= 0 ? mlabel(mc) + ' terus bertumbuh.' : mlabel(mc) + ' sedang menurun.') : mlabel(mc) + ' ' + fmtM(x.sum, x.cnt, mc);
  const part = [];
  if (!x.cnt) part.push('Tidak ada data pada kombinasi saringan ini.');
  else {
    if (g) part.push(`${mlabel(mc)} ${g.lc} ${g.pct >= 0 ? 'naik' : 'turun'} ${pctA(g.pct)} dibanding ${g.lp}.`);
    const pcol = polCol();
    if (pcol && pcol !== mc && !avg) { const tp = total(m, pcol), r = scaled(tp.sum, pcol) / (scaled(x.sum, mc) || 1); if (isFinite(r)) part.push(`Rasio ${mlabel(pcol).toLowerCase()} terhadap ${mlabel(mc).toLowerCase()} berada di ${pctS(r)}.`); }
    const rows = groupRows(A, mc, m).sort((a, b) => b.x - a.x);
    if (rows.length) {
      const hi = rows[0], lo = rows[rows.length - 1], base = rows.reduce((a, q) => a + Math.max(0, q.s), 0);
      part.push(avg ? `${hi.v} tertinggi (${fmtM(hi.s, hi.c, mc)})` + (lo !== hi ? `, ${lo.v} terendah (${fmtM(lo.s, lo.c, mc)}).` : '.')
        : `${hi.v} memimpin dengan ${fmtM(hi.s, hi.c, mc)}` + (base > 0 && hi.s > 0 ? ` (${pctS(hi.s / base)} dari total)` : '') + (lo !== hi ? `; ${lo.v} terendah (${fmtM(lo.s, lo.c, mc)}).` : '.'));
    }
  }
  const box = el('div', { class: 'story', role: 'note' }, el('span', { class: 's-tag', text: 'Sorotan' }), el('b', { class: 's-judul', text: judul }), el('span', { class: 's-isi', text: part.join(' ') }), el('button', { class: 'pl', type: 'button', text: 'Lihat analisis', onclick: () => openDetail() }));
  body.append(box); tbl.head = ['Sorotan']; tbl.push([judul], [part.join(' ')]);
};

/* ---------- susunan tiap desain ---------- */
const SCENES = {
  executive: { nama: 'Executive Overview', side: true, areas: '"fin fin don feat" "tr tr tr seg"', cols: '1fr 1fr 1fr 1fr', rows: 'minmax(0,1.02fr) minmax(0,.98fr)', panels: [
    { area: 'fin', type: 'line', x: 'T', title: '' }, { area: 'don', type: 'donut', dim: 'A', foot: 1 }, { area: 'feat', type: 'feature', dim: 'L1' },
    { area: 'tr', type: 'feed', mode: 'table', recent: 1, n: 6, title: 'Baris terbesar · {p}' }, { area: 'seg', type: 'rank', style: 'avatar', dim: 'L2', n: 4 } ] },
  explorer: { nama: 'Analytics Explorer', side: true, areas: '"fin ship alrt" "sub tile feed"', cols: '1.5fr 1fr .78fr', rows: 'minmax(0,.9fr) minmax(0,1.1fr)', panels: [
    { area: 'fin', type: 'line', x: 'T' }, { area: 'ship', type: 'donut', dim: 'L3' }, { area: 'alrt', type: 'alerts', dim: 'sub', parent: 1 },
    { area: 'sub', type: 'rank', style: 'table', dim: 'sub', parent: 1, n: 8, title: '{d} teratas' }, { area: 'tile', type: 'tiles', dim: 'L1' }, { area: 'feed', type: 'feed', mode: 'list', recent: 1, n: 6, title: 'Aktivitas terbaru' } ] },
  story: { nama: 'Storytelling', areas: '"flow dots hero" "mix act bars"', cols: '420fr 430fr 490fr', rows: 'minmax(0,.78fr) minmax(0,1fr)', panels: [
    { area: 'flow', type: 'flow', x: 'T' }, { area: 'dots', type: 'dots', x: 'T' }, { area: 'hero', type: 'hero', dim: 'A', bare: 1 },
    { area: 'mix', type: 'rank', style: 'ticks', dim: 'sub', parent: 1, n: 6, title: 'Ke mana {m} mengalir' }, { area: 'act', type: 'feed', mode: 'list', recent: 1, n: 5, title: 'Aktivitas terbaru' }, { area: 'bars', type: 'bars12', x: 'T' } ] },
  bento: { nama: 'Bento', areas: '"stat stat stat bub bub" "stat stat stat reg prd"', cols: '1fr 1fr 1fr 1fr 1fr', rows: 'minmax(0,1fr) minmax(0,.9fr)', panels: [
    { area: 'stat', type: 'bars12', x: 'T', pair: 1, shape: 'pill' }, { area: 'bub', type: 'bubbles', dim: 'A' },
    { area: 'reg', type: 'rank', style: 'thin', dim: 'L1', n: 6 }, { area: 'prd', type: 'rank', style: 'num', dim: 'ent', n: 5, title: '{d} teratas' } ] }
};
function resolveScene(name) {
  const sc = SCENES[name], R_ = roles();
  const val_ = k => (k in R_ ? R_[k] : k);
  return ((S.scenes && S.scenes[name]) || sc.panels).map((p, k) => {
    let c = Object.assign({ id: 'sc' + k, size: 'med' }, p);
    if (p.x && !R_.T) { /* data tanpa kolom waktu: panel deret waktu diganti padanan kategorikal */
      const alt = { line: { type: 'bar', dims: [R_.A], title: '{m} per {d}' }, flow: { type: 'donut', dim: R_.A }, dots: { type: 'rank', style: 'thin', dim: R_.L1, n: 8 },
        bars12: { type: 'bar', dims: R_.parent ? [R_.parent, R_.sub] : [R_.sub], title: '{m} per {d}' } }[p.type];
      c = Object.assign({ id: c.id, size: c.size, area: p.area }, alt || {});
      return c;
    }
    if (p.dim) c.dim = val_(p.dim); if (p.x) c.x = val_(p.x); if (p.parent) c.parent = R_.parent && c.dim === R_.sub ? R_.parent : null;
    if (c.type === 'rank' && p.style === 'table' && !c.title) c.title = '{d} teratas';
    return c;
  });
}
/* ---------- rel navigasi (Executive) ---------- */
function buildRail() {
  const b = (n, tt, fn) => el('button', { class: 'rl', type: 'button', title: tt, 'aria-label': tt, onclick: fn }, ico(n, 20));
  rail.append(b('home', 'Halaman pertama', () => showPage(0)),
    b('grid', 'Halaman berikutnya', () => showPage((pageNo + 1) % PAGES.length)),
    b('list', 'Detail baris', () => openDetail()),
    b('sliders', 'Reset filter', () => { st.filters = {}; st.level = {}; renderAll(); }));
  const sp = el('span', { class: 'sp' }); rail.append(sp,
    b('moon', 'Tema terang/gelap', () => { const d = document.documentElement, cur = d.dataset.theme || 'light'; d.dataset.theme = cur === 'dark' ? 'light' : 'dark'; renderAll(); }));
}
