#!/usr/bin/env python3
"""Tahap 2 - Data Integration (universal).

Masukan : keluaran tahap 1 (work/collected/*.csv + work/profile.json)
Keluaran: work/integrated/integrated.csv, dim_date.csv, model.json, laporan_integrasi.md
Langkah : (1) pilih tabel fakta, (2) temukan/ikuti relasi banyak-ke-satu, (3) join tanpa mengubah jumlah baris,
          (4) buat Dim_Date + kolom waktu, (5) kolom turunan (bins, split, replace), unpivot, ringkasan group-by,
          (6) validasi, (7) opsional cocokkan dengan berkas angka acuan.
Contoh  : python integrate.py --work work
          python integrate.py --work work --config pipeline.json --acuan acuan.csv
"""
import argparse
import json
import re
import sys
from collections import OrderedDict
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from skill_common import BULAN_EN, BULAN_ID, bulatkan2, gagal, md_tabel, _isi  # noqa: E402

HARI_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def argumen():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--work", default="work", help="folder keluaran tahap 1 (default: work)")
    ap.add_argument("--config", help="JSON berisi bagian 'integrate'")
    ap.add_argument("--fact", help="nama tabel fakta (default: tabel terbesar)")
    ap.add_argument("--primary-date", help="kolom tanggal utama untuk Dim_Date")
    ap.add_argument("--month-names", choices=["en", "id"], help="bahasa nama bulan (default en)")
    ap.add_argument("--dedupe-dims", action="store_true", help="hapus duplikat kunci pada tabel dimensi (Remove Duplicates)")
    ap.add_argument("--acuan", help="CSV angka acuan: dimensi,nilai,jumlah")
    ap.add_argument("--checks", help="JSON definisi cek untuk --acuan (lihat references/format_cek.md)")
    ap.add_argument("--min-coverage", type=float, default=0.9, help="batas kecocokan kunci untuk relasi otomatis")
    return ap.parse_args()


def desimal(s):
    return Decimal(s)


def kunci(s):
    return s.astype(str).str.strip()


def muat(work):
    prof = json.loads((work / "profile.json").read_text(encoding="utf-8"))
    t = {}
    for n in prof["tables"]:
        t[n] = pd.read_csv(work / "collected" / f"{n}.csv", dtype=str, keep_default_na=False, encoding="utf-8")
    return prof, t


def pilih_fakta(prof, t, nama):
    if nama:
        if nama not in t:
            gagal(f"tabel fakta '{nama}' tidak ada. Tabel: {', '.join(t)}")
        return nama
    return max(t, key=lambda n: (len(t[n]), sum(1 for c in prof["tables"][n]["columns"] if c["role"] == "measure")))


def kolom_unik(df, c):
    k = kunci(df[c])
    k = k[k.map(_isi)]
    return len(k) > 0 and k.nunique() == len(k) and len(k) == len(df)


def cari_relasi(fakta_n, t, prof, min_cov):
    rel, catatan = [], []
    F = t[fakta_n]
    for n, T in t.items():
        if n == fakta_n:
            continue
        terbaik = None
        for k in T.columns:
            for f in F.columns:
                if f.strip().lower() != k.strip().lower():
                    continue
                kk = kunci(T[k])
                if len(kk) == 0 or kk.nunique() < 0.9 * len(kk):
                    continue  # bukan kolom kunci (terlalu banyak nilai berulang)
                fv = kunci(F[f])
                fv = fv[fv.map(_isi)]
                if len(fv) == 0:
                    continue
                cov = float(fv.isin(set(kk)).mean())
                if cov >= min_cov and (terbaik is None or cov > terbaik[0]):
                    terbaik = (cov, f, k)
        if terbaik:
            rel.append({"from": f"{fakta_n}.{terbaik[1]}", "to": f"{n}.{terbaik[2]}", "coverage": round(terbaik[0], 4),
                        "origin": "otomatis"})
        else:
            catatan.append(f"Tabel '{n}' tidak terhubung ke fakta (tidak ada kolom kunci dengan kecocokan >= "
                           f"{int(min_cov*100)}%). Tambahkan relasi manual di config.")
    return rel, catatan


def pisah(ref):
    t, c = ref.split(".", 1)
    return t, c


def gabung(F, t, relasi, dedupe, lap):
    """Left join banyak-ke-satu. Jumlah baris fakta tidak boleh berubah."""
    n0 = len(F)
    hasil = F.copy()
    ditambah = OrderedDict()
    info_rel = []
    for r in relasi:
        tf, cf = pisah(r["from"])
        tt, ct = pisah(r["to"])
        T = t[tt].copy()
        kt = kunci(T[ct])
        dup = int(kt.duplicated().sum())
        if dup:
            if dedupe:
                T = T.loc[~kt.duplicated()].copy()
                lap.append(f"Relasi {r['from']} -> {r['to']}: {dup} kunci duplikat pada dimensi dihapus "
                           f"(Remove Duplicates, baris pertama dipertahankan).")
            else:
                gagal(f"kunci '{tt}.{ct}' tidak unik ({dup} duplikat). Join akan menggandakan baris. "
                      f"Perbaiki sumber atau jalankan dengan --dedupe-dims.")
        T["__k"] = kunci(T[ct])
        fk = kunci(hasil[cf])
        yatim = int((~fk.isin(set(T["__k"])) & fk.map(_isi)).sum())
        kosong = int((~fk.map(_isi)).sum())
        tambah = [c for c in T.columns if c not in (ct, "__k")]
        ren = {}
        for c in tambah:
            ren[c] = c if c not in hasil.columns else f"{c} ({tt})"
            while ren[c] in hasil.columns:
                ren[c] += "'"
        Tp = T[["__k"] + tambah].rename(columns=ren)
        hasil["__k"] = fk
        sebelum = len(hasil)
        hasil = hasil.merge(Tp, on="__k", how="left").drop(columns="__k")
        if len(hasil) != sebelum:
            gagal(f"join {r['from']} -> {r['to']} mengubah jumlah baris ({sebelum} -> {len(hasil)}).")
        hasil[list(ren.values())] = hasil[list(ren.values())].fillna("")
        info_rel.append({**r, "orphans": yatim, "null_keys": kosong, "added": list(ren.values()),
                         "renamed": {k: v for k, v in ren.items() if k != v}})
    if len(hasil) != n0:
        gagal("jumlah baris berubah setelah join.")
    return hasil, info_rel


def tambah_waktu(df, kolom_tgl, utama, bahasa):
    nama_bulan = BULAN_ID if bahasa == "id" else BULAN_EN
    lap = []
    dt = pd.to_datetime(df[utama], errors="coerce", format="%Y-%m-%d") if utama else None
    dim = None
    if utama is not None:
        ok = dt.notna()
        lo, hi = dt[ok].min().year, dt[ok].max().year
        dias = pd.date_range(date(lo, 1, 1), date(hi, 12, 31), freq="D")
        dim = pd.DataFrame({"Date": dias.strftime("%Y-%m-%d"), "Year": dias.year.astype(str),
                            "Quarter": ["Q" + str((m - 1) // 3 + 1) for m in dias.month],
                            "Year-Month": dias.strftime("%Y-%m"),
                            "Month Name": [nama_bulan[m - 1] for m in dias.month],
                            "Month Number": dias.month.astype(str), "Day": dias.day.astype(str),
                            "Weekday": [HARI_EN[w] for w in dias.weekday]})
        peta = dim.set_index("Date")
        for c in ["Year", "Quarter", "Year-Month", "Month Name", "Month Number"]:
            nama = c if c not in df.columns else f"{c} ({utama})"
            df[nama] = df[utama].map(peta[c]).fillna("")
        lap.append(f"Dim_Date: {lo}-01-01 sampai {hi}-12-31 ({len(dim)} hari), dihubungkan ke '{utama}' "
                   f"(1 baris Dim_Date : banyak baris fakta).")
    for c in kolom_tgl:
        if c == utama:
            continue
        d2 = pd.to_datetime(df[c], errors="coerce", format="%Y-%m-%d")
        df[f"{c} Year"] = d2.dt.year.astype("Int64").astype(str).replace("<NA>", "")
        df[f"{c} Year-Month"] = d2.dt.strftime("%Y-%m").fillna("")
        lap.append(f"Kolom tanggal '{c}' memperoleh '{c} Year' dan '{c} Year-Month' (relasi tidak aktif; "
                   f"padanan USERELATIONSHIP).")
    return df, dim, lap


def terapkan_turunan(df, daftar, lap):
    for d in daftar:
        tipe = d["type"]
        if tipe == "bins":
            src = df[d["source"]]
            def lab(v):
                if not _isi(v):
                    return d.get("null", "")
                x = Decimal(v)
                for r in d["rules"]:
                    op, val = r["op"], Decimal(str(r["value"]))
                    if (op == ">" and x > val) or (op == ">=" and x >= val) or (op == "<" and x < val) \
                            or (op == "<=" and x <= val) or (op == "==" and x == val):
                        return r["label"]
                return d.get("else", "")
            df[d["name"]] = src.map(lab)
            lap.append(f"Kolom bersyarat '{d['name']}' dari '{d['source']}': " +
                       ", ".join(f"{k}={v}" for k, v in df[d['name']].value_counts().items()))
        elif tipe == "split":
            bag = df[d["source"]].str.split(d["delimiter"], expand=True)
            for i, nm in enumerate(d["names"]):
                df[nm] = bag[i] if i in bag.columns else ""
            lap.append(f"Split '{d['source']}' dengan '{d['delimiter']}' menjadi {', '.join(d['names'])}.")
        elif tipe == "replace":
            tujuan = d.get("name", d["source"])
            df[tujuan] = df[d["source"]].replace(d["map"])
            lap.append(f"Replace nilai pada '{d['source']}' -> '{tujuan}' ({len(d['map'])} aturan).")
        else:
            gagal(f"jenis kolom turunan tidak dikenal: {tipe}")
    return df


def ringkasan(df, daftar, out, lap):
    for s in daftar:
        g = s["group"]
        agg = s.get("agg", {})
        baris = []
        for kunci_g, sub in df.groupby(g, sort=True):
            kunci_g = kunci_g if isinstance(kunci_g, tuple) else (kunci_g,)
            r = dict(zip(g, kunci_g))
            for kol, fn in agg.items():
                v = [Decimal(x) for x in sub[kol] if _isi(x)]
                r[f"{fn}({kol})"] = str(bulatkan2(sum(v, Decimal(0)))) if fn == "sum" else \
                    (str(len(sub)) if fn == "count" else str(bulatkan2(sum(v, Decimal(0)) / len(v))) if v else "")
            if not agg:
                r["count"] = len(sub)
            baris.append(r)
        pd.DataFrame(baris).to_csv(out / f"ringkasan_{s['name']}.csv", index=False, encoding="utf-8")
        lap.append(f"Group By '{s['name']}' ({', '.join(g)}): {len(baris)} baris -> ringkasan_{s['name']}.csv")


def unpivot(t, daftar, out, lap):
    for u in daftar:
        T = t[u["table"]]
        m = T.melt(id_vars=u["id_vars"], value_vars=u["value_vars"], var_name=u.get("var_name", "Attribute"),
                   value_name=u.get("value_name", "Value"))
        m.to_csv(out / f"unpivot_{u['name']}.csv", index=False, encoding="utf-8")
        lap.append(f"Unpivot '{u['table']}' -> unpivot_{u['name']}.csv ({len(m)} baris).")


def jumlah_per_grup(df, grup, ukuran, where, fungsi="sum"):
    sub = df
    for k, v in (where or {}).items():
        sub = sub[sub[k].str.strip() == str(v)]
    hasil = {}
    if not grup:
        v = [Decimal(x) for x in sub[ukuran] if _isi(x)]
        return {"All": sum(v, Decimal(0))}
    for kg, s2 in sub.groupby(grup, sort=False):
        kg = kg if isinstance(kg, tuple) else (kg,)
        v = [Decimal(x) for x in s2[ukuran] if _isi(x)]
        hasil["|".join(str(x).strip() for x in kg)] = sum(v, Decimal(0))
    return hasil


def cocokkan_acuan(df, acuan_path, cek, lap_md):
    ac = pd.read_csv(acuan_path, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    total = ok = 0
    salah = []
    per_dim = OrderedDict()
    for c in cek:
        ref = ac[ac["dimensi"] == c["dimensi"]]
        hitung = jumlah_per_grup(df, c.get("group", []), c["measure"], c.get("where"))
        t = o = 0
        for r in ref.itertuples(index=False):
            t += 1
            k = "|".join(x.strip() for x in str(r.nilai).split("|"))
            v = hitung.get(k)
            if v is not None and bulatkan2(v) == bulatkan2(Decimal(r.jumlah)):
                o += 1
            else:
                salah.append((c["dimensi"], r.nilai, r.jumlah, None if v is None else str(bulatkan2(v))))
        per_dim[c["dimensi"]] = (o, t)
        total += t
        ok += o
    lap_md.append(f"Pencocokan angka acuan: **{ok} dari {total}** butir cocok sampai 2 desimal (pembulatan half-up).")
    lap_md.append(md_tabel(pd.DataFrame([{"Dimensi": k, "Cocok": v[0], "Butir": v[1]} for k, v in per_dim.items()])))
    if salah:
        lap_md.append("Selisih (maksimal 20):")
        lap_md.append(md_tabel(pd.DataFrame(salah[:20], columns=["Dimensi", "Nilai", "Acuan", "Hasil"])))
    return ok, total


def main():
    a = argumen()
    work = Path(a.work)
    cfg = json.loads(Path(a.config).read_text(encoding="utf-8")).get("integrate", {}) if a.config else {}
    prof, t = muat(work)
    out = work / "integrated"
    out.mkdir(parents=True, exist_ok=True)
    lap = []  # catatan umum

    fakta_n = pilih_fakta(prof, t, a.fact or cfg.get("fact"))
    lap.append(f"Tabel fakta: `{fakta_n}` ({len(t[fakta_n])} baris).")

    relasi = cfg.get("relations")
    catatan_rel = []
    if relasi is None:
        relasi, catatan_rel = cari_relasi(fakta_n, t, prof, a.min_coverage)
    else:
        for r in relasi:
            r.setdefault("origin", "config")
    dedupe = a.dedupe_dims or cfg.get("dedupe_dims", False)

    # unpivot (tabel terpisah, tidak mengubah fakta)
    unpivot(t, cfg.get("unpivot", []), out, lap)

    jml_awal = len(t[fakta_n])
    ukuran = [c["name"] for c in prof["tables"][fakta_n]["columns"] if c["role"] == "measure"]
    jumlah_sebelum = {m: sum((Decimal(x) for x in t[fakta_n][m] if _isi(x)), Decimal(0)) for m in ukuran}

    df, info_rel = gabung(t[fakta_n], t, relasi, dedupe, lap)

    # tanggal
    kol_tgl = [c["name"] for c in prof["tables"][fakta_n]["columns"] if c["role"] == "date"]
    utama = a.primary_date or cfg.get("primary_date")
    if not utama and kol_tgl:
        pref = [c for c in kol_tgl if re.search(r"order|transaksi|transaction|tanggal|date", c, re.I)]
        utama = (pref or kol_tgl)[0]
    df, dim_date, lap_t = tambah_waktu(df, kol_tgl, utama, a.month_names or cfg.get("month_names", "en"))
    lap += lap_t
    if dim_date is not None:
        dim_date.to_csv(out / "dim_date.csv", index=False, encoding="utf-8")

    df = terapkan_turunan(df, cfg.get("derived", []), lap)
    ringkasan(df, cfg.get("summaries", []), out, lap)

    # validasi
    cek = []
    cek.append(("Jumlah baris tidak berubah setelah join", len(df) == jml_awal, f"{jml_awal} -> {len(df)}"))
    for m in ukuran:
        sesudah = sum((Decimal(x) for x in df[m] if _isi(x)), Decimal(0))
        cek.append((f"Jumlah '{m}' tidak berubah", sesudah == jumlah_sebelum[m], f"{jumlah_sebelum[m]} -> {sesudah}"))
    for r in info_rel:
        cek.append((f"Tanpa kunci yatim {r['from']} -> {r['to']}", r["orphans"] == 0, f"yatim={r['orphans']}, kunci kosong={r['null_keys']}"))
    gagal_validasi = [c for c in cek if not c[1]]

    df.to_csv(out / "integrated.csv", index=False, encoding="utf-8")

    # model
    kolom_hasil = []
    pf = {c["name"]: c for c in prof["tables"][fakta_n]["columns"]}
    for c in df.columns:
        if c in pf:
            kolom_hasil.append({**pf[c], "origin": fakta_n})
        else:
            dari = next((t_n for t_n, T in t.items() if t_n != fakta_n and c.split(" (")[0] in T.columns), None)
            pc = next((x for x in prof["tables"].get(dari, {"columns": []})["columns"] if x["name"] == c.split(" (")[0]), None) if dari else None
            kolom_hasil.append({**(pc or {"name": c, "dtype": "text", "role": "dimension"}), "name": c, "origin": dari or "turunan"})
    # kolom turunan waktu & lainnya: tentukan peran & tipe dari isi
    for k in kolom_hasil:
        if k["origin"] in ("turunan",) or k["name"] not in pf and k["origin"] == "turunan":
            vals = df[k["name"]]
            k["distinct"] = int(vals.nunique())
            k["role"] = "dimension"
            k["dtype"] = "text"
    model = {"fact": fakta_n, "rows": len(df), "relations": info_rel, "primary_date": utama,
             "date_columns": kol_tgl, "measures": [m for m in ukuran],
             "columns": kolom_hasil, "dim_date": bool(dim_date is not None)}
    (out / "model.json").write_text(json.dumps(model, ensure_ascii=False, indent=1), encoding="utf-8")

    # acuan
    L = ["# Laporan Integrasi Data (Tahap 2)", ""] + [f"- {x}" for x in lap]
    if catatan_rel:
        L += ["", "## Peringatan relasi"] + [f"- {x}" for x in catatan_rel]
    L += ["", "## Relasi", md_tabel(pd.DataFrame([{"Dari": r["from"], "Ke": r["to"], "Asal": r["origin"],
                                                  "Yatim": r["orphans"], "Kolom ditambah": ", ".join(r["added"])}
                                                 for r in info_rel])) if info_rel else "Tidak ada relasi (satu tabel)."]
    L += ["", "## Validasi", md_tabel(pd.DataFrame([{"Cek": c[0], "Hasil": "LULUS" if c[1] else "GAGAL", "Rincian": c[2]} for c in cek]))]
    acuan_path = a.acuan or cfg.get("acuan")
    ok_acuan = True
    if acuan_path:
        cek_def = cfg.get("checks")
        if a.checks:
            cek_def = json.loads(Path(a.checks).read_text(encoding="utf-8"))
        if not cek_def:
            gagal("--acuan membutuhkan definisi cek (--checks atau config.integrate.checks).")
        L += ["", "## Pencocokan angka acuan"]
        ok, total = cocokkan_acuan(df, acuan_path, cek_def, L)
        ok_acuan = ok == total
        print(f"[acuan] {ok}/{total} butir cocok")
    (work / "laporan_integrasi.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    for x in catatan_rel:
        print("PERINGATAN " + x)
    for c in cek:
        print(("LULUS " if c[1] else "GAGAL ") + c[0] + " | " + c[2])
    print(f"Selesai. integrated.csv: {len(df)} baris x {len(df.columns)} kolom -> {out/'integrated.csv'}")
    if gagal_validasi or not ok_acuan:
        sys.exit(1)


if __name__ == "__main__":
    main()
