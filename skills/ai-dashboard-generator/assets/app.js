(function () {
'use strict';
const SRC = window.frameElement ? '' : '<!DOCTYPE html>' + document.documentElement.outerHTML; /* kerangka asli, dipakai untuk ekspor PDF */
const D = window.__DATA__, S = window.__SPEC__;
const N = D.n, C = D.cols;
const NS = 'http://www.w3.org/2000/svg';
const $ = (s, r) => (r || document).querySelector(s);
function el(t, a, ...k) {
  const e = document.createElement(t);
  for (const [x, y] of Object.entries(a || {})) {
    if (x === 'class') e.className = y; else if (x === 'text') e.textContent = y;
    else if (x.startsWith('on')) e.addEventListener(x.slice(2), y); else e.setAttribute(x, y);
  }
  for (const c of k) if (c != null) e.append(c);
  return e;
}
function sv(t, a, ...k) {
  const e = document.createElementNS(NS, t);
  for (const [x, y] of Object.entries(a || {})) e.setAttribute(x, y);
  for (const c of k) if (c != null) e.append(c);
  return e;
}
const M = {}; S.measures.forEach(m => M[m.col] = m);
const st = { measure: S.measures[0].col, filters: {}, role: '', level: {}, table: {}, sort: { col: null, dir: -1 }, q: '' };

/* ---------- angka ---------- */
function round2(v, d) { // v = jumlah berskala; hasil = sen (bulat), half-up menjauhi nol
  if (d <= 2) return v * Math.pow(10, 2 - d);
  const f = Math.pow(10, d - 2), a = Math.abs(v), q0 = (a - (a % f)) / f, r = a - q0 * f;
  const q = q0 + (r * 2 >= f ? 1 : 0);
  return v < 0 ? -q : q;
}
function grp(ip) { return String(ip).replace(/\B(?=(\d{3})+(?!\d))/g, S.locale === 'id' ? '.' : ','); }
function fmtCents(c, dec, m) {
  const neg = c < 0; c = Math.abs(c);
  const ip = Math.floor(c / 100), fp = c % 100;
  const ds = S.locale === 'id' ? ',' : '.';
  return (neg ? '-' : '') + ((m && m.prefix) || '') + grp(ip) + (dec ? ds + String(fp).padStart(2, '0') : '') + ((m && m.suffix) || '');
}
function decOf(mcol) { return Math.min(C[mcol].d, 2); }
function fmtM(sum, cnt, mcol) {
  const c = C[mcol], m = M[mcol];
  let v = m.agg === 'avg' ? (cnt ? sum / cnt : 0) : sum;
  const cents = m.agg === 'avg' ? Math.round(v / Math.pow(10, c.d - 2)) : round2(v, c.d);
  return fmtCents(cents, m.agg === 'avg' ? 2 : decOf(mcol), m);
}
function val(sum, cnt, mcol) { return M[mcol].agg === 'avg' ? (cnt ? sum / cnt : 0) : sum; }
function compact(v, mcol) {
  const c = C[mcol], x = v / Math.pow(10, c.d), a = Math.abs(x), id = S.locale === 'id';
  const p = (M[mcol].prefix || '');
  const f = (n, u) => (n % 1 ? n.toFixed(1).replace('.', id ? ',' : '.') : String(n)) + u;
  if (a >= 1e9) return p + f(x / 1e9, id ? ' M' : 'B');
  if (a >= 1e6) return p + f(x / 1e6, id ? ' jt' : 'M');
  if (a >= 1e3) return p + f(x / 1e3, id ? ' rb' : 'K');
  return p + (a % 1 ? x.toFixed(2).replace('.', id ? ',' : '.') : String(x));
}
function ticks(lo, hi, n) {
  lo = Math.min(lo, 0); hi = Math.max(hi, 0);
  if (hi === lo) hi = lo + 1;
  const raw = (hi - lo) / (n || 4), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  const a = Math.floor(lo / step) * step, t = [];
  for (let v = a; v <= hi + step * 0.999 && t.length < 12; v += step) t.push(+v.toFixed(10));
  return t;
}
/* ---------- penyaringan & agregasi ---------- */
function mask(ex) {
  const m = new Uint8Array(N).fill(1), fl = [];
  for (const c in st.filters) { const s = st.filters[c]; if (c !== ex && s.size) fl.push([C[c].i, s]); }
  if (st.role && S.rls) { const cc = C[S.rls.column]; fl.push([cc.i, new Set([cc.v.indexOf(st.role)])]); }
  for (const [arr, set] of fl) for (let r = 0; r < N; r++) if (m[r] && !set.has(arr[r])) m[r] = 0;
  return m;
}
function maskEx(exs) { // abaikan beberapa kolom
  const m = new Uint8Array(N).fill(1), fl = [];
  for (const c in st.filters) { const s = st.filters[c]; if (!exs.includes(c) && s.size) fl.push([C[c].i, s]); }
  if (st.role && S.rls) { const cc = C[S.rls.column]; fl.push([cc.i, new Set([cc.v.indexOf(st.role)])]); }
  for (const [arr, set] of fl) for (let r = 0; r < N; r++) if (m[r] && !set.has(arr[r])) m[r] = 0;
  return m;
}
function group(col, m, mcol) {
  const cc = C[col], mc = C[mcol], k = cc.v.length, sum = new Float64Array(k), cnt = new Float64Array(k);
  for (let r = 0; r < N; r++) if (m[r]) { const g = cc.i[r]; sum[g] += mc.a[r]; cnt[g]++; }
  return { sum, cnt };
}
function total(m, mcol) { let s = 0, c = 0; const a = C[mcol].a; for (let r = 0; r < N; r++) if (m[r]) { s += a[r]; c++; } return { sum: s, cnt: c }; }
function scopeText() {
  const p = [];
  for (const c in st.filters) { const s = st.filters[c]; if (s.size) p.push(c + ': ' + [...s].map(i => C[c].v[i]).join(', ')); }
  if (st.role) p.push('Peran ' + st.role);
  return p.join(' · ');
}
function toggle(col, idx, only) {
  const s = st.filters[col] || (st.filters[col] = new Set());
  if (only) { if (s.size === 1 && s.has(idx)) s.clear(); else { s.clear(); s.add(idx); } }
  else if (s.has(idx)) s.delete(idx); else s.add(idx);
  renderAll();
}
/* ---------- tooltip ---------- */
const tip = el('div', { id: 'tip', role: 'status' });
function showTip(ev, head, rows) {
  tip.replaceChildren();
  tip.append(el('div', { class: 't-head', text: head }));
  for (const [k, v, color] of rows) {
    const r = el('div', { class: 't-row' });
    if (color) r.append(el('i', { style: 'background:' + color }));
    r.append(el('b', { text: v }), el('span', { text: k }));
    tip.append(r);
  }
  tip.style.display = 'block';
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  tip.style.transform = `translate(${Math.max(8, x)}px,${Math.max(8, y)}px)`;
}
function hideTip() { tip.style.display = 'none'; }
const slot = i => 'var(--s' + ((i % 8) + 1) + ')';
function serCol(b, n) { // <=8 seri: slot kategorikal tetap; >8 seri berurutan: rampa satu rona terang->gelap
  if (n <= 8) return slot(b);
  const t = n < 2 ? 0 : b / (n - 1);
  return t < 0.5 ? `color-mix(in srgb, var(--s1) ${Math.round(45 + t * 2 * 55)}%, white)` : `color-mix(in srgb, var(--s1) ${Math.round(100 - (t - 0.5) * 2 * 40)}%, black)`;
}
function ellipsis(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
function endPath(x, y, w, h, side) {
  const r = Math.max(0, Math.min(4, w / 2, h / 2));
  if (w <= 0 || h <= 0) return '';
  if (side === 'r') return `M${x} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x}Z`;
  if (side === 'l') return `M${x + w} ${y}H${x + r}A${r} ${r} 0 0 0 ${x} ${y + r}V${y + h - r}A${r} ${r} 0 0 0 ${x + r} ${y + h}H${x + w}Z`;
  if (side === 't') return `M${x} ${y + h}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h}Z`;
  return `M${x} ${y}V${y + h - r}A${r} ${r} 0 0 0 ${x + r} ${y + h}H${x + w - r}A${r} ${r} 0 0 0 ${x + w} ${y + h - r}V${y}Z`;
}
const polar = mc => !!M[mc].polarity;
const mlabel = mc => M[mc].label || mc;

/* ---------- grafik ---------- */
const R = {};
R.area = function (cfg, body, w, h, tbl) {
  const col = cfg.x, cc = C[col], mc = cfg.measure || st.measure;
  const m = maskEx([col, cfg.series].filter(Boolean));
  const n = cc.v.length;
  const series = cfg.series ? C[cfg.series].v.map((_, i) => i).slice(0, 8) : [null];
  if (cfg.series) { const lg = legend(series.map(si => [C[cfg.series].v[si], slot(si)])); body.append(lg); h = Math.max(60, body.clientHeight - lg.offsetHeight - 2); }
  const ys = series.map(() => new Float64Array(n)), cnts = series.map(() => new Float64Array(n));
  const mcA = C[mc].a, sI = cfg.series ? C[cfg.series].i : null;
  for (let r = 0; r < N; r++) if (m[r]) { const si = sI ? sI[r] : 0; if (si >= series.length) continue; ys[si][cc.i[r]] += mcA[r]; cnts[si][cc.i[r]]++; }
  const vals = ys.map((a, s) => Array.from(a, (x, i) => val(x, cnts[s][i], mc)));
  let lo = 0, hi = 0; vals.forEach(a => a.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
  const tk = ticks(lo, hi, Math.max(2, Math.floor(h / 50))); lo = tk[0]; hi = tk[tk.length - 1];
  const pl = 52, pr = 16, pt = 12, pb = 26, pw = w - pl - pr, ph = h - pt - pb;
  const X = i => pl + (n < 2 ? pw / 2 : pw * i / (n - 1)), Y = v => pt + ph * (1 - (v - lo) / (hi - lo));
  const svg = sv('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': cfg.title || '' });
  tk.forEach(t => {
    svg.append(sv('line', { x1: pl, x2: w - pr, y1: Y(t), y2: Y(t), class: t === 0 ? 'axis' : 'grid' }));
    const tx = sv('text', { x: pl - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }); tx.textContent = compact(t, mc); svg.append(tx);
  });
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 56))));
  for (let i = 0; i < n; i += every) { const tx = sv('text', { x: X(i), y: h - 8, 'text-anchor': 'middle', class: 'tick' }); tx.textContent = cc.v[i]; svg.append(tx); }
  const sel = st.filters[col];
  series.forEach((si, s) => {
    const color = slot(si == null ? 0 : si);
    const pts = vals[s].map((v, i) => `${X(i)},${Y(v)}`);
    if (!cfg.series && n > 1) svg.append(sv('path', { d: `M${X(0)},${Y(0)}L${pts.join('L')}L${X(n - 1)},${Y(0)}Z`, fill: color, opacity: 0.1 }));
    svg.append(sv('path', { d: 'M' + pts.join('L'), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const li = n - 1;
    svg.append(sv('circle', { cx: X(li), cy: Y(vals[s][li]), r: 4, fill: color, stroke: 'var(--surface)', 'stroke-width': 2 }));
  });
  if (sel && sel.size) sel.forEach(i => svg.append(sv('circle', { cx: X(i), cy: Y(vals[0][i]), r: 5, fill: 'var(--surface)', stroke: 'var(--text)', 'stroke-width': 2 })));
  const cross = sv('line', { y1: pt, y2: pt + ph, class: 'cross', style: 'display:none' }); svg.append(cross);
  const hit = sv('rect', { x: pl, y: pt, width: pw, height: ph, fill: 'transparent', style: 'cursor:pointer' });
  const idxAt = ev => { const b = svg.getBoundingClientRect(); const px = ev.clientX - b.left; return Math.max(0, Math.min(n - 1, Math.round(n < 2 ? 0 : (px - pl) / pw * (n - 1)))); };
  hit.addEventListener('pointermove', ev => {
    const i = idxAt(ev); cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.style.display = '';
    showTip(ev, cc.v[i], series.map((si, s) => [cfg.series ? C[cfg.series].v[si] : mlabel(mc), fmtM(ys[s][i], cnts[s][i], mc), slot(si == null ? 0 : si)]));
  });
  hit.addEventListener('pointerleave', () => { cross.style.display = 'none'; hideTip(); });
  hit.addEventListener('click', ev => toggle(col, idxAt(ev), true));
  svg.append(hit); body.append(svg);
  tbl.push(...cc.v.map((v, i) => [v, ...series.map((_, s) => fmtM(ys[s][i], cnts[s][i], mc))]));
  tbl.head = [col, ...series.map(si => cfg.series ? C[cfg.series].v[si] : mlabel(mc))];
};
function legend(items) {
  const d = el('div', { class: 'legend' });
  if (items.length > 8) { // seri berurutan: satu pita gradasi, bukan belasan butir
    d.classList.add('ramp');
    d.append(el('span', { text: items[0][0] }), el('i', { class: 'rampbar', style: `background:linear-gradient(90deg,${items[0][1]},${items[Math.floor(items.length / 2)][1]},${items[items.length - 1][1]})` }), el('span', { text: items[items.length - 1][0] }));
    return d;
  }
  items.forEach(([t, c]) => d.append(el('span', {}, el('i', { style: 'background:' + c }), t)));
  return d;
}
R.bar = function (cfg, body, w, h, tbl) {
  const dims = cfg.dims || [cfg.dim], lv = Math.min(st.level[cfg.id] || 0, dims.length - 1), col = dims[lv], cc = C[col];
  const mc = cfg.measure || st.measure, m = mask(col);
  const g = group(col, m, mc);
  let rows = cc.v.map((v, i) => ({ i, v: v === '' ? '(kosong)' : v, s: g.sum[i], c: g.cnt[i], x: val(g.sum[i], g.cnt[i], mc) })).filter(r => r.c > 0 && (!cfg.only || cfg.only.has(r.i)));
  const natural = cfg.sort === 'natural';
  if (!natural) rows.sort((a, b) => b.x - a.x);
  const n = cfg.n || 12, total_n = rows.length;
  if (rows.length > n) { rows = rows.slice(0, n); h -= 20; }
  const sel = st.filters[col] || new Set();
  let lo = 0, hi = 0; rows.forEach(r => { lo = Math.min(lo, r.x); hi = Math.max(hi, r.x); });
  const tk = ticks(lo, hi, w < 340 ? 2 : w < 480 ? 3 : 4); lo = tk[0]; hi = tk[tk.length - 1];
  const labW = Math.min(150, Math.max(70, 6.4 * Math.max(...rows.map(r => Math.min(r.v.length, 22)), 6) + 8)), pl = labW + 8, pr = 64, pb = 22; let pt = 6;
  const pw = w - pl - pr, ph = h - pt - pb, rh = Math.min(44, ph / Math.max(1, rows.length)), bt = Math.min(24, rh * 0.6);
  const X = v => pl + pw * (v - lo) / (hi - lo);
  pt += Math.max(0, (ph - rh * rows.length) / 2);
  const svg = sv('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': cfg.title || '' });
  tk.forEach(t => {
    svg.append(sv('line', { x1: X(t), x2: X(t), y1: pt, y2: pt + rh * rows.length, class: t === 0 ? 'axis' : 'grid' }));
    const tx = sv('text', { x: X(t), y: pt + rh * rows.length + 14, 'text-anchor': 'middle', class: 'tick' }); tx.textContent = compact(t, mc); svg.append(tx);
  });
  rows.forEach((r, k) => {
    const y = pt + k * rh + (rh - bt) / 2, x0 = X(0), x1 = X(r.x), neg = r.x < 0;
    const on = !sel.size || sel.has(r.i);
    const grp_ = sv('g', { class: 'mark' + (on ? '' : ' dim'), tabindex: 0, role: 'button', 'aria-label': r.v + ' ' + fmtM(r.s, r.c, mc) });
    const lab = sv('text', { x: labW, y: y + bt / 2 + 4, 'text-anchor': 'end', class: 'cat' }); lab.textContent = ellipsis(r.v, 24);
    const path = sv('path', { d: endPath(Math.min(x0, x1), y, Math.abs(x1 - x0), bt, neg ? 'l' : 'r'), fill: neg && polar(mc) ? 'var(--neg)' : 'var(--s1)' });
    const vl = sv('text', { x: neg ? x1 - 6 : x1 + 6, y: y + bt / 2 + 4, 'text-anchor': neg ? 'end' : 'start', class: 'val' }); vl.textContent = compact(r.x, mc);
    const hit = sv('rect', { x: 0, y: pt + k * rh, width: w, height: rh, fill: 'transparent', style: 'cursor:pointer' });
    grp_.append(lab, path, vl, hit);
    hit.addEventListener('pointermove', ev => showTip(ev, r.v, [[mlabel(mc), fmtM(r.s, r.c, mc)], ['Baris', grp(r.c)]]));
    hit.addEventListener('pointerleave', hideTip);
    hit.addEventListener('click', () => toggle(col, r.i, true));
    hit.addEventListener('dblclick', () => { st.filters[col] = new Set([r.i]); renderAll(); openDetail(); });
    grp_.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(col, r.i, true); } });
    svg.append(grp_);
  });
  body.append(svg);
  if (total_n > rows.length) body.append(el('div', { class: 'note', text: `${rows.length} teratas dari ${total_n}` }));
  tbl.head = [col, mlabel(mc)];
  tbl.push(...rows.map(r => [r.v, fmtM(r.s, r.c, mc)]));
  const bc = body.parentElement.querySelector('.crumb');
  if (bc && dims.length > 1) bc.textContent = dims.map((d, i) => i === lv ? '[' + d + ']' : d).join(' › ');
};
R.column_group = function (cfg, body, w, h, tbl) {
  const xc = C[cfg.x], sc = C[cfg.series], mc = cfg.measure || st.measure, horiz = cfg.orientation === 'h';
  const nsAll = sc.v.length, m = maskEx([cfg.x, cfg.series]), nx = xc.v.length, ns = Math.min(nsAll, 12);
  { const lg = legend(Array.from({ length: ns }, (_, b) => [sc.v[b], serCol(b, ns)])); body.append(lg); h = Math.max(60, body.clientHeight - lg.offsetHeight - 2); }
  const sum = Array.from({ length: nx }, () => new Float64Array(ns)), cnt = Array.from({ length: nx }, () => new Float64Array(ns));
  for (let r = 0; r < N; r++) if (m[r]) { const s = sc.i[r]; if (s >= ns) continue; sum[xc.i[r]][s] += C[mc].a[r]; cnt[xc.i[r]][s]++; }
  const V = (a, b) => val(sum[a][b], cnt[a][b], mc);
  let lo = 0, hi = 0; for (let a = 0; a < nx; a++) for (let b = 0; b < ns; b++) { lo = Math.min(lo, V(a, b)); hi = Math.max(hi, V(a, b)); }
  const tk = ticks(lo, hi, w < 340 ? 2 : w < 480 ? 3 : 4); lo = tk[0]; hi = tk[tk.length - 1];
  const svg = sv('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': cfg.title || '' });
  const sel = st.filters[cfg.x] || new Set();
  if (!horiz) {
    const pl = 48, pr = 8, pt = 8, pb = 24, pw = w - pl - pr, ph = h - pt - pb, band = pw / nx, bw = Math.max(2, Math.min(18, (band * 0.84 - (ns - 1) * 2) / ns));
    const Y = v => pt + ph * (1 - (v - lo) / (hi - lo));
    tk.forEach(t => { svg.append(sv('line', { x1: pl, x2: w - pr, y1: Y(t), y2: Y(t), class: t === 0 ? 'axis' : 'grid' })); const tx = sv('text', { x: pl - 6, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }); tx.textContent = compact(t, mc); svg.append(tx); });
    for (let a = 0; a < nx; a++) {
      const gw = ns * bw + (ns - 1) * 2, x0 = pl + a * band + (band - gw) / 2, on = !sel.size || sel.has(a);
      const g = sv('g', { class: 'mark' + (on ? '' : ' dim') });
      for (let b = 0; b < ns; b++) {
        const v = V(a, b), y0 = Y(0), y1 = Y(v), neg = v < 0;
        g.append(sv('path', { d: endPath(x0 + b * (bw + 2), Math.min(y0, y1), bw, Math.abs(y1 - y0), neg ? 'b' : 't'), fill: slot(b) }));
      }
      const hit = sv('rect', { x: pl + a * band, y: pt, width: band, height: ph, fill: 'transparent', style: 'cursor:pointer' });
      hit.addEventListener('pointermove', ev => showTip(ev, xc.v[a], Array.from({ length: ns }, (_, b) => [sc.v[b], fmtM(sum[a][b], cnt[a][b], mc), serCol(b, ns)])));
      hit.addEventListener('pointerleave', hideTip); hit.addEventListener('click', () => toggle(cfg.x, a, true));
      g.append(hit); svg.append(g);
      if (band > 30 || a % 2 === 0) { const tx = sv('text', { x: pl + a * band + band / 2, y: h - 7, 'text-anchor': 'middle', class: 'tick' }); tx.textContent = band < 56 ? xc.v[a].slice(0, 3) : xc.v[a]; svg.append(tx); }
    }
  } else {
    const labW = Math.min(150, Math.max(50, 6.4 * Math.max(...xc.v.map(x => x.length), 4) + 6)), pl = labW + 8, pr = 14, pt = 4, pb = 22, pw = w - pl - pr, ph = h - pt - pb, band = ph / nx, bh = Math.max(2, Math.min(14, (band * 0.86 - (ns - 1) * 2) / ns));
    const X = v => pl + pw * (v - lo) / (hi - lo);
    tk.forEach(t => { svg.append(sv('line', { x1: X(t), x2: X(t), y1: pt, y2: pt + ph, class: t === 0 ? 'axis' : 'grid' })); const tx = sv('text', { x: X(t), y: h - 6, 'text-anchor': 'middle', class: 'tick' }); tx.textContent = compact(t, mc); svg.append(tx); });
    for (let a = 0; a < nx; a++) {
      const gh = ns * bh + (ns - 1) * 2, y0 = pt + a * band + (band - gh) / 2, on = !sel.size || sel.has(a);
      const g = sv('g', { class: 'mark' + (on ? '' : ' dim') });
      for (let b = 0; b < ns; b++) { const v = V(a, b), x0 = X(0), x1 = X(v); g.append(sv('path', { d: endPath(Math.min(x0, x1), y0 + b * (bh + 2), Math.abs(x1 - x0), bh, v < 0 ? 'l' : 'r'), fill: serCol(b, ns) })); }
      const tx = sv('text', { x: labW, y: pt + a * band + band / 2 + 4, 'text-anchor': 'end', class: 'cat' }); tx.textContent = xc.v[a]; g.append(tx);
      const hit = sv('rect', { x: 0, y: pt + a * band, width: w, height: band, fill: 'transparent', style: 'cursor:pointer' });
      hit.addEventListener('pointermove', ev => showTip(ev, xc.v[a], Array.from({ length: ns }, (_, b) => [sc.v[b], fmtM(sum[a][b], cnt[a][b], mc), serCol(b, ns)])));
      hit.addEventListener('pointerleave', hideTip); hit.addEventListener('click', () => toggle(cfg.x, a, true));
      g.append(hit); svg.append(g);
    }
  }
  body.append(svg);
  tbl.head = [cfg.x, ...Array.from({ length: ns }, (_, b) => sc.v[b])];
  for (let a = 0; a < nx; a++) tbl.push([xc.v[a], ...Array.from({ length: ns }, (_, b) => fmtM(sum[a][b], cnt[a][b], mc))]);
};
R.matrix = function (cfg, body, w, h, tbl) {
  const rc = C[cfg.rows], cc = C[cfg.cols], mc = cfg.measure || st.measure;
  const m = maskEx([cfg.rows, cfg.cols]), nr = rc.v.length, nc = Math.min(cc.v.length, 10);
  const sum = Array.from({ length: nr }, () => new Float64Array(nc)), cnt = Array.from({ length: nr }, () => new Float64Array(nc));
  const rs = new Float64Array(nr), rn = new Float64Array(nr), cs = new Float64Array(nc), cn = new Float64Array(nc); let ts = 0, tn = 0;
  for (let r = 0; r < N; r++) if (m[r]) { const a = rc.i[r], b = cc.i[r]; if (b >= nc) continue; const x = C[mc].a[r]; sum[a][b] += x; cnt[a][b]++; rs[a] += x; rn[a]++; cs[b] += x; cn[b]++; ts += x; tn++; }
  let mx = 0; for (let a = 0; a < nr; a++) for (let b = 0; b < nc; b++) mx = Math.max(mx, Math.abs(val(sum[a][b], cnt[a][b], mc)));
  const t = el('table', { class: 'matrix' });
  const hr = el('tr', {}, el('th', { text: cfg.rows }));
  for (let b = 0; b < nc; b++) hr.append(el('th', { text: cc.v[b], class: 'num' }));
  hr.append(el('th', { text: 'Total', class: 'num' })); t.append(el('thead', {}, hr));
  const tb = el('tbody');
  const selR = st.filters[cfg.rows] || new Set(), selC = st.filters[cfg.cols] || new Set();
  for (let a = 0; a < nr; a++) {
    const tr = el('tr', {}, el('th', { text: rc.v[a], class: selR.has(a) ? 'on' : '' }));
    for (let b = 0; b < nc; b++) {
      const v = val(sum[a][b], cnt[a][b], mc), td = el('td', { class: 'num cell', text: cnt[a][b] ? fmtM(sum[a][b], cnt[a][b], mc) : '–' });
      const k = mx ? Math.abs(v) / mx : 0;
      td.style.background = `color-mix(in srgb, ${v < 0 && polar(mc) ? 'var(--neg)' : 'var(--s1)'} ${Math.round(k * 55)}%, transparent)`;
      if (selR.has(a) && selC.has(b)) td.classList.add('on');
      td.addEventListener('click', () => { st.filters[cfg.rows] = new Set([a]); st.filters[cfg.cols] = new Set([b]); renderAll(); });
      td.addEventListener('pointermove', ev => showTip(ev, rc.v[a] + ' × ' + cc.v[b], [[mlabel(mc), cnt[a][b] ? fmtM(sum[a][b], cnt[a][b], mc) : 'tidak ada data']]));
      td.addEventListener('pointerleave', hideTip);
      tr.append(td);
    }
    tr.append(el('td', { class: 'num tot', text: fmtM(rs[a], rn[a], mc) })); tb.append(tr);
  }
  const fr = el('tr', { class: 'foot' }, el('th', { text: 'Total' }));
  for (let b = 0; b < nc; b++) fr.append(el('td', { class: 'num tot', text: fmtM(cs[b], cn[b], mc) }));
  fr.append(el('td', { class: 'num tot', text: fmtM(ts, tn, mc) })); tb.append(fr); t.append(tb);
  body.append(el('div', { class: 'scroll' }, t));
  tbl.head = [cfg.rows, ...Array.from({ length: nc }, (_, b) => cc.v[b])];
  for (let a = 0; a < nr; a++) tbl.push([rc.v[a], ...Array.from({ length: nc }, (_, b) => fmtM(sum[a][b], cnt[a][b], mc))]);
};
/*@@SCENES@@*/
/* ---------- kerangka ---------- */
const root = $('#app');
const head = el('header', { class: 'bar glass' });
const filters = el('section', { class: 'filters' });
const kpis = el('section', { class: 'kpis' });
const grid = el('main', { class: 'grid' });
const drawer = el('aside', { class: 'drawer glass', 'aria-hidden': 'true' });
const rail = el('nav', { class: 'rail', 'aria-label': 'Navigasi' });
root.append(rail, head, filters, kpis, grid, drawer, tip);
const titleBox = el('div', { class: 'ttl' }, el('h1', { text: S.title }), el('p', { text: S.subtitle || '' }));
const slicerBox = el('div', { class: 'slicers' });
const actions = el('div', { class: 'actions' });
const scopeEl = el('div', { class: 'scope' });
head.append(titleBox, actions);
filters.append(slicerBox, scopeEl);
function buildSlicers() {
  S.slicers.forEach(col => {
    const cc = C[col];
    const box = el('div', { class: 'slicer', 'data-col': col }, el('label', { text: col }));
    if (cc.v.length <= 5) {
      const row = el('div', { class: 'seg', role: 'group', 'aria-label': col });
      cc.v.forEach((v, i) => row.append(el('button', { class: 'chip', type: 'button', 'data-i': i, text: v, onclick: () => toggle(col, i, false) })));
      box.append(row);
    } else {
      const det = el('details', { class: 'pop' }, el('summary', { text: 'Semua' }));
      const list = el('div', { class: 'poplist glass' });
      cc.v.forEach((v, i) => list.append(el('label', {}, el('input', { type: 'checkbox', 'data-i': i, onchange: () => toggle(col, i, false) }), v)));
      det.append(list); box.append(det);
    }
    slicerBox.append(box);
  });
}
function syncSlicers() {
  slicerBox.querySelectorAll('.slicer').forEach(b => {
    const col = b.dataset.col, s = st.filters[col] || new Set();
    b.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', s.has(+c.dataset.i)));
    b.querySelectorAll('input').forEach(c => c.checked = s.has(+c.dataset.i));
    const sm = b.querySelector('summary'); if (sm) sm.textContent = s.size ? (s.size === 1 ? C[col].v[[...s][0]] : s.size + ' dipilih') : 'Semua';
  });
}
function buildActions() {
  actions.append(el('button', { class: 'btn', type: 'button', text: 'Reset', onclick: () => { st.filters = {}; st.level = {}; renderAll(); } }));
  actions.append(el('button', { class: 'btn', type: 'button', text: 'Detail', onclick: () => openDetail() }));
  if (S.rls) {
    const sel = el('select', { 'aria-label': 'Peran RLS' }, el('option', { value: '', text: 'Peran: Semua' }));
    S.rls.roles.forEach(r => sel.append(el('option', { value: r, text: 'Peran: ' + r })));
    sel.addEventListener('change', () => { st.role = sel.value; renderAll(); }); actions.append(sel);
  }
  if (S.tombol_pdf !== false) actions.append(el('button', { class: 'btn pdf-btn', type: 'button', title: 'Simpan semua halaman sebagai PDF (pilih "Simpan sebagai PDF" pada dialog cetak)', text: 'Ekspor PDF', onclick: e => exportPdf(e.currentTarget) }));
  const pick = el('select', { class: 'desain-pick', 'aria-label': 'Desain' }, ...Object.entries(DESAIN).map(([k, v]) => el('option', { value: k, text: v.nama })));
  pick.value = desain;
  pick.addEventListener('change', () => setDesain(pick.value)); actions.append(pick);
  actions.append(el('button', { class: 'btn', type: 'button', 'aria-label': 'Tema', text: 'Tema', onclick: () => { const d = document.documentElement; const cur = d.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); d.dataset.theme = cur === 'dark' ? 'light' : 'dark'; renderAll(); } }));
}
const kpiEls = [];
function buildKpis() {
  S.measures.forEach(m => {
    const t = el('button', { class: 'kpi glass', type: 'button', onclick: () => { st.measure = m.col; renderAll(); } },
      el('span', { class: 'k-ic' }, ico(mIcon(m.col), 17)), el('span', { class: 'k-l', text: m.label || m.col }), el('b', { class: 'k-v' }), el('span', { class: 'k-s' }));
    kpis.append(t); kpiEls.push([m, t]);
  });
  /* hitungan (baris, unik) ditampilkan sebagai teks pendamping judul, bukan kartu, agar halaman tidak padat */
}
function persen(v) { return v.toFixed(1).replace('.', S.locale === 'id' ? ',' : '.'); }
function renderKpis() {
  const m = mask(null);
  let rows = 0; for (let r = 0; r < N; r++) rows += m[r];
  const info = [];
  (S.counts || []).forEach(c => {
    if (c.distinct) { const set = new Set(), cc = C[c.distinct]; for (let r = 0; r < N; r++) if (m[r]) set.add(cc.i[r]); info.push(grp(set.size) + ' ' + c.label); }
    else info.push(grp(rows) + ' ' + c.label);
  });
  $('p', titleBox).textContent = info.join(' · ');
  kpiEls.forEach(([cfg, t]) => {
    if (cfg.col) {
      const x = total(m, cfg.col);
      $('.k-v', t).textContent = fmtM(x.sum, x.cnt, cfg.col);
      const dl = deltaText(cfg.col, roles().T), ks = $('.k-s', t);
      ks.textContent = dl ? dl.txt + ' vs ' + dl.lp : (cfg.agg === 'avg' ? 'rata-rata' : 'jumlah');
      ks.classList.toggle('up', !!dl && dl.cls === 'up'); ks.classList.toggle('dn', !!dl && dl.cls === 'dn');
      t.dataset.ico = mIcon(cfg.col);
      t.classList.toggle('active', cfg.col === st.measure);
      t.setAttribute('aria-pressed', cfg.col === st.measure);
    }
  });
  scopeEl.textContent = scopeText() || '';
}
const cards = [];
const PAGES = S.pages && S.pages.length ? S.pages : [{ title: 'Ringkasan', charts: S.charts }];
const LAYOUTS = { a: 'Ringkasan atas', b: 'Ringkasan kanan', c: 'Ringkasan bawah', d: 'Fokus satu grafik', e: 'Panel padat' };
const DESAIN = { executive: { nama: 'Executive Overview', layout: 'a' }, explorer: { nama: 'Analytics Explorer', layout: 'e' }, story: { nama: 'Storytelling', layout: 'a' }, bento: { nama: 'Bento', layout: 'a' } };
const KLASIK = !!S.klasik;
let desain = DESAIN[S.desain] ? S.desain : 'executive';
document.documentElement.dataset.desain = desain;
let pageNo = 0, layout = LAYOUTS[S.layout] ? S.layout : DESAIN[desain].layout;
const tabs = el('nav', { class: 'tabs', 'aria-label': 'Halaman laporan' });
function showPage(i, keep) {
  pageNo = i;
  const p = PAGES[i];
  if (p.measure && !keep) st.measure = p.measure;
  if (!keep) st.level = {};
  closeExpand();
  cards.forEach(c => c.ro.disconnect());
  cards.length = 0; grid.replaceChildren();
  buildCharts(KLASIK ? p.charts : resolveScene(desain));
  applyLayout();
  tabs.querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-pressed', k === i); });
  renderAll();
}
function buildTabs() {
  if (PAGES.length < 2) return;
  PAGES.forEach((p, i) => tabs.append(el('button', { class: 'chip', type: 'button', text: p.title, onclick: () => showPage(i) })));
  head.insertBefore(tabs, actions);
}
function applyLayout() {
  root.dataset.layout = KLASIK ? layout : DESAIN[desain].layout;
  if (!KLASIK) {
    const sc = SCENES[desain];
    grid.style.setProperty('grid-template-areas', sc.areas); grid.style.setProperty('grid-template-columns', sc.cols); grid.style.setProperty('grid-template-rows', sc.rows);
    cards.forEach(c => { c.card.style.gridArea = c.cfg.area; c.card.classList.toggle('bare', !!c.cfg.bare); c.card.dataset.type = c.cfg.type; });
    return;
  }
  let span = 0;
  const n = cards.length;
  cards.forEach((c, k) => {
    let sz = { wide: 8, med: 4, half: 6, full: 12 }[c.cfg.size || 'med'];
    if (layout === 'd') sz = k === 0 ? 12 : 12 / Math.min(4, n - 1);
    c.card.style.gridColumn = `span ${sz}`;
    span += sz;
  });
  const rows = Math.max(1, Math.ceil(span / 12));
  grid.style.setProperty('--rows', rows);
  grid.style.removeProperty('--rows-tpl');
  if (rows === 2) grid.style.setProperty('--rows-tpl', layout === 'd' ? 'minmax(var(--row-min,200px),1.35fr) minmax(var(--row-min,200px),1fr)' : 'minmax(var(--row-min,200px),.85fr) minmax(var(--row-min,200px),1.15fr)');
}
function setLayout(t) { if (!LAYOUTS[t]) return; layout = t; applyLayout(); renderAll(); }
function setDesain(d) {
  if (!DESAIN[d]) return;
  desain = d; document.documentElement.dataset.desain = d;
  const s = $('.desain-pick', actions); if (s) s.value = d;
  layout = DESAIN[d].layout; _roles = null;
  if (KLASIK) { applyLayout(); renderAll(); } else showPage(pageNo, true);
}
function buildCharts(list) {
  list.forEach(cfg => {
    cfg.id = cfg.id || ('c' + cards.length);
    const card = el('section', { class: 'card glass' });
    const hd = el('div', { class: 'c-head' }, el('h2', {}), el('span', { class: 'crumb' }));
    const tools = el('div', { class: 'c-tools' });
    if (cfg.type === 'bar' && (cfg.dims || []).length > 1) {
      tools.append(el('button', { class: 'mini', type: 'button', title: 'Naik satu tingkat', text: '↑', onclick: () => { st.level[cfg.id] = Math.max(0, (st.level[cfg.id] || 0) - 1); renderAll(); } }));
      tools.append(el('button', { class: 'mini', type: 'button', title: 'Turun ke tingkat berikut (untuk batang terpilih)', text: '↓', onclick: () => {
        const lv = st.level[cfg.id] || 0, col = cfg.dims[lv], s = st.filters[col];
        if (lv < cfg.dims.length - 1 && s && s.size === 1) { st.level[cfg.id] = lv + 1; renderAll(); } } }));
    }
    const xDims = cfg.type === 'top' ? [cfg.dim] : (cfg.dims || [cfg.dim]), xN = cfg.n || (cfg.type === 'top' ? 10 : 12);
    if ((cfg.type === 'bar' || cfg.type === 'top') && Math.max(...xDims.map(d => (C[d] ? C[d].v.length : 0))) > xN) tools.append(el('button', { class: 'mini', type: 'button', title: 'Perluas: tampilkan semua data', 'aria-label': 'Perluas grafik', text: '⤢', onclick: () => openExpand(cfg.id) }));
    tools.append(el('button', { class: 'mini', type: 'button', title: 'Tabel / grafik', text: '☷', onclick: () => { st.table[cfg.id] = !st.table[cfg.id]; renderChart(c); } }));
    hd.append(tools);
    const body = el('div', { class: 'c-body' });
    card.append(hd, body); grid.append(card);
    const c = { cfg, card, body, hd };
    cards.push(c);
    c.ro = new ResizeObserver(() => renderChart(c)); c.ro.observe(body);
  });
}
function renderChart(c) {
  const { cfg, body, card } = c;
  const w = Math.floor(body.clientWidth), h = Math.floor(body.clientHeight);
  if (w < 40 || h < 40) return;
  const mc = cfg.measure || st.measure;
  const base = (cfg.title || '{m} per {d}').replace('{m}', mlabel(mc)).replace('{d}', cfg.x || (cfg.dims ? cfg.dims[Math.min(st.level[cfg.id] || 0, cfg.dims.length - 1)] : cfg.dim) || cfg.rows || '');
  $('h2', card).textContent = base;
  body.replaceChildren(); hideTip();
  const tbl = []; tbl.head = [];
  const tmp = el('div'); tmp.style.display = 'none';
  const holder = el('div', { class: 'plot' }); body.append(holder);
  const fn = R[cfg.type === 'top' ? 'bar' : cfg.type];
  const cc = cfg.type === 'top' ? Object.assign({}, cfg, { dims: [cfg.dim], n: cfg.n || 10 }) : cfg;
  fn(cc, holder, w, Math.max(60, h), tbl);
  if (cc.titleOut != null) $('h2', card).textContent = cc.titleOut;
  if (st.table[cfg.id]) {
    holder.style.display = 'none';
    const t = el('table', { class: 'data' }, el('thead', {}, el('tr', {}, ...tbl.head.map(x => el('th', { text: x })))));
    const tb = el('tbody'); tbl.forEach(r => tb.append(el('tr', {}, ...r.map(x => el('td', { text: x }))))); t.append(tb);
    body.append(el('div', { class: 'scroll' }, t));
  }
}
/* ---------- perluas grafik (pop-up semua data) ---------- */
const xBack = el('div', { class: 'xback', 'aria-hidden': 'true' });
const xBox = el('div', { class: 'xmodal glass', role: 'dialog', 'aria-modal': 'true' });
xBack.append(xBox); root.append(xBack);
xBack.addEventListener('click', e => { if (e.target === xBack) closeExpand(); });
let xId = null, xQ = '';
function openExpand(id) { xId = id; xQ = ''; xBack.classList.add('open'); xBack.setAttribute('aria-hidden', 'false'); renderExpand(); }
function closeExpand() { xId = null; xBack.classList.remove('open'); xBack.setAttribute('aria-hidden', 'true'); xBox.replaceChildren(); hideTip(); }
function renderExpand() {
  if (!xId) return;
  const c = cards.find(k => k.cfg.id === xId); if (!c) return;
  const cfg = c.cfg, dims = cfg.type === 'top' ? [cfg.dim] : (cfg.dims || [cfg.dim]);
  const col = dims[Math.min(st.level[cfg.id] || 0, dims.length - 1)], mc = cfg.measure || st.measure;
  const title = $('h2', c.card).textContent;
  const scroll = el('div', { class: 'scroll xscroll' });
  const note = el('span', { class: 'note' });
  const search = el('input', { type: 'search', placeholder: 'Cari ' + col + '…', value: xQ, oninput: e => { xQ = e.target.value; draw(); const i = $('input[type=search]', xBox); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } });
  xBox.replaceChildren(
    el('div', { class: 'd-head' }, el('h2', { text: title }), el('button', { class: 'mini', type: 'button', title: 'Tutup', 'aria-label': 'Tutup', text: '×', onclick: closeExpand })),
    el('div', { class: 'd-tools' }, search, note), scroll);
  function draw() {
    scroll.replaceChildren(); hideTip();
    const w = Math.max(300, Math.floor(scroll.clientWidth) - 4);
    const q = xQ.trim().toLowerCase();
    const cc = Object.assign({}, cfg, { type: 'bar', dims: [col], dim: col, n: 100000 });
    const keep = q ? new Set(C[col].v.map((v, i) => v.toLowerCase().includes(q) ? i : -1).filter(i => i >= 0)) : null;
    const nRows = keep ? keep.size : C[col].v.length;
    const holder = el('div', { class: 'plot' }); scroll.append(holder);
    const tbl = []; tbl.head = [];
    cc.only = keep;
    R.bar(cc, holder, w, Math.max(120, nRows * 30 + 40), tbl);
    note.textContent = grp(tbl.length) + ' dari ' + grp(C[col].v.length) + ' ' + col + ' (sesuai filter aktif)';
  }
  requestAnimationFrame(draw);
  xBox._draw = draw;
}
/* ---------- detail (drill-through) ---------- */
function detailCols() { return (S.detail && S.detail.columns) || Object.keys(C).slice(0, 10); }
function openDetail() { if (xId) closeExpand(); drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); renderDetail(); }
function closeDetail() { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }
function renderDetail() {
  if (!drawer.classList.contains('open')) return;
  const cols = detailCols(), m = mask(null), q = st.q.toLowerCase();
  let idx = [];
  for (let r = 0; r < N; r++) if (m[r]) {
    if (q) { let ok = false; for (const c of cols) { const cc = C[c]; const s = cc.k === 'm' ? '' : cc.v[cc.i[r]]; if (s.toLowerCase().includes(q)) { ok = true; break; } } if (!ok) continue; }
    idx.push(r);
  }
  const sc = st.sort.col || st.measure, cc = C[sc];
  const key = r => cc.k === 'm' ? cc.a[r] : cc.v[cc.i[r]];
  idx.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * st.sort.dir; });
  drawer.replaceChildren(
    el('div', { class: 'd-head' }, el('h2', { text: S.detail && S.detail.title || 'Detail transaksi' }), el('button', { class: 'btn icon', type: 'button', 'aria-label': 'Tutup', text: '✕', onclick: closeDetail })),
    el('div', { class: 'd-tools' }, el('input', { type: 'search', placeholder: 'Cari…', value: st.q, oninput: e => { st.q = e.target.value; renderDetail(); const i = $('input[type=search]', drawer); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }), el('span', { class: 'note', text: grp(idx.length) + ' baris' + (scopeText() ? ' · ' + scopeText() : '') })));
  const t = el('table', { class: 'data' }), hr = el('tr');
  cols.forEach(c => hr.append(el('th', { text: c + (st.sort.col === c ? (st.sort.dir < 0 ? ' ↓' : ' ↑') : ''), class: C[c].k === 'm' ? 'num' : '', onclick: () => { st.sort = { col: c, dir: st.sort.col === c ? -st.sort.dir : -1 }; renderDetail(); } })));
  t.append(el('thead', {}, hr));
  const tb = el('tbody');
  idx.slice(0, 300).forEach(r => { const tr = el('tr'); cols.forEach(c => { const x = C[c]; tr.append(el('td', { class: x.k === 'm' ? 'num' : '', text: x.k === 'm' ? fmtCents(round2(x.a[r], x.d), Math.min(x.d, 2) > 0, M[c]) : x.v[x.i[r]] })); }); tb.append(tr); });
  t.append(tb); drawer.append(el('div', { class: 'scroll' }, t));
  if (idx.length > 300) drawer.append(el('div', { class: 'note', text: 'Menampilkan 300 baris pertama; persempit dengan filter atau pencarian.' }));
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (xId) closeExpand(); else closeDetail(); } });
/* ---------- render ---------- */
function renderAll() { syncSlicers(); renderKpis(); cards.forEach(renderChart); renderDetail(); if (xId && xBox._draw) xBox._draw(); document.title = S.title; }
if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = S.defaultTheme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
buildSlicers(); buildActions(); buildKpis(); buildRail(); buildTabs(); showPage(0);
if (window.chrome && !matchMedia('(prefers-reduced-transparency: reduce)').matches) document.documentElement.classList.add('refract');

/* ---------- ekspor PDF ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const escHtml = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function bingkaiTersembunyi() {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1440px;height:900px;border:0;pointer-events:none';
  document.body.append(f); return f;
}
function muatBingkai(f, html) {
  return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('waktu habis')), 20000); f.onload = () => { clearTimeout(t); res(); }; f.srcdoc = html; });
}
/* Menyusun dokumen cetak: tiap halaman dashboard menjadi satu lembar 1440x900 yang statis, dengan filter, tema, dan desain yang sedang dipakai. */
async function buildPrintHtml() {
  const ifr = bingkaiTersembunyi();
  try {
    await muatBingkai(ifr, SRC);
    await sleep(300);
    const w = ifr.contentWindow, d = w.document;
    d.documentElement.dataset.theme = document.documentElement.dataset.theme;
    w.__api.setDesain(desain);
    w.__api.setState(window.__api.getState());
    const sheets = [];
    let latar = '';
    for (let i = 0; i < PAGES.length; i++) {
      w.__api.setPage(i); await sleep(550);
      if (!latar) {
        const cb = w.getComputedStyle(d.body), ch = w.getComputedStyle(d.documentElement);
        const trans = x => !x || x === 'rgba(0, 0, 0, 0)' || x === 'transparent';
        const src = (trans(cb.backgroundColor) && cb.backgroundImage === 'none') ? ch : cb;
        latar = `background:${src.background};color:${cb.color};font-family:${cb.fontFamily};`;
      }
      const app = d.querySelector('#app').cloneNode(true);
      app.querySelectorAll('.actions,.drawer,#tip').forEach(n => n.remove());
      sheets.push('<div class="sheet">' + app.outerHTML + '</div>');
    }
    /* lembar cetak selalu 1440 px: aturan lebar layar dibuat tetap pada keadaan layar lebar, apa pun ukuran kertas yang dipakai peramban */
    const styles = [...d.head.querySelectorAll('style')].map(n => '<style>' + n.textContent.replace(/@media\s*\(\s*max-width\s*:\s*980px\s*\)/g, '@media (max-width:1px)').replace(/@media\s*\(\s*min-width\s*:\s*981px\s*\)/g, '@media all') + '</style>').join('');
    const defs = [...d.body.children].filter(n => n.tagName.toLowerCase() === 'svg').map(n => n.outerHTML).join('');
    const h = d.documentElement;
    const css = '@page{size:1440px 900px;margin:0}html,body{margin:0;padding:0;background:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'
      + `.sheet{width:1440px;height:900px;overflow:hidden;position:relative;break-after:page;page-break-after:always;${latar}}`
      + '.sheet:last-child{break-after:auto;page-break-after:auto}.sheet>#app{width:1440px;height:900px;min-height:900px}';
    return `<!DOCTYPE html><html lang="id" class="${escHtml(h.className)}" data-theme="${escHtml(h.dataset.theme || 'light')}" data-desain="${escHtml(h.dataset.desain || 'executive')}"><head><meta charset="utf-8"><title>${escHtml(S.title)}</title>${styles}<style>${css}</style></head><body>${defs}${sheets.join('')}</body></html>`;
  } finally { ifr.remove(); }
}
async function exportPdf(btn) {
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'Menyiapkan…';
  let pf;
  try {
    const html = await buildPrintHtml();
    pf = bingkaiTersembunyi();
    await muatBingkai(pf, html); await sleep(400);
    const bersih = () => { if (pf) { pf.remove(); pf = null; } };
    pf.contentWindow.addEventListener('afterprint', bersih);
    setTimeout(bersih, 180000);
    pf.contentWindow.focus(); pf.contentWindow.print();
  } catch (err) {
    if (pf) pf.remove();
    alert('Ekspor PDF gagal: ' + err.message + '. Coba gunakan Ctrl+P pada peramban.');
  } finally { btn.disabled = false; btn.textContent = label; }
}
/* ---------- API uji ---------- */
window.__api = {
  n: N,
  sum(mcol, groupCols, where) {
    const out = {}, cc = C[mcol], gs = (groupCols || []).map(c => C[c]), wh = Object.entries(where || {}).map(([c, v]) => [C[c], C[c].v.indexOf(v)]);
    for (let r = 0; r < N; r++) {
      let ok = true; for (const [c, i] of wh) if (c.i[r] !== i) { ok = false; break; } if (!ok) continue;
      const k = gs.length ? gs.map(g => g.v[g.i[r]].trim()).join('|') : 'All';
      out[k] = (out[k] || 0) + cc.a[r];
    }
    for (const k in out) out[k] = round2(out[k], cc.d);
    return out;
  },
  setFilter(col, value) { const i = C[col].v.indexOf(value); st.filters[col] = new Set([i]); renderAll(); },
  clear() { st.filters = {}; st.level = {}; renderAll(); },
  setMeasure(m) { st.measure = m; renderAll(); },
  setLayout, setDesain, setPage: showPage, pageCount: () => PAGES.length, buildPrintHtml,
  getState() { return { filters: Object.fromEntries(Object.entries(st.filters).map(([k, v]) => [k, [...v]])), role: st.role }; },
  setState(x) { st.filters = Object.fromEntries(Object.entries(x.filters || {}).map(([k, v]) => [k, new Set(v)])); st.role = x.role || ''; renderAll(); },
  state() { return { measure: st.measure, scope: scopeText(), kpis: kpiEls.map(([c, t]) => [c.label || c.col, $('.k-v', t).textContent]) }; },
  openDetail, closeDetail
};
})();
