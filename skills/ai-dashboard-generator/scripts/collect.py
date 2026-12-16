#!/usr/bin/env python3
"""Tahap 1 - Data Collection (universal).

Membaca CSV, Excel (.xlsx/.xls) dan/atau tabel MySQL, mendeteksi encoding, pemisah kolom, tanda desimal dan format
tanggal, lalu menulis tabel bersih (UTF-8, tanggal ISO, desimal bertitik) dan profil data (profile.json).

Contoh:
  python collect.py --source data/penjualan.csv --out work
  python collect.py --source transaksi.csv --source pelanggan.xlsx --out work
  python collect.py --source cabang_2016.csv --source cabang_2017.csv --append --name penjualan --out work
  python collect.py --mysql-host 127.0.0.1 --mysql-user root --mysql-database toko --mysql-tables pelanggan,produk \
                    --mysql-password-env DB_PASSWORD --fallback-csv-dir data --source transaksi.csv --out work
Kata sandi MySQL tidak pernah ditulis di berkas; ambil dari variabel lingkungan.
"""
import argparse
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from skill_common import (BULAN_EN, baca_csv, baca_excel, deteksi_desimal, deteksi_tanggal, gagal,  # noqa: E402
                          hitung_desimal, ke_desimal_teks, ke_iso, md_tabel, tebak_peran, AVG_NAME, _isi)


def argumen():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", action="append", default=[], help="berkas CSV/XLSX/XLS atau folder; boleh diulang")
    ap.add_argument("--out", default="work", help="folder keluaran (default: work)")
    ap.add_argument("--config", help="JSON berisi bagian 'collect' (sumber dengan pengaturan per berkas)")
    ap.add_argument("--append", action="store_true", help="gabungkan semua sumber berstruktur sama menjadi satu tabel (UNION)")
    ap.add_argument("--name", help="nama tabel (untuk satu sumber atau hasil --append)")
    ap.add_argument("--decimal", choices=[".", ","], help="paksa tanda desimal bila deteksi ambigu")
    ap.add_argument("--date-order", choices=["dmy", "mdy"], help="paksa urutan tanggal bila deteksi ambigu")
    ap.add_argument("--encoding", help="paksa encoding (default: deteksi otomatis)")
    ap.add_argument("--mysql-host")
    ap.add_argument("--mysql-port", type=int, default=3306)
    ap.add_argument("--mysql-user", default="root")
    ap.add_argument("--mysql-database")
    ap.add_argument("--mysql-tables", help="nama tabel dipisah koma")
    ap.add_argument("--mysql-password-env", default="DB_PASSWORD", help="nama variabel lingkungan berisi kata sandi")
    ap.add_argument("--fallback-csv-dir", help="folder CSV pengganti bila MySQL tidak dapat dihubungi (ditandai BUKAN MySQL)")
    return ap.parse_args()


def aman(nama):
    return re.sub(r"[^\w\-. ]+", "_", nama).strip() or "tabel"


def kumpulkan_sumber(a):
    s = []
    cfg = {}
    if a.config:
        cfg = json.loads(Path(a.config).read_text(encoding="utf-8")).get("collect", {})
        for x in cfg.get("sources", []):
            s.append(x if isinstance(x, dict) else {"path": x})
        a.append = a.append or cfg.get("append", False)
        a.name = a.name or cfg.get("name")
    for p in a.source:
        s.append({"path": p})
    hasil = []
    for x in s:
        p = Path(x["path"]).expanduser()
        if p.is_dir():
            for f in sorted(p.iterdir()):
                if f.suffix.lower() in (".csv", ".tsv", ".txt", ".xlsx", ".xlsm", ".xls"):
                    hasil.append({**x, "path": str(f)})
        else:
            hasil.append({**x, "path": str(p)})
    return hasil


def baca_sumber(x, a):
    p = Path(x["path"])
    enc = x.get("encoding") or a.encoding
    if p.suffix.lower() in (".xlsx", ".xlsm", ".xls"):
        out = []
        lembar_semua = baca_excel(p)
        for lembar, df, info in lembar_semua:
            out.append((aman(f"{p.stem}_{lembar}" if len(lembar_semua) > 1 else p.stem), df, info))
        return out
    df, info = baca_csv(p, encoding=enc, sep=x.get("sep"))
    return [(aman(x.get("name") or p.stem), df, info)]


def baca_mysql(a):
    """Mengembalikan (daftar tabel, daftar peringatan)."""
    tabel = [t.strip() for t in a.mysql_tables.split(",") if t.strip()]
    peringatan = []
    try:
        import pymysql
        kon = pymysql.connect(host=a.mysql_host, port=a.mysql_port, user=a.mysql_user,
                              password=os.environ.get(a.mysql_password_env, ""),
                              database=a.mysql_database, connect_timeout=5)
        hasil = []
        with kon.cursor() as cur:
            for t in tabel:
                cur.execute(f"SELECT * FROM `{t}`")
                kolom = [d[0] for d in cur.description]
                baris = [["" if v is None else (v.strftime("%Y-%m-%d") if hasattr(v, "strftime") and not isinstance(v, datetime)
                                                else v.strftime("%Y-%m-%d %H:%M:%S") if isinstance(v, datetime) else str(v))
                          for v in r] for r in cur.fetchall()]
                hasil.append((aman(t), pd.DataFrame(baris, columns=kolom, dtype=str),
                              {"kind": "mysql", "host": a.mysql_host, "port": a.mysql_port,
                               "database": a.mysql_database, "table": t}))
        kon.close()
        return hasil, peringatan
    except Exception as e:  # noqa
        if not a.fallback_csv_dir:
            gagal(f"MySQL tidak dapat dibaca ({e}). Nyalakan MySQL atau beri --fallback-csv-dir untuk mode CSV.")
        peringatan.append(f"BUKAN MySQL: koneksi gagal ({type(e).__name__}); tabel {', '.join(tabel)} dibaca dari CSV "
                          f"pada {a.fallback_csv_dir}. Hasil ini tidak boleh dilaporkan sebagai uji dengan MySQL.")
        print("PERINGATAN: " + peringatan[-1])
        hasil = []
        for t in tabel:
            f = Path(a.fallback_csv_dir) / f"{t}.csv"
            df, info = baca_csv(f)
            info = {**info, "kind": "csv-pengganti-mysql", "table": t}
            hasil.append((aman(t), df, info))
        return hasil, peringatan


def profil_dan_normalkan(nama, df, a, x):
    """Mengembalikan (DataFrame bersih, profil tabel)."""
    n = len(df)
    kolom_profil = []
    bersih = {}
    peringatan = []
    for c in df.columns:
        s = df[c]
        isi = [v for v in s if _isi(v)]
        dtype, info = "text", {}
        paksa_des = x.get("decimal") or a.decimal
        urutan = x.get("date_order") or a.date_order
        awalan_nol = any(re.match(r"^0\d", v.strip()) for v in isi)
        tgl = deteksi_tanggal(isi, urutan) if isi else None
        if tgl:
            fmt, amb, urut = tgl
            dtype = "date"
            info = {"date_format": fmt, "date_order": urut}
            if amb:
                info["ambigu"] = True
                peringatan.append(f"Kolom '{c}': tanggal ambigu (semua bagian <= 12). Dipakai bulan/hari/tahun; "
                                  f"jika salah, jalankan ulang dengan --date-order dmy.")
            bersih[c] = [ke_iso(v, fmt) for v in s]
        elif isi and not awalan_nol and (num := deteksi_desimal(isi, paksa_des)):
            jenis, dsep, tsep, amb = num
            dtype = jenis
            info = {"decimal_sep": dsep, "thousands_sep": tsep}
            if amb and not paksa_des:
                info["ambigu"] = True
                peringatan.append(f"Kolom '{c}': semua nilai berpola 'n.nnn' sehingga titik bisa pemisah ribuan atau "
                                  f"desimal. Dipakai titik = desimal; cek dengan sumber, atau pakai --decimal.")
            bersih[c] = [ke_desimal_teks(v, dsep, tsep) for v in s]
        else:
            bersih[c] = [v for v in s]
        vals = [v for v in bersih[c] if _isi(v)]
        distinct = len(set(vals))
        unik = bool(vals) and distinct == len(vals) == n
        peran = tebak_peran(c, dtype, n, distinct, unik)
        kp = {"name": c, "dtype": dtype, "role": peran, "null": n - len(vals),
              "null_pct": round(100 * (n - len(vals)) / n, 2) if n else 0, "distinct": distinct,
              "sample": list(dict.fromkeys(vals))[:3], **info}
        if dtype in ("integer", "decimal") and vals:
            from decimal import Decimal
            d = [Decimal(v) for v in vals]
            kp["min"], kp["max"] = str(min(d)), str(max(d))
            kp["decimals"] = hitung_desimal(vals)
            if peran == "measure":
                kp["agg"] = "avg" if AVG_NAME.search(c) else "sum"
        elif dtype == "date" and vals:
            kp["min"], kp["max"] = min(vals), max(vals)
        if dtype == "text":
            tepi = sum(1 for v in s if v != v.strip())
            if tepi:
                kp["edge_spaces"] = tepi
                peringatan.append(f"Kolom '{c}': {tepi} nilai berspasi di tepi (dibiarkan apa adanya; "
                                  f"tahap integrasi memangkasnya hanya saat mencocokkan kunci).")
        if kp["null"] == n:
            peringatan.append(f"Kolom '{c}' kosong seluruhnya.")
        kolom_profil.append(kp)
    out = pd.DataFrame(bersih, columns=list(df.columns))
    dup = int(out.duplicated().sum())
    if dup:
        peringatan.append(f"{dup} baris duplikat penuh (seluruh kolom sama).")
    return out, {"rows": n, "columns": kolom_profil, "duplicate_rows": dup, "warnings": peringatan}


def tulis_laporan(path, profil):
    L = ["# Laporan Pengumpulan Data (Tahap 1)", ""]
    L.append(f"Dibuat: {profil['generated']}")
    L.append("")
    L.append("## Sumber")
    for s in profil["sources"]:
        L.append("- " + ", ".join(f"{k}={v}" for k, v in s.items()))
    if profil["warnings"]:
        L += ["", "## Peringatan global"] + [f"- {w}" for w in profil["warnings"]]
    for nama, t in profil["tables"].items():
        L += ["", f"## Tabel `{nama}` ({t['rows']:,} baris, {len(t['columns'])} kolom)".replace(",", ".")]
        df = pd.DataFrame([{"Kolom": k["name"], "Tipe": k["dtype"], "Peran": k["role"], "Kosong": k["null"],
                            "Unik": k["distinct"], "Min": k.get("min", ""), "Maks": k.get("max", ""),
                            "Contoh": "; ".join(k["sample"])[:40]} for k in t["columns"]])
        L.append(md_tabel(df))
        if t["warnings"]:
            L += ["", "Peringatan:"] + [f"- {w}" for w in t["warnings"]]
    path.write_text("\n".join(L) + "\n", encoding="utf-8")


def main():
    a = argumen()
    out = Path(a.out)
    (out / "collected").mkdir(parents=True, exist_ok=True)
    tabel, sumber, peringatan_global = [], [], []

    if a.mysql_host and a.mysql_tables and a.mysql_database:
        t, p = baca_mysql(a)
        tabel += [(n, d, i, {}) for n, d, i in t]
        peringatan_global += p
    for x in kumpulkan_sumber(a):
        for n, d, i in baca_sumber(x, a):
            tabel.append((n, d, i, x))
    if not tabel:
        gagal("tidak ada sumber. Beri --source <berkas/folder> dan/atau --mysql-*.")

    if a.append:
        kolom = list(tabel[0][1].columns)
        tak_sama = [n for n, d, _, _ in tabel if list(d.columns) != kolom]
        if tak_sama:
            gagal(f"--append membutuhkan kolom identik; berbeda pada: {', '.join(tak_sama)}")
        gab = pd.concat([d for _, d, _, _ in tabel], ignore_index=True)
        peringatan_global.append(f"Append: {len(tabel)} sumber ({', '.join(n for n, *_ in tabel)}) digabung menjadi "
                                 f"{len(gab)} baris.")
        tabel = [(a.name or "gabungan", gab, {"kind": "append", "jumlah_sumber": len(tabel)}, {})]
    elif a.name and len(tabel) == 1:
        tabel[0] = (aman(a.name), tabel[0][1], tabel[0][2], tabel[0][3])

    profil = {"generated": datetime.now().strftime("%Y-%m-%d %H:%M"), "sources": [], "warnings": peringatan_global,
              "tables": {}}
    for n, d, info, x in tabel:
        if len(d) == 0:
            gagal(f"tabel '{n}' kosong.")
        bersih, pt = profil_dan_normalkan(n, d, a, x)
        bersih.to_csv(out / "collected" / f"{n}.csv", index=False, encoding="utf-8")
        profil["tables"][n] = pt
        profil["sources"].append({"table": n, **info})
        print(f"[tabel] {n}: {len(bersih)} baris, {len(bersih.columns)} kolom -> collected/{n}.csv")
        for w in pt["warnings"]:
            print("  PERINGATAN:", w)
    (out / "profile.json").write_text(json.dumps(profil, ensure_ascii=False, indent=1), encoding="utf-8")
    tulis_laporan(out / "laporan_pengumpulan.md", profil)
    print(f"Selesai. Profil: {out/'profile.json'} ; laporan: {out/'laporan_pengumpulan.md'}")


if __name__ == "__main__":
    main()
