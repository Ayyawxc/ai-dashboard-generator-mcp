"""Fungsi bersama (disalin ke tiap skill agar setiap skill bisa berdiri sendiri).

Prinsip: semua nilai dibaca sebagai TEKS lebih dulu. Angka dikonversi dengan Decimal,
tidak pernah dengan locale sistem (menghindari galat "titik dibaca sebagai pemisah ribuan").
"""
import csv
import io
import json
import re
import sys
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

import pandas as pd

NULL_TOKENS = {"", "null", "none", "nan", "n/a", "na", "#n/a"}
BULAN_EN = ["January", "February", "March", "April", "May", "June", "July",
            "August", "September", "October", "November", "December"]
BULAN_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
            "Agustus", "September", "Oktober", "November", "Desember"]
ID_NAME = re.compile(r"(^|[\s_\-])(id|kode|code|no|nomor|number|zip|postal|phone|telp|nik|nim|nidn|nip|sku)($|[\s_\-])|\bid$", re.I)
AVG_NAME = re.compile(r"discount|diskon|rate|ratio|pct|percent|persen|margin|price|harga|score|skor|rating|suhu|temp|\bipk\b|\bips\b|\bgpa\b|grade|^nilai($|[ _](akhir|angka|uts|uas|tugas|kuis|praktikum|rata))", re.I)


def gagal(pesan):
    print(f"\nGAGAL: {pesan}", file=sys.stderr)
    sys.exit(1)


def md_tabel(df):
    k = "| " + " | ".join(map(str, df.columns)) + " |"
    g = "|" + "|".join("---" for _ in df.columns) + "|"
    return "\n".join([k, g] + ["| " + " | ".join(str(x).replace("|", "\\|") for x in r) + " |"
                              for r in df.itertuples(index=False)])


def bulatkan2(v: Decimal) -> Decimal:
    """Half-up (menjauhi nol) ke 2 desimal; sama dengan Excel dan Power BI."""
    return v.quantize(Decimal("0.01"), ROUND_HALF_UP)


# ------------------------------------------------------------------ pembacaan berkas
def deteksi_encoding(raw: bytes):
    if raw.startswith(b"\xef\xbb\xbf"):
        return "utf-8-sig"
    if raw.startswith(b"\xff\xfe") or raw.startswith(b"\xfe\xff"):
        return "utf-16"
    try:
        raw.decode("utf-8")
        return "utf-8"
    except UnicodeDecodeError:
        pass
    try:
        raw.decode("cp1252")
        return "cp1252"
    except UnicodeDecodeError:
        return "latin-1"


def deteksi_delimiter(teks: str):
    cuplikan = "\n".join(teks.splitlines()[:30])
    try:
        return csv.Sniffer().sniff(cuplikan, delimiters=",;\t|").delimiter
    except csv.Error:
        hitung = {d: cuplikan.count(d) for d in ",;\t|"}
        return max(hitung, key=hitung.get)


def baca_csv(path, encoding=None, sep=None):
    """Mengembalikan (DataFrame teks, info). Semua sel berupa str; sel kosong = ''."""
    path = Path(path)
    if not path.is_file():
        gagal(f"berkas tidak ditemukan: {path}")
    raw = path.read_bytes()
    enc = encoding or deteksi_encoding(raw)
    teks = raw.decode(enc, errors="replace")
    d = sep or deteksi_delimiter(teks)
    try:
        df = pd.read_csv(io.StringIO(teks), sep=d, dtype=str, keep_default_na=False, engine="python")
    except Exception as e:  # noqa
        gagal(f"CSV tidak dapat dibaca ({path.name}): {e}")
    df.columns = [str(c).strip() for c in df.columns]
    return df, {"kind": "csv", "path": str(path), "encoding": enc, "delimiter": d}


def baca_excel(path):
    """Setiap lembar menjadi satu tabel. Mengembalikan daftar (nama, DataFrame teks, info)."""
    hasil = []
    for judul, baris in _lembar_excel(Path(path)):
        baris = [b for b in baris if any(c is not None and str(c).strip() != "" for c in b)]
        if len(baris) < 2:
            continue
        kepala = [str(c).strip() if c is not None else f"Kolom{i+1}" for i, c in enumerate(baris[0])]
        data = []
        for b in baris[1:]:
            data.append([_sel_excel(c) for c in b])
        df = pd.DataFrame(data, columns=kepala, dtype=str).fillna("")
        hasil.append((judul, df, {"kind": "excel", "path": str(path), "sheet": judul}))
    return hasil


def _lembar_excel(path):
    """Mengembalikan daftar (nama lembar, baris). .xlsx/.xlsm memakai openpyxl, .xls lama memakai xlrd."""
    if path.suffix.lower() != ".xls":
        import openpyxl
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        return [(ws.title, list(ws.iter_rows(values_only=True))) for ws in wb.worksheets]
    try:
        import xlrd
    except ImportError:
        gagal("berkas .xls membutuhkan xlrd (pip install xlrd), atau simpan ulang sebagai .xlsx.")
    try:
        wb = xlrd.open_workbook(str(path))
    except Exception as e:  # noqa
        gagal(f"{path.name} bukan berkas .xls yang valid ({e}). Simpan ulang sebagai .xlsx atau CSV.")

    def sel(c):
        if c.ctype in (xlrd.XL_CELL_EMPTY, xlrd.XL_CELL_BLANK, xlrd.XL_CELL_ERROR):
            return None
        if c.ctype == xlrd.XL_CELL_DATE:
            return xlrd.xldate_as_datetime(c.value, wb.datemode)
        if c.ctype == xlrd.XL_CELL_BOOLEAN:
            return bool(c.value)
        return c.value
    return [(s.name, [[sel(c) for c in s.row(r)] for r in range(s.nrows)]) for s in wb.sheets()]


def _sel_excel(c):
    if c is None:
        return ""
    if isinstance(c, datetime):
        return c.strftime("%Y-%m-%d") if (c.hour, c.minute, c.second) == (0, 0, 0) else c.strftime("%Y-%m-%d %H:%M:%S")
    if isinstance(c, float):
        return str(int(c)) if c.is_integer() else repr(c)
    return str(c)


# ------------------------------------------------------------------ inferensi tipe
RE_INT = re.compile(r"^[+-]?\d+$")
RE_DEC_POINT = re.compile(r"^[+-]?\d*\.\d+$")
RE_DEC_COMMA = re.compile(r"^[+-]?\d*,\d+$")
RE_EU = re.compile(r"^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$")      # 1.234.567,89
RE_US = re.compile(r"^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$")      # 1,234,567.89
RE_DATE = [
    ("%Y-%m-%d", re.compile(r"^\d{4}-\d{1,2}-\d{1,2}$")),
    ("%Y/%m/%d", re.compile(r"^\d{4}/\d{1,2}/\d{1,2}$")),
    ("%Y-%m-%d %H:%M:%S", re.compile(r"^\d{4}-\d{1,2}-\d{1,2}[ T]\d{1,2}:\d{2}(:\d{2})?")),
    ("A/B/%Y", re.compile(r"^\d{1,2}/\d{1,2}/\d{4}$")),
    ("A-B-%Y", re.compile(r"^\d{1,2}-\d{1,2}-\d{4}$")),
    ("A.B.%Y", re.compile(r"^\d{1,2}\.\d{1,2}\.\d{4}$")),
]


def _isi(s):
    return s.strip().lower() not in NULL_TOKENS


def deteksi_tanggal(nilai, urutan=None):
    """Mengembalikan (format_strptime, ambigu:boolean, urutan_dipakai) atau None."""
    nilai = [v.strip() for v in nilai if _isi(v)]
    if not nilai:
        return None
    contoh = nilai[:2000]
    for fmt, rx in RE_DATE:
        if all(rx.match(v) for v in contoh):
            if not fmt.startswith("A"):
                return (fmt.replace("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"), False, None) if "%H" in fmt else (fmt, False, None)
            sep = fmt[1]
            bag = [v.split(sep) for v in nilai]
            a_gt12 = any(int(b[0]) > 12 for b in bag)
            b_gt12 = any(int(b[1]) > 12 for b in bag)
            if urutan in ("dmy", "mdy"):
                o, amb = urutan, False
            elif a_gt12 and not b_gt12:
                o, amb = "dmy", False
            elif b_gt12 and not a_gt12:
                o, amb = "mdy", False
            elif a_gt12 and b_gt12:
                return None
            else:
                o, amb = "mdy", True
            f = f"%d{sep}%m{sep}%Y" if o == "dmy" else f"%m{sep}%d{sep}%Y"
            return (f, amb, o)
    return None


def ke_iso(v, fmt):
    v = v.strip()
    if not _isi(v):
        return ""
    if "%H" in fmt or re.match(r"^\d{4}-\d{1,2}-\d{1,2}[ T]", v):
        v = re.split(r"[ T]", v)[0]
        fmt = "%Y-%m-%d"
    return datetime.strptime(v, fmt).strftime("%Y-%m-%d")


def deteksi_desimal(nilai, paksa=None):
    """Mengembalikan (jenis, desimal_sep, ribuan_sep, ambigu)."""
    nilai = [v.strip() for v in nilai if _isi(v)]
    if not nilai:
        return None
    if paksa:
        pass
    ada_eu = sum(bool(RE_EU.match(v)) for v in nilai)
    ada_us = sum(bool(RE_US.match(v)) for v in nilai)
    ada_pt = sum(bool(RE_DEC_POINT.match(v)) for v in nilai)
    ada_kom = sum(bool(RE_DEC_COMMA.match(v)) for v in nilai)
    ada_int = sum(bool(RE_INT.match(v)) for v in nilai)
    n = len(nilai)
    if ada_int == n:
        return ("integer", None, None, False)
    # nilai seperti "1.234" bisa ribuan ATAU desimal 3 digit
    if paksa == ",":
        if all(RE_INT.match(v) or RE_EU.match(v) or RE_DEC_COMMA.match(v) for v in nilai):
            return ("decimal", ",", ".", False)
    if paksa == ".":
        if all(RE_INT.match(v) or RE_US.match(v) or RE_DEC_POINT.match(v) for v in nilai):
            return ("decimal", ".", ",", False)
    if ada_int + ada_pt == n and ada_pt > 0:
        tiga = all(re.match(r"^[+-]?\d{1,3}\.\d{3}$", v) for v in nilai if RE_DEC_POINT.match(v))
        return ("decimal", ".", None, tiga and ada_pt > 0 and len({len(v.split('.')[1]) for v in nilai if '.' in v}) == 1)
    if ada_int + ada_kom == n and ada_kom > 0:
        return ("decimal", ",", None, False)
    if ada_int + ada_us + ada_pt == n and ada_us > 0:
        return ("decimal", ".", ",", False)
    if ada_int + ada_eu + ada_kom == n and ada_eu > 0:
        return ("decimal", ",", ".", False)
    return None


def ke_desimal_teks(v, dsep, tsep):
    """Teks berlokal -> teks bertitik desimal tanpa pemisah ribuan (tanpa float)."""
    v = v.strip()
    if not _isi(v):
        return ""
    if tsep:
        v = v.replace(tsep, "")
    if dsep == ",":
        v = v.replace(",", ".")
    if v.startswith("+"):
        v = v[1:]
    return v


def hitung_desimal(teks_list):
    m = 0
    for v in teks_list:
        if "." in v:
            m = max(m, len(v.split(".")[1]))
    return m


def tebak_peran(nama, dtype, n, distinct, unik_semua):
    if dtype in ("date", "datetime"):
        return "date"
    if dtype in ("integer", "decimal"):
        if ID_NAME.search(nama) or unik_semua:
            return "id"
        if re.search(r"year|tahun|month|bulan|quarter|kuartal|semester|angkatan", nama, re.I) and dtype == "integer":
            return "dimension"
        return "measure"
    # teks
    if ID_NAME.search(nama) and distinct > 1:
        return "id"
    if unik_semua:
        return "id"
    if distinct <= 100:
        return "dimension"
    if distinct <= 0.6 * max(n, 1):
        return "dimension_high"
    return "text"
