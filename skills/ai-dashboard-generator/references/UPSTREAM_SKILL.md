---
name: "dashboard-pipeline"
description: Satu skill untuk seluruh alur dari data mentah sampai dashboard HTML interaktif satu halaman. Tahap 1 pengumpulan data (CSV, Excel, atau MySQL), tahap 2 integrasi data (relasi tabel, tabel tanggal, validasi angka terhadap angka acuan), tahap 3 visualisasi dashboard (KPI, slicer, filter silang, drill-down, matriks, simulasi RLS) dengan modul UI/UX bertema. Berlaku untuk data tabular apa pun; Superstore hanya contoh. Gunakan saat pengguna meminta dashboard, visualisasi, KPI, atau pengumpulan dan integrasi data dari berkas atau database.
---

# Dashboard Pipeline (wawancara preferensi, tiga tahap, satu modul UI/UX)

Seluruh alur dijalankan lewat satu perintah. Setiap tahap menulis hasil ke folder kerja (`work/`) dan tahap berikutnya membacanya. Angka tidak boleh berubah di antara tahap; setiap tahap melaporkan validasinya.

## Tahap 0: Tanya preferensi (sebelum membangun)
Tujuannya agar pengguna menentukan isi dan tampilan laporan, dengan melihat contohnya dulu. Jangan menanyakan hal yang sudah disebut di prompt. Mode otomatis hanya dipakai bila pengguna menulis "otomatis" atau "langsung buat" secara eksplisit. Prompt yang tidak menyebut preferensi bukan izin untuk memilih otomatis: tanyakan mode terlebih dulu (langkah 1), baru bekerja.

1. **Tanya mode** dengan alat pertanyaan pilihan (`AskUserQuestion`, `ask_user_input_v0`, atau sejenisnya): "Otomatis (AI yang menentukan)" atau "Atur sendiri". Tanpa alat itu, tanyakan sebagai daftar bernomor. Tunggu jawaban.
2. **Mode otomatis:** jalankan pipeline tanpa `--fokus`. Setelah itu periksa `work/dashboard_spec.json`: ganti grafik atau KPI yang tidak bermakna (mis. rata-rata nilai per huruf mutu, atau jumlah SKS dari seluruh baris), lalu bangun ulang tahap 3.
3. **Mode atur sendiri.** Jangan membangun apa pun sebelum pengguna menjawab pertanyaan desain. Urutannya:
   1. Jalankan `python scripts/collect.py --source <berkas> --out work` dan baca `work/profile.json`, supaya pilihan fokus memakai kolom yang benar-benar ada.
   2. **Tampilkan gambar pratinjau** `assets/pratinjau_4_desain.jpg` kepada pengguna: tangkapan layar asli keempat desain dengan label 1 sampai 4. Kirim sebagai berkas gambar (`SendUserFile` atau `present_files`), karena gambar tampil langsung di chat. Jangan menggantinya dengan sketsa teks: sketsa dengan karakter kotak patah di panel pertanyaan yang sempit dan tidak terbaca.
   3. **Tanyakan desain** lewat `AskUserQuestion` dengan pertanyaan "Tampilan dashboard seperti apa yang kamu mau? (gambar di atas)" dan tepat empat opsi bernomor sama dengan gambar: "1. Executive Overview", "2. Analytics Explorer", "3. Storytelling", "4. Bento". Isi `description` tiap opsi dengan satu kalimat, tanpa `preview`. Pertanyaan kedua dalam panggilan yang sama: fokus laporan (boleh lebih dari satu, 2 sampai 4 opsi seperti "Rata-rata Nilai per Prodi"). Mode terang atau gelap tidak ditanyakan karena pembaca dapat menggantinya lewat tombol Tema.
   4. Berhenti dan tunggu jawaban.
4. **Terjemahkan jawaban** ke opsi: tiap fokus menjadi `--fokus "Ukuran:Dimensi"` (tambahkan `:avg` untuk rata-rata atau `:sum` untuk total) dan menjadi satu halaman; desain menjadi `--desain executive|explorer|story|bento`. Nama kolom ditulis persis.

## Cara cepat
Cari lokasi berkas lampiran dengan `ls` (di Claude Desktop/claude.ai ada di `/mnt/user-data/uploads/`; jangan menebak). Lalu:
```
python scripts/run_pipeline.py --source <berkas-atau-folder> [--source ...] --title "Judul" [--fokus "Ukuran:Dimensi:avg" ...] [--desain executive] --selftest
```
Dengan konfigurasi (mis. contoh Superstore dan angka acuan):
```
python scripts/run_pipeline.py --config references/contoh_superstore/pipeline_superstore.json --acuan references/contoh_superstore/angka_acuan.csv --selftest
```
Hasil: `work/dashboard.html`. Kirim berkas itu ke pengguna dan ringkas hasil validasi tiap tahap.
- Tombol **Ekspor PDF** sudah ada di bilah atas dashboard (disembunyikan di layar sempit). Pembaca yang membuka tautan atau berkas HTML cukup menekannya, lalu memilih "Simpan sebagai PDF" pada dialog cetak peramban. Hasilnya satu halaman PDF per tab, mengikuti filter, tema terang atau gelap, dan desain yang sedang dipakai. Tidak butuh server atau pustaka tambahan.
- PDF otomatis dari baris perintah (tanpa membuka peramban): tambahkan `--pdf` (opsi `--pdf-mode terang|gelap`) untuk menghasilkan `work/dashboard.pdf`, satu halaman PDF per fokus. Bila dashboard sudah ada: `python scripts/export_pdf.py --html work/dashboard.html --out work/dashboard.pdf [--mode gelap] [--desain bento]`. Kirim PDF bila pengguna meminta berkas statis untuk dicetak atau dilampirkan.
- **Penyajian hasil (lakukan setelah dashboard jadi):** hasil utamanya adalah berkas, bukan tautan. Skill tidak menerbitkan tautan sendiri, karena sandbox Claude tidak bisa menghubungi layanan hosting dan connector hosting tidak menerima berkas sebesar dashboard (alasan lengkap di `references/distribusi_html.md`). Jangan menjanjikan tautan otomatis dan jangan mencoba menerbitkan lewat artifact kecuali pengguna memintanya.
  1. Buat PDF: `python scripts/export_pdf.py --html work/dashboard.html --out work/dashboard.pdf`.
  2. Kirim `work/dashboard.html` dan `work/dashboard.pdf`. HTML-nya satu berkas mandiri: penerima cukup klik dua kali, tanpa akun dan tanpa internet, dan tombol Ekspor PDF di dalamnya berfungsi.
  3. **Tutup balasan dengan blok "Cara membuat tautan publik"**, singkat dan dalam bahasa pengguna, berisi persis langkah ini:
     - Buat folder kosong, salin `dashboard.html` ke dalamnya, lalu ganti namanya menjadi `index.html`.
     - Buka app.netlify.com/drop, lalu seret folder itu ke halaman tersebut.
     - Salin alamat yang muncul dan bagikan. Tombol Ekspor PDF berfungsi di alamat itu.
     - Peringatan satu kalimat: siapa pun yang memegang tautan dapat membaca seluruh data yang tertanam, jadi jangan dipakai untuk data pribadi atau rahasia.
     - Alternatif (Cloudflare Pages, Vercel, hosting sendiri): `references/distribusi_html.md`.
  4. **Hanya bila pengguna meminta artifact:** bangun varian `python scripts/build_dashboard.py --work work --spec work/dashboard_spec.json --out work/dashboard_artifact.html --tanpa-pdf` (di halaman artifact dialog cetak dan unduhan diblokir, jadi tombol PDF harus dilepas), lalu terbitkan sebagai `index.html`. Katakan bahwa artifact baru terlihat oleh pemiliknya sampai ia membagikannya, dan di paket Free opsi berbagi tautan terbatas.
- Cara membagikan HTML (Vercel, hosting sendiri, kenapa bukan Google Drive): `references/distribusi_html.md`.

## Tahap 1: Pengumpulan data (`scripts/collect.py`)
Membaca CSV/XLSX/XLS/folder atau MySQL, mendeteksi encoding, pemisah desimal, dan urutan tanggal, lalu menulis `work/profile.json`, `work/collected/*.csv`, dan `work/laporan_pengumpulan.md`.
- Bila laporan menandai **ambigu** (m/d vs d/m, pemisah desimal), tanyakan satu pertanyaan singkat lalu jalankan ulang dengan `--decimal` atau `--date-order`. Jangan menebak diam-diam.
- Semua nilai dibaca sebagai teks dan dikonversi dengan `Decimal`; pembulatan half-up 2 desimal; keluaran UTF-8, tanggal ISO, desimal titik.
- MySQL: `--mysql-host --mysql-database --mysql-tables ... --mysql-password-env NAMA_ENV` (kata sandi tidak ditulis di baris perintah) dan `--fallback-csv-dir` bila MySQL tidak terjangkau; hasil dari fallback ditandai BUKAN MySQL. Jalur MySQL belum teruji pada komputer pengguna.
- Skema `profile.json`: `references/kontrak_profile.md`.

## Tahap 2: Integrasi data (`scripts/integrate.py`)
Memilih tabel fakta (terbesar), mencari relasi otomatis (kunci dimensi ≥ 90% unik dan ≥ 90% cocok), membangun `dim_date.csv`, lalu menulis `work/integrated/integrated.csv`, `model.json`, dan `work/laporan_integrasi.md`.
- Bila kunci dimensi ada duplikat, skrip berhenti; tawarkan `--dedupe-dims` dan laporkan baris yang dibuang.
- Semua cek harus LULUS: jumlah baris tidak berubah, jumlah tiap ukuran tidak berubah, tidak ada kunci yatim. Bila pengguna punya angka acuan, beri `--acuan`; keluaran `[acuan] n/n`.
- Kebutuhan khusus (relasi manual, kolom bersyarat, split, unpivot): `references/format_config.md`.

## Tahap 3: Visualisasi dashboard (`scripts/build_dashboard.py`)
Menyarankan spesifikasi otomatis (`work/dashboard_spec.json`, dapat disunting) lalu membangun satu berkas HTML mandiri.
- Untuk mengubah isi dashboard, sunting `dashboard_spec.json` (bukan HTML) dan jalankan ulang tahap 3: `python scripts/build_dashboard.py --work work --spec work/dashboard_spec.json --selftest`. Skema: `references/spec_dashboard.md`.
- `--selftest` (butuh `playwright` dan Chrome) memeriksa: tanpa galat JavaScript, satu halaman 1440×900 tanpa gulir, filter silang sama dengan hitungan Python, drawer detail, layar 390px, dan angka acuan di dalam HTML.
- Interaksi: klik kartu KPI mengganti ukuran aktif; klik batang/titik/sel menyaring seluruh dashboard; tombol ↑ ↓ drill-up/down; klik ganda batang membuka drill-through detail; ☷ beralih ke tabel; ⤢ (muncul otomatis pada grafik `bar`/`top` bila jumlah kategori melebihi `n`) membuka pop-up berisi semua kategori dengan kolom cari, mengikuti filter aktif, dan klik batang di dalamnya tetap menyaring dashboard (Esc atau klik di luar untuk menutup); `Peran` mensimulasikan RLS (hanya simulasi tampilan, bukan pengganti RLS server); `Reset` menghapus filter.
- Batas yang jujur: tidak ada padanan HTML untuk Performance Analyzer atau publikasi Power BI Service (`references/fitur_powerbi.md`). YTD, YoY, persentase terhadap total, RANKX, dan what-if belum diimplementasikan.

## Modul UI/UX dan empat desain (folder `theme/`)
Ada empat desain (`--desain`), dan pembaca dapat menggantinya langsung lewat menu "Desain" di dashboard (menu disembunyikan di layar sempit):
Tiap desain punya susunan panelnya sendiri (bukan hanya warna), dan semuanya dibentuk dari data: skill mencari kolom waktu, kategori utama, kategori bertingkat, dan entitas (pelanggan, produk) dari spesifikasi, lalu mengisi panel. Kartu KPI menampilkan perubahan terhadap periode sebelumnya bila data berisi waktu.
- `executive` (default): Executive Overview. Rel ikon di kiri, kartu KPI (yang aktif berwarna biru penuh), grafik garis dua ukuran, donat komposisi dengan total per tahun, kartu anggota teratas, tabel baris terbesar periode terakhir, dan daftar anggota berinisial.
- `explorer`: Analytics Explorer. Rel KPI di kiri, latar biru muda, grafik garis, donat, peringatan anggota bernilai negatif, tabel peringkat dengan rasio, peta tile, dan aktivitas terbaru.
- `story`: Storytelling. Gradasi hijau kebiruan, angka besar dengan garis mini, matriks titik 12 periode, kartu "Sorotan" berisi kalimat temuan yang dihitung ulang dari data tersaring, daftar tick, aktivitas, dan batang dengan penanda nilai.
- `bento`: Bento. Kartu modular bersudut besar, KPI aktif berwarna limau, statistik periode terbaru dibanding sebelumnya (batang pil), gelembung, dan daftar bernomor.

Bila data tidak punya kolom waktu, panel deret waktu otomatis diganti padanan kategorikal. Klik pada donat, daftar, tile, atau gelembung menyaring seluruh dashboard seperti klik pada batang. Spesifikasi dapat menimpa isi panel lewat `scenes` (lihat `references/spec_dashboard.md`).

Semua desain tersedia terang dan gelap, hanya mengubah tampilan, dan tidak mengubah angka. Tema dasar dimuat dari `theme/glass.css`, aturan tiap desain dari `theme/desain.css` dan `theme/scenes.css`; renderer panel di `assets/scenes.js`. Opsi lanjutan: `--klasik` (pakai grafik `charts` dari spesifikasi dengan tata letak `--layout a|b|c|d|e`, bukan panel bawaan desain), `--theme lapang|editorial|slate|plain`, `--theme-css <berkas.css>`, `--default-theme dark|light`. Prinsip desain dan langkah menambah desain atau tema untuk bab buku: `references/uiux_prinsip_desain.md` dan `references/uiux_cara_menambahkan.md`.

Dengan beberapa `--fokus`, dashboard memiliki tab halaman; slicer dan kartu KPI berlaku untuk semua halaman.

## Jaminan angka
Ukuran tertanam sebagai bilangan bulat berskala 10^desimal sehingga penjumlahan di JavaScript eksak; tampilan dibulatkan half-up 2 desimal; label dimasukkan dengan `textContent`.
