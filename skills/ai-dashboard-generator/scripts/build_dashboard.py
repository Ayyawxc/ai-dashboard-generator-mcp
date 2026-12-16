#!/usr/bin/env python3
"""Tahap 3 - Dashboard Visualization (universal).

Masukan : keluaran tahap 2 (work/integrated/integrated.csv + model.json)
Keluaran: work/dashboard.html (satu berkas mandiri), work/dashboard_spec.json (dapat disunting),
          work/laporan_dashboard.md, dan bila --selftest: work/selftest_*.png
Contoh  : python build_dashboard.py --work work
          python build_dashboard.py --work work --spec work/dashboard_spec.json --theme glass --selftest
"""
import argparse
import json
import re
import sys
from decimal import Decimal
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from skill_common import bulatkan2, gagal, md_tabel, _isi  # noqa: E402

ASSETS = HERE.parent / "assets"
GLASS_DIR = HERE.parent / "theme"
DESAIN_LAYOUT = {"executive": "a", "explorer": "e", "story": "a", "bento": "a"}
PREF_MEASURE = re.compile(r"sales|revenue|amount|total|penjualan|omzet|pendapatan|bayar|nilai", re.I)
POLAR = re.compile(r"profit|laba|margin|variance|selisih|net", re.I)
MONEY = re.compile(r"sales|revenue|amount|profit|price|harga|penjualan|omzet|pendapatan|laba|cost|biaya", re.I)


def argumen():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--work", default="work")
    ap.add_argument("--spec", help="JSON spesifikasi dashboard (default: disarankan otomatis)")
    ap.add_argument("--out", help="berkas HTML keluaran (default: <work>/dashboard.html)")
    ap.add_argument("--theme", choices=["auto", "glass", "lapang", "editorial", "slate", "plain"], default="auto")
    ap.add_argument("--desain", choices=list(DESAIN_LAYOUT), help="executive (default), explorer, story, bento; menentukan tata letak dan tampilan")
    ap.add_argument("--layout", choices=["a", "b", "c", "d", "e"], type=str.lower, help="a=ringkasan atas, b=kanan, c=bawah, d=fokus satu grafik, e=panel padat; bila kosong mengikuti --desain")
    ap.add_argument("--fokus", action="append", default=[], help="'Ukuran:Dimensi' atau 'Ukuran:Dimensi:avg|sum'; boleh diulang, tiap fokus menjadi satu halaman")
    ap.add_argument("--theme-dir", help="folder tema glass (berisi glass.css); default: ../theme")
    ap.add_argument("--theme-css", help="berkas CSS tema khusus (menggantikan tema bawaan); berkas <nama>-defs.html di sebelahnya ikut dimuat bila ada")
    ap.add_argument("--default-theme", choices=["light", "dark"], help="tema awal (terang/gelap); default mengikuti sistem")
    ap.add_argument("--title")
    ap.add_argument("--locale", choices=["id", "en"], default=None)
    ap.add_argument("--klasik", action="store_true", help="pakai grafik dari spesifikasi (charts) dengan tata letak a-e, bukan susunan panel bawaan tiap desain")
    ap.add_argument("--tanpa-pdf", action="store_true", help="sembunyikan tombol Ekspor PDF (untuk halaman yang diterbitkan sebagai artifact, tempat dialog cetak diblokir)")
    ap.add_argument("--selftest", action="store_true", help="buka dengan Chrome headless dan periksa angka + tata letak")
    ap.add_argument("--acuan", help="CSV angka acuan untuk selftest")
    ap.add_argument("--config", help="pipeline JSON (memakai integrate.checks bila --acuan diberikan)")
    ap.add_argument("--chrome", help="jalur Chrome/Chromium untuk selftest")
    return ap.parse_args()


def desimal_kolom(vals):
    d = 0
    for v in vals:
        if _isi(v):
            e = Decimal(v).as_tuple().exponent
            d = max(d, -e if e < 0 else 0)
    return d


def natural_key(s):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", s)]


BULAN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
         "november", "december", "januari", "februari", "maret", "mei", "juni", "juli", "agustus", "oktober", "desember"]


def urut_kamus(nama, nilai):
    low = [v.lower() for v in nilai]
    if sum(1 for v in low if v in BULAN) >= max(2, len(nilai) // 2):
        idx = {m: i % 12 if i < 12 else [0, 1, 2, 4, 5, 6, 7, 9, 11][i - 12] for i, m in enumerate(BULAN)}
        return sorted(nilai, key=lambda v: idx.get(v.lower(), 99))
    return sorted(nilai, key=natural_key)


def bangun_data(df, model):
    cols = {}
    peran = {c["name"]: c for c in model["columns"]}
    for c in df.columns:
        info = peran.get(c, {})
        if info.get("role") == "measure" and c in model["measures"]:
            dec = desimal_kolom(df[c])
            scale = 10 ** dec
            arr = []
            for v in df[c]:
                if not _isi(v):
                    arr.append(0)
                    continue
                x = Decimal(v) * scale
                if x != x.to_integral_value():
                    gagal(f"kolom {c}: nilai {v} tidak bulat pada skala {scale}")
                arr.append(int(x))
            cols[c] = {"k": "m", "d": dec, "a": arr}
        else:
            vals = df[c].astype(str)
            kamus = urut_kamus(c, list(dict.fromkeys(vals)))
            pos = {v: i for i, v in enumerate(kamus)}
            cols[c] = {"k": "d", "v": kamus, "i": [pos[v] for v in vals]}
    return {"n": len(df), "cols": cols}


def saran_spec(df, model, judul, locale):
    kolom = {c["name"]: c for c in model["columns"]}
    ukur = [m for m in model["measures"]]
    jumlahan = [m for m in ukur if kolom[m].get("agg", "sum") != "avg"]
    primer = next((m for m in jumlahan if PREF_MEASURE.search(m)), None) or next((m for m in ukur if PREF_MEASURE.search(m)), (jumlahan or ukur or [None])[0])
    if primer is None:
        gagal("tidak ada kolom ukuran (measure) untuk divisualisasikan; periksa profile.json.")
    ukur = [primer] + [m for m in ukur if m != primer]
    measures = []
    for m in ukur:
        agg = kolom[m].get("agg", "sum")
        measures.append({"col": m, "agg": "avg" if agg == "avg" else "sum", "label": ("Rata-rata " if agg == "avg" else ("" if re.match(r"(total|jumlah|sum)\b", m, re.I) else "Total ")) + m,
                         **({"polarity": True} if POLAR.search(m) else {})})
    dims = {c: kolom[c].get("distinct", df[c].nunique()) for c in df.columns if kolom.get(c, {}).get("role") in ("dimension", "dimension_high")
            and c not in ukur}
    sekunder = [d for d in model.get("date_columns", []) if d != model.get("primary_date")]
    turunan_sek = lambda c: any(c.startswith(d + " ") for d in sekunder) or re.search(r"\(.+\)$", c) is not None
    dims = {c: n for c, n in dims.items() if not turunan_sek(c)}
    rendah = {c: n for c, n in dims.items() if 2 <= n <= 12}
    tinggi = {c: n for c, n in dims.items() if 13 <= n <= 5000}
    nomor = re.compile(r"number|postal|zip|kode|row id|\bid\b|prefix|suffix|\bseq\b|sequence|urut", re.I)
    pref_urut = ["year", "tahun", "region", "wilayah", "segment", "segmen", "category", "kategori"]
    def skor(c):
        l = c.lower()
        for i, p in enumerate(pref_urut):
            if p in l:
                return i
        return 50 + rendah[c]
    slicers, ada_tahun = [], False
    for c in sorted(rendah, key=skor):
        l = c.lower()
        if nomor.search(c) or "month" in l or "quarter" in l:
            continue
        if "year" in l or "tahun" in l:
            if ada_tahun:
                continue
            ada_tahun = True
        slicers.append(c)
    slicers = slicers[:4]
    charts = []
    # tren waktu
    tren = next((c for c in df.columns if re.fullmatch(r"(Year-Month|Tahun-Bulan)", c)), None) or \
        next((c for c in df.columns if c.endswith("Year-Month")), None)
    if tren:
        charts.append({"id": "tren", "type": "area", "x": tren, "title": "{m} per " + tren, "size": "wide"})
    # hierarki: induk (2..8) -> anak (<=60) dengan relasi banyak-ke-satu
    hier = None
    waktu = re.compile(r"year|month|quarter|tahun|bulan|kuartal|weekday|hari|date|tanggal", re.I)
    for a in sorted(rendah, key=lambda c: rendah[c]):
        if not (2 <= rendah[a] <= 8) or nomor.search(a) or waktu.search(a):
            continue
        for b in sorted(dims, key=lambda c: -dims[c]):
            if b == a or dims[b] <= rendah[a] or dims[b] > 60 or nomor.search(b) or waktu.search(b):
                continue
            if df.groupby(b)[a].nunique().max() == 1:
                hier = [a, b]
                break
        if hier:
            break
    if hier:
        charts.append({"id": "hier", "type": "bar", "dims": hier, "title": "{m} per {d}", "size": "med"})
    elif rendah:
        c0 = sorted(rendah, key=skor)[0]
        charts.append({"id": "dim1", "type": "bar", "dims": [c0], "title": "{m} per {d}", "size": "med"})
    # kolom berkelompok bulan x seri
    bulan = next((c for c in df.columns if c.lower() in ("month name", "nama bulan")), None)
    seri = hier[0] if hier and rendah.get(hier[0], 99) <= 4 else \
        next((c for c in sorted(rendah, key=skor) if c != bulan and rendah[c] <= 4 and "year" not in c.lower()), None)
    if bulan and seri:
        charts.append({"id": "bulan", "type": "column_group", "x": bulan, "series": seri, "title": "{m} per " + bulan + " menurut " + seri, "size": "half"})
    # matriks
    barisM = hier[0] if hier else (sorted(rendah, key=skor)[0] if rendah else None)
    cand = [c for c in sorted(rendah, key=skor) if c != barisM and rendah[c] <= 6 and "year" not in c.lower() and "tahun" not in c.lower()]
    kolomM = min(cand, key=lambda c: rendah[c]) if cand else None
    if barisM and kolomM:
        charts.append({"id": "matriks", "type": "matrix", "rows": barisM, "cols": kolomM, "title": "{m}: " + barisM + " × " + kolomM, "size": "half"})
    # peringkat dimensi tinggi
    teks = [c for c in tinggi if kolom[c].get("role") == "dimension_high" and not nomor.search(c)]
    teks.sort(key=lambda c: -tinggi[c])
    if teks:
        charts.append({"id": "top", "type": "top", "dim": teks[0], "n": 10, "title": "{m}: 10 " + teks[0] + " teratas", "size": "med"})
    charts = empaket(charts)
    kolom_detail = [c for c in df.columns if kolom.get(c, {}).get("role") != "text"][:12]
    hitung = []
    ident = next((c for c in df.columns if kolom.get(c, {}).get("role") == "dimension_high" and re.search(r"customer|pelanggan|client", c, re.I)), None)
    hitung.append({"label": "baris", "rows": True})
    if ident:
        hitung.append({"label": ident.lower(), "distinct": ident})
    return {"title": judul, "subtitle": f"{model['rows']:,} baris · tabel fakta {model['fact']}".replace(",", "."), "locale": locale,
            "measures": measures, "counts": hitung, "slicers": slicers, "charts": charts,
            "detail": {"title": "Detail transaksi (drill-through)", "columns": kolom_detail}}


def empaket(charts):
    """Atur lebar agar setiap baris terisi 12 kolom: baris pertama 8+4, berikutnya tiga-tiga."""
    n = len(charts)
    if n == 0:
        return charts
    ukuran = []
    sisa = n
    if n >= 2:
        ukuran += [8, 4]; sisa -= 2
    else:
        ukuran += [12]; sisa = 0
    while sisa > 0:
        k = 3 if sisa >= 3 and sisa != 4 else (2 if sisa in (2, 4) else 1)
        ukuran += [{3: 4, 2: 6, 1: 12}[k]] * k
        sisa -= k
    for c, u in zip(charts, ukuran):
        c["size"] = {12: "full", 8: "wide", 6: "half", 4: "med"}[u]
    return charts


def halaman_fokus(df, model, spec, daftar):
    """Setiap 'Ukuran:Dimensi[:agg]' menjadi satu halaman; slicer dan KPI dipakai bersama."""
    peran = {c["name"]: c for c in model["columns"]}
    ukuran = {m["col"]: m for m in spec["measures"]}
    rendah = [c for c in df.columns if peran.get(c, {}).get("role") == "dimension" and 2 <= df[c].nunique() <= 6]
    rendah.sort(key=lambda c: (c not in spec["slicers"], bool(re.search(r"year|tahun|month|bulan", c, re.I)), df[c].nunique()))
    tren = next((c for c in df.columns if c.endswith("Year-Month")), None)
    tinggi = next((c for c in df.columns if peran.get(c, {}).get("role") == "dimension_high"), None)
    pages, dipakai = [], {}
    for n, teks in enumerate(daftar, 1):
        bagian = [x.strip() for x in teks.split(":")]
        if len(bagian) not in (2, 3):
            gagal(f"--fokus '{teks}' harus berbentuk Ukuran:Dimensi atau Ukuran:Dimensi:avg|sum")
        u, d = bagian[0], bagian[1]
        if u not in ukuran:
            gagal(f"--fokus: '{u}' bukan kolom ukuran. Pilihan: {', '.join(ukuran)}")
        if d not in df.columns:
            gagal(f"--fokus: kolom '{d}' tidak ada. Kolom: {', '.join(df.columns)}")
        if d in model["measures"]:
            gagal(f"--fokus: '{d}' adalah ukuran, bukan kategori.")
        agg = bagian[2].lower() if len(bagian) == 3 else ukuran[u]["agg"]
        if agg not in ("avg", "sum"):
            gagal("--fokus: agregasi hanya avg atau sum.")
        if dipakai.setdefault(u, agg) != agg:
            gagal(f"--fokus: ukuran '{u}' diminta sebagai avg sekaligus sum; pilih salah satu.")
        if agg != ukuran[u]["agg"]:
            ukuran[u]["agg"] = agg
            ukuran[u]["label"] = ("Rata-rata " if agg == "avg" else "Total ") + u
        lain = [c for c in rendah if c != d]
        charts = [{"type": "bar", "dims": [d], "title": "{m} per {d}"}]
        if tren and tren != d:
            charts.append({"type": "area", "x": tren, "title": "{m} per " + tren})
        elif len(lain) > 1:
            charts.append({"type": "bar", "dims": [lain[1]], "title": "{m} per {d}"})
        if lain:
            charts.append({"type": "matrix", "rows": d, "cols": lain[0], "title": "{m}: " + d + " × " + lain[0]})
        if tinggi and tinggi != d:
            charts.append({"type": "top", "dim": tinggi, "n": 10, "title": "{m}: 10 " + tinggi + " teratas"})
        elif len(lain) > 0:
            charts.append({"type": "bar", "dims": [lain[0]], "title": "{m} per {d}"})
        charts = empaket(charts)
        for i, c in enumerate(charts):
            c["id"] = f"p{n}c{i}"
        pages.append({"title": f"{ukuran[u]['label']} per {d}", "measure": u, "charts": charts})
    return pages


def baca_css(tema, tema_dir=None):
    global GLASS_DIR
    if tema_dir:
        GLASS_DIR = Path(tema_dir)
    base = (ASSETS / "base.css").read_text(encoding="utf-8")
    if tema in ("auto", "glass", "lapang", "editorial", "slate") and (GLASS_DIR / "glass.css").exists():
        css = (GLASS_DIR / "glass.css").read_text(encoding="utf-8")
        if tema in ("editorial", "slate"):
            css += "\n" + (GLASS_DIR / f"{tema}.css").read_text(encoding="utf-8")
        for nm in ("desain.css", "scenes.css"):
            if (GLASS_DIR / nm).exists():
                css += "\n" + (GLASS_DIR / nm).read_text(encoding="utf-8")
        defs = (GLASS_DIR / "glass-defs.html").read_text(encoding="utf-8") if (GLASS_DIR / "glass-defs.html").exists() else ""
        return base + "\n" + css, defs, tema if tema in ("editorial", "slate") else "lapang"
    if tema in ("glass", "lapang", "editorial", "slate"):
        gagal("tema glass diminta tetapi folder tema tidak ditemukan di " + str(GLASS_DIR))
    return base + "\n" + (ASSETS / "plain.css").read_text(encoding="utf-8"), "", "plain"


def cek_selftest(a, out_html, data, spec, df, cfg_checks):
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        gagal("selftest membutuhkan playwright (pip install playwright).")
    laporan = []
    ok_total = True
    chrome = a.chrome or next((p for p in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser") if Path(p).exists()), None)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=chrome, args=["--no-sandbox"]) if chrome else p.chromium.launch(args=["--no-sandbox"])
        pg = br.new_page(viewport={"width": 1440, "height": 900})
        galat = []
        pg.on("pageerror", lambda e: galat.append(str(e)))
        pg.on("console", lambda m: galat.append(m.text) if m.type == "error" else None)
        pg.goto(out_html.resolve().as_uri())
        pg.wait_for_timeout(600)
        laporan.append(("Tanpa galat JavaScript", not galat, "; ".join(galat)[:200] or "-"))
        # 1. tata letak satu halaman
        ukur = pg.evaluate("({sh:document.documentElement.scrollHeight, ih:innerHeight, sw:document.documentElement.scrollWidth, iw:innerWidth})")
        laporan.append(("Satu halaman penuh tanpa gulir (1440x900)", ukur["sh"] <= ukur["ih"] + 1 and ukur["sw"] <= ukur["iw"] + 1, str(ukur)))
        pg.screenshot(path=str(Path(a.work) / "selftest_terang.png"))
        # 2. angka tertanam vs acuan
        if cfg_checks and a.acuan:
            ac = pd.read_csv(a.acuan, dtype=str, keep_default_na=False, encoding="utf-8-sig")
            total = ok = 0
            per = []
            for c in cfg_checks:
                ref = ac[ac["dimensi"] == c["dimensi"]]
                hasil = pg.evaluate("([m,g,w])=>window.__api.sum(m,g,w)", [c["measure"], c.get("group", []), c.get("where") or {}])
                t = o = 0
                for r in ref.itertuples(index=False):
                    t += 1
                    k = "|".join(x.strip() for x in str(r.nilai).split("|"))
                    cents = int((bulatkan2(Decimal(r.jumlah)) * 100).to_integral_value())
                    if k in hasil and int(hasil[k]) == cents:
                        o += 1
                per.append((c["dimensi"], o, t)); total += t; ok += o
            laporan.append((f"Angka di dalam HTML cocok dengan acuan ({ok}/{total})", ok == total, ", ".join(f"{d} {o}/{t}" for d, o, t in per)))
        # 3. interaksi: filter silang dan KPI
        m0 = spec["measures"][0]["col"]
        tot0 = pg.evaluate("window.__api.state().kpis[0][1]")
        s1 = spec["slicers"][0] if spec["slicers"] else None
        if s1:
            nilai = data["cols"][s1]["v"][0]
            pg.evaluate("([c,v])=>window.__api.setFilter(c,v)", [s1, nilai])
            pg.wait_for_timeout(250)
            tot1 = pg.evaluate("window.__api.state().kpis[0][1]")
            # bandingkan dengan perhitungan Python
            sub = df[df[s1].str.strip() == nilai.strip()]
            nil = [Decimal(x) for x in sub[m0] if _isi(x)]
            py = bulatkan2(sum(nil, Decimal(0)) / (len(nil) if spec["measures"][0]["agg"] == "avg" else 1))
            teks = tot1.replace(".", "").replace(",", ".") if spec.get("locale", "id") == "id" else tot1.replace(",", "")
            teks = re.sub(r"[^0-9.\-]", "", teks)
            laporan.append((f"Filter {s1}={nilai}: KPI {m0} sama dengan hitungan Python", Decimal(teks) == py, f"{tot1} vs {py}"))
            pg.evaluate("window.__api.clear()")
        laporan.append(("KPI tanpa filter terisi", bool(tot0) and tot0 != "NaN", tot0))
        # 4. drill-through
        pg.evaluate("window.__api.openDetail()")
        pg.wait_for_timeout(450)
        brs = pg.evaluate("document.querySelectorAll('.drawer tbody tr').length")
        laporan.append(("Drawer detail menampilkan baris", brs > 0, f"{brs} baris"))
        pg.screenshot(path=str(Path(a.work) / "selftest_detail.png"))
        pg.evaluate("window.__api.closeDetail()")
        # 4b. setiap desain x halaman x (terang, gelap) tetap satu layar, semua grafik terisi
        jml = max(1, len(spec.get("pages", [])))
        buruk = []
        for des in DESAIN_LAYOUT:
            for mode in ("light", "dark"):
                pg.evaluate("m=>{document.documentElement.dataset.theme=m}", mode)
                for h in range(jml):
                    pg.evaluate("([d,h])=>{window.__api.setDesain(d);window.__api.setPage(h)}", [des, h])
                    pg.wait_for_timeout(250)
                    u = pg.evaluate("({sh:document.documentElement.scrollHeight,sw:document.documentElement.scrollWidth,kosong:[...document.querySelectorAll('.card .c-body')].filter(b=>!b.querySelector('.plot > *')).length,kecil:[...document.querySelectorAll('.card')].filter(c=>c.getBoundingClientRect().height<110).length})")
                    if u["sh"] > 901 or u["sw"] > 1441 or u["kosong"] or u["kecil"]:
                        buruk.append(f"{des}/{mode}/hal{h + 1} {u}")
                    if mode == "light" or h == 0:
                        pg.screenshot(path=str(Path(a.work) / f"selftest_{des}_{mode}_hal{h + 1}.png"))
        laporan.append((f"4 desain x {jml} halaman x terang/gelap: satu layar, grafik terisi, kartu tidak terlalu kecil", not buruk and not galat, "; ".join(buruk + galat)[:300] or "-"))
        # 4c. kartu sorotan Storytelling terisi dan berubah mengikuti filter
        pg.evaluate("m=>{document.documentElement.dataset.theme=m}", "light")
        pg.evaluate("([d])=>{window.__api.setDesain(d);window.__api.setPage(0)}", ["story"])
        pg.wait_for_timeout(250)
        t1 = pg.evaluate("document.querySelector('.story .s-judul').textContent + '|' + document.querySelector('.story .s-isi').textContent")
        pg.evaluate("()=>{const b=document.querySelector('.slicer .chip, .slicer input');if(b)b.click()}")
        pg.wait_for_timeout(250)
        t2 = pg.evaluate("document.querySelector('.story .s-judul').textContent + '|' + document.querySelector('.story .s-isi').textContent")
        laporan.append(("Kartu sorotan Storytelling terisi dan mengikuti filter", len(t1) > 20 and "NaN" not in t1 and "undefined" not in t1 and t1 != t2, f"{t1[:70]} -> {t2[:70]}"))
        # 4e. klik pada panel desain (donat, daftar, tile, gelembung) menyaring seluruh dashboard dan KPI sama dengan hitungan Python
        gagal_klik = []
        for des in DESAIN_LAYOUT:
            pg.evaluate("([d])=>{window.__api.setDesain(d);window.__api.setPage(0);window.__api.clear()}", [des])
            pg.wait_for_timeout(250)
            klik = pg.evaluate("()=>{const e=document.querySelector('.card .rk-r:not(.rk-h), .card .tl, .card .bb, .card .lg-r, .card .al');if(!e)return false;e.dispatchEvent(new MouseEvent('click',{bubbles:true}));return true}")
            pg.wait_for_timeout(250)
            filt = pg.evaluate("window.__api.getState().filters")
            filt = {k: v for k, v in filt.items() if v}
            if not klik or not filt:
                gagal_klik.append(f"{des}: tidak ada elemen yang bisa diklik atau filter tidak terpasang")
                continue
            sub = df
            for k, idx in filt.items():
                nilai = {data["cols"][k]["v"][i].strip() for i in idx}
                sub = sub[sub[k].str.strip().isin(nilai)]
            nil = [Decimal(x) for x in sub[m0] if _isi(x)]
            py = bulatkan2(sum(nil, Decimal(0)) / (len(nil) if spec["measures"][0]["agg"] == "avg" else 1)) if nil else Decimal(0)
            tk = pg.evaluate("window.__api.state().kpis[0][1]")
            tk = tk.replace(".", "").replace(",", ".") if spec.get("locale", "id") == "id" else tk.replace(",", "")
            tk = re.sub(r"[^0-9.\-]", "", tk) or "0"
            if Decimal(tk) != py:
                gagal_klik.append(f"{des}: KPI {tk} vs Python {py} untuk filter {filt}")
        pg.evaluate("window.__api.clear()")
        laporan.append(("Klik panel pada tiap desain menyaring dashboard; KPI sama dengan hitungan Python", not gagal_klik, "; ".join(gagal_klik) or "4 desain"))
        # 4d. tombol Ekspor PDF: dokumen cetak berisi satu lembar per halaman, mengikuti filter, dan benar-benar bisa dicetak ke PDF
        try:
            ada_tombol = pg.evaluate("!!document.querySelector('.pdf-btn')")
            npage = pg.evaluate("window.__api.pageCount()")
            pg.evaluate("()=>document.querySelector('.btn').click()")
            pg.wait_for_timeout(200)
            kpi_awal = pg.evaluate("document.querySelector('.k-v').textContent")
            pg.evaluate("()=>{const b=document.querySelector('.slicer .chip, .slicer input');if(b)b.click()}")
            pg.wait_for_timeout(250)
            kpi_layar = pg.evaluate("document.querySelector('.k-v').textContent")
            html_cetak = pg.evaluate("window.__api.buildPrintHtml()")
            jml_lembar = html_cetak.count('class="sheet"')
            pg2 = br.new_page(viewport={"width": 1440, "height": 900})
            pg2.emulate_media(media="print")
            pg2.set_content(html_cetak)
            pg2.wait_for_timeout(500)
            kpi_cetak = pg2.evaluate("document.querySelector('.sheet .k-v').textContent")
            pdf_path = Path(a.work) / "selftest_ekspor.pdf"
            pg2.pdf(path=str(pdf_path), prefer_css_page_size=True, print_background=True)
            import re as _re
            jml_pdf = len(_re.findall(rb"/Type\s*/Page[^s]", pdf_path.read_bytes()))
            pg2.close()
            laporan.append(("Tombol Ekspor PDF: lembar sesuai halaman, KPI sama dengan layar, PDF berhalaman sama", (ada_tombol != (spec.get("tombol_pdf") is False)) and jml_lembar == npage and kpi_layar == kpi_cetak and kpi_layar != kpi_awal and jml_pdf == npage, f"tombol={ada_tombol}, lembar={jml_lembar}/{npage}, KPI tanpa filter {kpi_awal}, dengan filter layar {kpi_layar} vs cetak {kpi_cetak}, halaman PDF={jml_pdf}"))
        except Exception as e:
            laporan.append(("Tombol Ekspor PDF", False, str(e)[:160]))
        pg.evaluate("()=>document.querySelector('.btn').click()")
        pg.evaluate("([d,t])=>{window.__api.setDesain(d);window.__api.setPage(0)}", [spec.get("desain", "executive"), 0])
        # 5. mode gelap + layar sempit
        pg.evaluate("document.documentElement.dataset.theme='dark'")
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(Path(a.work) / "selftest_gelap.png"))
        pg.set_viewport_size({"width": 390, "height": 844})
        pg.wait_for_timeout(300)
        sw = pg.evaluate("document.documentElement.scrollWidth")
        laporan.append(("Layar sempit 390px tanpa gulir mendatar", sw <= 391, f"scrollWidth={sw}"))
        pg.screenshot(path=str(Path(a.work) / "selftest_ponsel.png"), full_page=True)
        br.close()
    return laporan


def main():
    a = argumen()
    work = Path(a.work)
    model = json.loads((work / "integrated" / "model.json").read_text(encoding="utf-8"))
    df = pd.read_csv(work / "integrated" / "integrated.csv", dtype=str, keep_default_na=False, encoding="utf-8")
    cfg = json.loads(Path(a.config).read_text(encoding="utf-8")) if a.config else {}
    locale = a.locale or cfg.get("dashboard", {}).get("locale") or "id"
    judul = a.title or cfg.get("dashboard", {}).get("title") or f"Dashboard {model['fact']}"
    if a.spec:
        spec = json.loads(Path(a.spec).read_text(encoding="utf-8"))
        spec = spec.get("dashboard", spec)
        saran = saran_spec(df, model, judul, locale)
        for k, v in saran.items():
            spec.setdefault(k, v)
        asal = f"spesifikasi dari {a.spec} (bagian yang kosong diisi saran otomatis)"
    else:
        spec = saran_spec(df, model, judul, locale)
        asal = "saran otomatis dari model data"
    if a.tanpa_pdf:
        spec["tombol_pdf"] = False
    if a.klasik:
        spec["klasik"] = True
    if a.desain:
        spec["desain"] = a.desain
    spec.setdefault("desain", "executive")
    if a.layout:
        spec["layout"] = a.layout
    elif a.desain or "layout" not in spec:
        spec["layout"] = DESAIN_LAYOUT[spec["desain"]]
    if a.theme != "auto":
        spec["theme"] = a.theme
    if a.fokus:
        spec["pages"] = halaman_fokus(df, model, spec, a.fokus)
        urutan = list(dict.fromkeys(p["measure"] for p in spec["pages"]))
        spec["measures"].sort(key=lambda m: urutan.index(m["col"]) if m["col"] in urutan else len(urutan))
    for m in spec["measures"]:
        if MONEY.search(m["col"]) and "prefix" not in m and spec.get("prefix"):
            m["prefix"] = spec["prefix"]
    for s in spec["slicers"]:
        if s not in df.columns:
            gagal(f"slicer '{s}' bukan kolom data. Kolom: {', '.join(df.columns)}")
    semua_grafik = [c for p in spec.get("pages", []) for c in p["charts"]] or spec["charts"]
    for ch in semua_grafik:
        for k in ("x", "series", "dim", "rows", "cols"):
            if ch.get(k) and ch[k] not in df.columns:
                gagal(f"grafik '{ch.get('id')}': kolom '{ch[k]}' tidak ada.")
        for d in ch.get("dims", []):
            if d not in df.columns:
                gagal(f"grafik '{ch.get('id')}': kolom '{d}' tidak ada.")
    if spec.get("rls"):
        if spec["rls"]["column"] not in df.columns:
            gagal("rls.column tidak ada pada data.")
    (work / "dashboard_spec.json").write_text(json.dumps({"dashboard": spec}, ensure_ascii=False, indent=1), encoding="utf-8")
    data = bangun_data(df, model)
    if a.default_theme:
        spec["defaultTheme"] = a.default_theme
    if a.theme_css:
        tp = Path(a.theme_css)
        dp = tp.with_name(tp.stem + "-defs.html")
        css = (ASSETS / "base.css").read_text(encoding="utf-8") + "\n" + tp.read_text(encoding="utf-8")
        defs = dp.read_text(encoding="utf-8") if dp.exists() else ""
        tema = tp.stem
    else:
      css, defs, tema = baca_css(spec.get("theme", a.theme) if a.theme == "auto" else a.theme, a.theme_dir)
    js = (ASSETS / "app.js").read_text(encoding="utf-8").replace("/*@@SCENES@@*/", (ASSETS / "scenes.js").read_text(encoding="utf-8"))
    tpl = (ASSETS / "template.html").read_text(encoding="utf-8")
    aman = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    html = (tpl.replace("@@TITLE@@", spec["title"].replace("<", "&lt;")).replace("@@SEARCH@@", ("Dashboard interaktif " + spec["title"] + ": kartu KPI, filter silang, grafik batang dan garis, matriks, dan tabel detail dari data tabular. Dibuat dengan skill dashboard-pipeline; dapat berganti desain dan tema terang atau gelap.").replace("&", "&amp;").replace("<", "&lt;").replace("\"", "&quot;")).replace("@@CSS@@", css).replace("@@SVGDEFS@@", defs)
            .replace("@@DATA@@", aman(data)).replace("@@SPEC@@", aman(spec)).replace("@@JS@@", js))
    out = Path(a.out) if a.out else work / "dashboard.html"
    out.write_text(html, encoding="utf-8")
    L = ["# Laporan Dashboard (Tahap 3)", "", f"- Berkas: `{out.name}` ({len(html)//1024} KB, satu berkas mandiri tanpa koneksi internet)",
         f"- Spesifikasi: {asal}; tersimpan di `dashboard_spec.json` agar dapat disunting lalu dibangun ulang",
         f"- Tema: **{tema}**", f"- Baris tertanam: {data['n']}; ukuran disimpan sebagai bilangan bulat berskala sehingga penjumlahan di peramban eksak",
         "", "## Komponen", md_tabel(pd.DataFrame([{"Id": c.get("id"), "Jenis": c["type"], "Kolom": ", ".join(str(c.get(k)) for k in ("x", "series", "dim", "rows", "cols") if c.get(k)) or ", ".join(c.get("dims", []))} for c in semua_grafik])),
         "", f"Layout awal: **{spec['layout'].upper()}** · Halaman: {len(spec.get('pages', [])) or 1}",
         f"Slicer: {', '.join(spec['slicers'])}"]
    cek = []
    if a.selftest:
        checks = cfg.get("integrate", {}).get("checks")
        cek = cek_selftest(a, out, data, spec, df, checks if a.acuan else None)
        L += ["", "## Uji otomatis (Chrome headless)", md_tabel(pd.DataFrame([{"Cek": c[0], "Hasil": "LULUS" if c[1] else "GAGAL", "Rincian": c[2]} for c in cek]))]
        for c in cek:
            print(("LULUS " if c[1] else "GAGAL ") + c[0] + " | " + c[2])
    (work / "laporan_dashboard.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(f"Selesai: {out} ({len(html)//1024} KB, tema {tema})")
    if any(not c[1] for c in cek):
        sys.exit(1)


if __name__ == "__main__":
    main()
