import { App } from '@modelcontextprotocol/ext-apps';
import './style.css';
import executive from './assets/layout-1.jpg';
import explorer from './assets/layout-2.jpg';
import story from './assets/layout-3.jpg';
import bento from './assets/layout-4.jpg';

const app = new App({ name: 'AI Dashboard Generator', version: '2.0.0' });
const root = document.querySelector<HTMLDivElement>('#app')!;
let sessionId = '';
let focusOptions: any[] = [];
let currentProfile: any = null;
let currentStage = 'upload';
let apiBase = ''; 
const layouts = [
  { value: 'executive', title: 'Executive Overview', desc: 'Ringkasan KPI di atas, grafik utama di tengah, tabel di bawah.', image: executive },
  { value: 'explorer', title: 'Analytics Explorer', desc: 'Sidebar filter dan banyak grafik dalam grid.', image: explorer },
  { value: 'story', title: 'Storytelling Dashboard', desc: 'Visualisasi naratif dengan ringkasan dan insight otomatis.', image: story },
  { value: 'bento', title: 'Bento Grid', desc: 'Kartu visualisasi modular dengan susunan asimetris.', image: bento }
];

function esc(s: any) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!)); }
function shell(content: string) {
  root.innerHTML = `<main class="shell"><header class="top"><div class="brand"><div class="mark">✦</div><div><div class="eyebrow">DATA INTELLIGENCE STUDIO</div><h1>AI Dashboard Generator</h1></div></div><span class="version">MCP APP · 2.0</span></header>${content}<footer>Data diproses menggunakan dashboard-pipeline. Dashboard tidak dibuat sebelum konfigurasi dikonfirmasi.</footer></main>`;
}
function renderUpload() {
  currentStage = 'upload';
  shell(`<section class="intro"><span class="step">STEP 01 / DATASET</span><h2>Mulai dari data kamu.</h2><p>Unggah CSV atau Excel. Sistem akan memeriksa struktur, tipe data, dan kualitas data terlebih dahulu.</p></section>
  <label class="drop" for="dataset"><div class="upload-icon">↑</div><strong>Pilih dataset untuk dianalisis</strong><span>CSV · XLSX · XLS · Maksimal 40 MB</span><input id="dataset" type="file" accept=".csv,.xlsx,.xls"/></label><div id="status" class="status" aria-live="polite">Belum ada dataset dipilih.</div>`);
  const input = root.querySelector<HTMLInputElement>('#dataset')!;
  input.addEventListener('change', async () => {
    const file = input.files?.[0]; if (!file) return;
    if (file.size > 40 * 1024 * 1024) { status('File melebihi batas 40 MB.', true); return; }
    status(`Mengunggah dan memprofilkan ${file.name}…`);
    try {
      if (!apiBase) throw new Error('Backend belum dikonfigurasi. Hubungkan MCP server melalui HTTPS dan atur PUBLIC_BASE_URL.');
      const form = new FormData(); form.append('file', file, file.name);
      const response = await fetch(`${apiBase}/upload`, { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Upload gagal (${response.status}).`);
      if (!data?.sessionId || !data?.profile) throw new Error('Respons profiling tidak lengkap.');
      sessionId = data.sessionId; currentProfile = data.profile; focusOptions = data.profile.focusOptions;
      renderConfiguration(file.name, data.profile);
    } catch (e: any) { status(e.message || String(e), true); }
  });
}
function status(message: string, error = false) {
  const el = root.querySelector<HTMLElement>('#status'); if (el) { el.textContent = message; el.className = `status ${error?'error':''}`; }
}
function renderConfiguration(filename: string, p: any) {
  currentStage = 'configuration';
  const s = p.summary;
  const tableRows = p.tables.map((t:any) => `<tr><td>${esc(t.name)}</td><td>${Number(t.rows).toLocaleString('id-ID')}</td><td>${t.columns.length}</td></tr>`).join('');
  const focusHtml = focusOptions.map((o:any,i:number)=>`<label class="focus-option"><input type="radio" name="focus" value="${esc(o.value)}" ${i===0?'checked':''}/><span><b>${esc(o.label)}</b><small>${esc(o.detail)}</small></span></label>`).join('');
  const cards = layouts.map((l,i)=>`<label class="layout-card"><input type="radio" name="layout" value="${l.value}" ${i===0?'checked':''}/><img src="${l.image}" alt="Preview ${l.title}"/><span class="layout-info"><b>${l.title}</b><small>${l.desc}</small></span><span class="radio-mark"></span></label>`).join('');
  shell(`<section class="intro"><span class="step">STEP 02 / CONFIGURATION</span><h2>Dataset sudah diprofilkan.</h2><p>Periksa ringkasan data, lalu tentukan bagaimana dashboard akan disusun.</p></section>
  <section class="profile"><div class="profile-head"><div><span class="eyebrow">DATA PROFILE</span><h3>${esc(filename)}</h3></div><span class="pill good">✓ Profil selesai</span></div><div class="stats"><div><b>${Number(s.rowCount).toLocaleString('id-ID')}</b><small>Baris</small></div><div><b>${s.columnCount}</b><small>Kolom</small></div><div><b>${s.measureCount}</b><small>Measures</small></div><div><b>${s.dimensionCount}</b><small>Dimensions</small></div><div><b>${Number(s.missingCells).toLocaleString('id-ID')}</b><small>Missing cells</small></div></div><table><thead><tr><th>Tabel</th><th>Baris</th><th>Kolom</th></tr></thead><tbody>${tableRows}</tbody></table><details><summary>Lihat detail kolom</summary><div class="columns">${p.tables.flatMap((t:any)=>t.columns.map((c:any)=>`<span><b>${esc(c.name)}</b><small>${esc(c.dtype)} · ${esc(c.role)} · null ${c.nulls}</small></span>`)).join('')}</div></details>${p.warnings?.length?`<div class="warnings">${p.warnings.map((w:string)=>`<p>⚠ ${esc(w)}</p>`).join('')}</div>`:''}</section>
  <section class="question"><span class="step">QUESTION 01</span><h3>Tujuan Dashboard</h3><p>Fokus analisis apa yang ingin kamu lihat? Opsi disesuaikan dengan kolom dataset.</p><div class="focus-list">${focusHtml}</div></section>
  <section class="question"><span class="step">QUESTION 02</span><h3>Pilih Layout Dashboard</h3><p>Pilih struktur visual yang paling sesuai dengan kebutuhanmu.</p><div class="layout-grid">${cards}</div></section>
  <section class="question"><span class="step">QUESTION 03</span><h3>Tema Dashboard</h3><p>Pilih tampilan warna dashboard.</p><div class="theme-grid"><label class="theme-card light"><input type="radio" name="theme" value="light" checked/><span class="theme-swatch">☀</span><b>Light Mode</b><small>Terang, bersih, dan minimal.</small></label><label class="theme-card dark"><input type="radio" name="theme" value="dark"/><span class="theme-swatch">☾</span><b>Dark Mode</b><small>Gelap, fokus, dan kontras.</small></label></div></section>
  <div class="action-bar"><span id="build-status">3 konfigurasi wajib dipilih sebelum dashboard dibuat.</span><button id="generate">Generate Dashboard <span>→</span></button></div>`);
  root.querySelectorAll<HTMLInputElement>('input[name="layout"]').forEach(el=>el.addEventListener('change',()=>updateSelected('.layout-card')));
  root.querySelectorAll<HTMLInputElement>('input[name="theme"]').forEach(el=>el.addEventListener('change',()=>updateSelected('.theme-card')));
  root.querySelector<HTMLButtonElement>('#generate')!.addEventListener('click', generate);
  updateSelected('.layout-card'); updateSelected('.theme-card');
}
function updateSelected(selector: string) {
  root.querySelectorAll(selector).forEach((el:any)=>el.classList.toggle('selected',!!el.querySelector('input:checked')));
}
async function generate() {
  const focus = root.querySelector<HTMLInputElement>('input[name="focus"]:checked')?.value;
  const layout = root.querySelector<HTMLInputElement>('input[name="layout"]:checked')?.value;
  const theme = root.querySelector<HTMLInputElement>('input[name="theme"]:checked')?.value;
  if (!sessionId || !focus || !layout || !theme) return;
  const btn = root.querySelector<HTMLButtonElement>('#generate')!;
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Menjalankan pipeline…';
  const st = root.querySelector<HTMLElement>('#build-status')!;
  st.textContent = 'Integrasi data → hitung KPI → bangun visualisasi → validasi HTML.';
  try {
    const result:any = await app.callServerTool({ name: 'generate_dashboard', arguments: { sessionId, focus, layout, theme } });
    const d = result.structuredContent;
    if (!d || d.stage !== 'complete') throw new Error(result.content?.map((x:any)=>x.text).join('\n') || 'Build gagal.');
    renderComplete(d);
  } catch(e:any) { btn.disabled = false; btn.textContent = 'Coba lagi →'; st.textContent = e.message || String(e); st.classList.add('error'); }
}
function renderComplete(d:any) {
  currentStage = 'complete';
  const labels:any={executive:'Executive Overview',explorer:'Analytics Explorer',story:'Storytelling Dashboard',bento:'Bento Grid'};
  shell(`<section class="success"><div class="success-icon">✓</div><span class="step">BUILD COMPLETE</span><h2>Dashboard kamu siap.</h2><p>Pipeline selesai membuat HTML mandiri berdasarkan konfigurasi yang dipilih.</p><div class="result-meta"><span>${labels[d.layout]}</span><span>${d.theme==='dark'?'Dark Mode':'Light Mode'}</span><span>${esc(d.bytes.toLocaleString('id-ID'))} bytes</span></div>${d.downloadUrl?`<a class="download" href="${esc(d.downloadUrl)}" target="_blank" rel="noopener">↓ Download dashboard.html</a>`:`<p class="warnings">${esc(d.warning||'Link unduhan belum tersedia.')}</p>`}<button id="new" class="secondary">Buat dashboard lain</button></section><section class="profile"><h3>Ringkasan dataset</h3><div class="stats"><div><b>${Number(d.profileSummary.rowCount).toLocaleString('id-ID')}</b><small>Baris</small></div><div><b>${d.profileSummary.columnCount}</b><small>Kolom</small></div></div><h4>Dashboard spec</h4><pre>${esc(JSON.stringify(d.spec,null,2))}</pre>${d.report?`<details><summary>Laporan dashboard</summary><pre>${esc(d.report)}</pre></details>`:''}${d.integration?`<details><summary>Laporan integrasi</summary><pre>${esc(d.integration)}</pre></details>`:''}</section>`);
  root.querySelector('#new')?.addEventListener('click',()=>{sessionId='';currentProfile=null;renderUpload();});
}
app.ontoolresult = (result:any) => {
  const data = result.structuredContent;
  if (data?.stage === 'upload') { apiBase = data.apiBase || ''; renderUpload(); }
};
app.connect().catch((e:any)=>{ root.innerHTML=`<div class="fatal">Tidak dapat terhubung ke MCP App host: ${esc(e.message||e)}</div>`; });
