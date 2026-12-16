#!/usr/bin/env python3
"""Ekspor dashboard.html ke PDF: satu halaman PDF per halaman dashboard (satu per fokus).

Dibuka dengan media layar pada 1440x900, sehingga tata letaknya sama dengan yang terlihat di
peramban. Angka diambil dari keadaan tanpa filter. Butuh playwright dan Chrome/Chromium;
penggabungan halaman memakai pypdf (bila tidak ada, tiap halaman disimpan sebagai berkas terpisah).

  python scripts/export_pdf.py --html work/dashboard.html --out work/dashboard.pdf [--mode terang|gelap] [--desain story]
"""
import argparse
import sys
from pathlib import Path


def gagal(pesan):
    print("GAGAL:", pesan, file=sys.stderr)
    sys.exit(1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--html", default="work/dashboard.html")
    ap.add_argument("--out", help="berkas PDF keluaran (default: sama dengan HTML, ekstensi .pdf)")
    ap.add_argument("--mode", choices=["terang", "gelap"], default="terang")
    ap.add_argument("--desain", choices=["executive", "explorer", "story", "bento"], help="ganti desain sebelum dicetak")
    ap.add_argument("--chrome", help="jalur Chrome/Chromium")
    a = ap.parse_args()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        gagal("butuh playwright (pip install playwright).")
    html = Path(a.html)
    if not html.exists():
        gagal(f"{html} tidak ditemukan; bangun dashboard dulu.")
    out = Path(a.out) if a.out else html.with_suffix(".pdf")
    chrome = a.chrome or next((p for p in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser") if Path(p).exists()), None)
    bagian = []
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=chrome, args=["--no-sandbox"]) if chrome else p.chromium.launch(args=["--no-sandbox"])
        pg = br.new_page(viewport={"width": 1440, "height": 900})
        pg.emulate_media(media="screen")
        galat = []
        pg.on("pageerror", lambda e: galat.append(str(e)))
        pg.goto(html.resolve().as_uri())
        pg.wait_for_timeout(600)
        pg.evaluate("m => { document.documentElement.dataset.theme = m; }", "dark" if a.mode == "gelap" else "light")
        if a.desain:
            pg.evaluate("d => window.__api.setDesain(d)", a.desain)
        n = pg.evaluate("() => (window.__api && window.__api.pageCount) ? window.__api.pageCount() : 1")
        for i in range(n):
            pg.evaluate("i => window.__api.setPage(i)", i)
            pg.wait_for_timeout(700)
            f = out.with_name(f"{out.stem}_hal{i + 1}.pdf")
            pg.pdf(path=str(f), width="1440px", height="900px", print_background=True, page_ranges="1", margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
            bagian.append(f)
        br.close()
    if galat:
        print("Peringatan JavaScript:", "; ".join(galat)[:200])
    try:
        from pypdf import PdfWriter
        w = PdfWriter()
        for f in bagian:
            w.append(str(f))
        with open(out, "wb") as fh:
            w.write(fh)
        for f in bagian:
            f.unlink()
        print(f"PDF: {out} ({len(bagian)} halaman)")
    except ImportError:
        print("pypdf tidak ada; halaman disimpan terpisah:", ", ".join(str(f) for f in bagian))


if __name__ == "__main__":
    main()
