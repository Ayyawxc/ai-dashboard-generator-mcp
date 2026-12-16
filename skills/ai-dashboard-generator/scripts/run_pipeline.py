#!/usr/bin/env python3
"""Menjalankan tiga tahap berurutan: pengumpulan -> integrasi -> dashboard.

Contoh (Superstore):
  python scripts/run_pipeline.py --config references/contoh_superstore/pipeline_superstore.json --selftest
Contoh (data sendiri, tanpa konfigurasi):
  python scripts/run_pipeline.py --source data.csv --title "Dashboard Saya"
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


CWD = None  # folder berkas config: jalur relatif di dalam config dihitung dari sini


def jalankan(nama, cmd):
    print(f"\n===== {nama} =====", flush=True)
    r = subprocess.run([sys.executable, "-I", *map(str, cmd)], cwd=CWD)
    if r.returncode != 0:
        print(f"\nBERHENTI: {nama} gagal (kode {r.returncode}). Perbaiki masalah di atas sebelum lanjut.", file=sys.stderr)
        sys.exit(r.returncode)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", action="append", default=[], help="berkas CSV/XLSX/XLS atau folder (boleh diulang); tidak perlu bila --config punya collect.sources")
    ap.add_argument("--config", help="pipeline JSON (bagian collect, integrate, dashboard)")
    ap.add_argument("--acuan", help="CSV angka acuan (menimpa integrate.acuan pada config)")
    ap.add_argument("--out", default="work", help="folder kerja (default: work)")
    ap.add_argument("--title")
    ap.add_argument("--locale", choices=["id", "en"])
    ap.add_argument("--dedupe-dims", action="store_true")
    ap.add_argument("--theme", choices=["auto", "glass", "lapang", "editorial", "slate", "plain"], default="auto")
    ap.add_argument("--desain", choices=["executive", "explorer", "story", "bento"], help="Executive Overview (default), Analytics Explorer, Storytelling, atau Bento")
    ap.add_argument("--layout", choices=["a", "b", "c", "d", "e"], type=str.lower)
    ap.add_argument("--fokus", action="append", default=[], help="Ukuran:Dimensi[:avg|sum], satu halaman per fokus")
    ap.add_argument("--theme-css", help="CSS tema khusus (menggantikan folder theme)")
    ap.add_argument("--default-theme", choices=["light", "dark"])
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--klasik", action="store_true", help="pakai grafik dari spesifikasi dengan tata letak a-e, bukan panel bawaan desain")
    ap.add_argument("--tanpa-pdf", action="store_true", help="sembunyikan tombol Ekspor PDF di dashboard (untuk artifact)")
    ap.add_argument("--pdf", action="store_true", help="ekspor juga ke PDF (satu halaman per fokus)")
    ap.add_argument("--pdf-mode", choices=["terang", "gelap"], default="terang")
    a = ap.parse_args()

    global CWD
    # semua jalur dari baris perintah dijadikan absolut agar tidak bergantung pada folder kerja
    a.out = str(Path(a.out).resolve())
    a.source = [str(Path(x).resolve()) for x in a.source]
    for k in ("config", "acuan", "theme_css"):
        if getattr(a, k):
            setattr(a, k, str(Path(getattr(a, k)).resolve()))
    cfg = {}
    if a.config:
        cfg = json.loads(Path(a.config).read_text(encoding="utf-8"))
        CWD = str(Path(a.config).parent)
    if not a.source and not cfg.get("collect", {}).get("sources"):
        ap.error("beri --source atau --config yang berisi collect.sources")

    # Tahap 1
    c = [HERE / "collect.py", "--out", a.out]
    for s in a.source:
        c += ["--source", s]
    if a.config and cfg.get("collect", {}).get("sources") and not a.source:
        c += ["--config", a.config]
    jalankan("TAHAP 1: PENGUMPULAN DATA", c)

    # Tahap 2
    i = [HERE / "integrate.py", "--work", a.out]
    if a.config:
        i += ["--config", a.config]
    if a.acuan:
        i += ["--acuan", a.acuan]
    if a.dedupe_dims:
        i += ["--dedupe-dims"]
    jalankan("TAHAP 2: INTEGRASI DATA", i)

    # Tahap 3
    b = [HERE / "build_dashboard.py", "--work", a.out, "--theme", a.theme]
    if a.config:
        b += ["--config", a.config]
        if cfg.get("dashboard"):
            b += ["--spec", a.config]
    if a.acuan:
        b += ["--acuan", a.acuan]
    if a.title:
        b += ["--title", a.title]
    if a.locale:
        b += ["--locale", a.locale]
    if a.desain:
        b += ["--desain", a.desain]
    if a.layout:
        b += ["--layout", a.layout]
    for f in a.fokus:
        b += ["--fokus", f]
    if a.theme_css:
        b += ["--theme-css", a.theme_css]
    if a.default_theme:
        b += ["--default-theme", a.default_theme]
    if a.klasik:
        b += ["--klasik"]
    if a.tanpa_pdf:
        b += ["--tanpa-pdf"]
    if a.selftest:
        b += ["--selftest"]
    jalankan("TAHAP 3: VISUALISASI DASHBOARD", b)
    if a.pdf:
        jalankan("EKSPOR PDF", [HERE / "export_pdf.py", "--html", str(Path(a.out) / "dashboard.html"), "--out", str(Path(a.out) / "dashboard.pdf"), "--mode", a.pdf_mode])
    print(f"\nSELESAI. Dashboard: {Path(a.out) / 'dashboard.html'}")


if __name__ == "__main__":
    main()
