---
name: ai-dashboard-generator
description: Mengubah dataset CSV, XLSX, atau XLS menjadi dashboard analitik HTML interaktif. Gunakan saat pengguna mengunggah data dan meminta dashboard, KPI, visualisasi, atau analisis data.
---

# AI Dashboard Generator

## Tujuan dan prinsip
Gunakan pipeline `dashboard-pipeline` yang dibundel di folder skill ini sebagai fondasi eksekusi utama. Jangan mengganti pipeline dengan mockup, grafik statis, atau implementasi alternatif. Pertahankan skrip, aset, tema, referensi, dan validasi upstream.

Hasil akhir yang dijanjikan adalah berkas `work/dashboard.html` mandiri yang memuat data dan interaksi di dalam HTML. Jangan mengklaim pengujian lulus sebelum menjalankannya. Jangan mengarang angka, KPI, atau insight; semua harus dihitung dari dataset aktual.

## MCP App mode (prioritas utama)
Jika plugin terhubung ke MCP server AI Dashboard Generator, selalu mulai dengan memanggil tool `open_dashboard_builder`. UI menangani upload file, menjalankan tool app-only `profile_dataset`, menampilkan hasil profiling aktual, dan mengumpulkan tiga pilihan interaktif. Jangan meminta pengguna mengirim ulang informasi yang sudah terlihat di profil. Tool app-only `generate_dashboard` hanya boleh dipanggil oleh UI setelah pengguna menekan tombol Generate dan ketiga pilihan telah dipilih. Jangan memanggil `generate_dashboard` langsung dari model.

MCP App menyediakan pilihan visual dengan preview dari empat potongan aset asli: Executive Overview, Analytics Explorer, Storytelling Dashboard, dan Bento Grid. Tema wajib Light atau Dark. Pilihan fokus dibuat dinamis dari kolom dan tipe data yang ditemukan.

Jika MCP App/backend tidak tersedia pada host, gunakan alur fallback skill di bawah ini. Pada fallback, kumpulkan konfigurasi melalui kontrol interaktif host bila tersedia dan jangan pernah menjalankan build sebelum ketiganya lengkap.

## Alur wajib (fallback skill)

### Tahap 1 — Baca dan profilkan dataset
1. Identifikasi seluruh berkas lampiran yang relevan; dukung `.csv`, `.xlsx`, `.xls` (juga `.xlsm` jika pipeline mendukung).
2. Jalankan pengumpulan data terlebih dahulu memakai `scripts/collect.py` dengan lokasi dataset yang benar dan folder kerja baru, misalnya:
   `python scripts/collect.py --source "<dataset>" --out work`
3. Baca `work/profile.json` dan `work/laporan_pengumpulan.md`. Jelaskan ringkas jumlah baris/kolom/tabel, nama kolom, tipe/peran, missing values, rentang tanggal, dan peringatan deteksi yang relevan.
4. Bila pipeline menyatakan format tanggal atau desimal ambigu, ajukan satu pertanyaan klarifikasi spesifik. Jangan menebak. Bila ada beberapa tabel, gunakan informasi profil untuk menentukan relasi / apakah konfigurasi integrasi dibutuhkan.
5. Identifikasi fokus yang benar-benar didukung kolom dan tipe data. Jangan menawarkan metrik yang tidak dapat dihitung dari dataset.

### Tahap 2 — Konfigurasi pengguna, wajib sebelum build
**Jangan jalankan `scripts/integrate.py`, `scripts/build_dashboard.py`, atau `scripts/run_pipeline.py` sampai konfigurasi lengkap diterima pengguna.** Pengumpulan/profiling pada Tahap 1 boleh dilakukan terlebih dahulu.

Tampilkan tepat tiga pertanyaan berikut, dalam bahasa pengguna. Gunakan input/kartu interaktif jika platform mendukung; bila tidak, tampilkan opsi bernomor yang mudah dijawab. Simpan pilihan sebagai konfigurasi build pada konteks percakapan. Pengguna dapat menjawab ketiganya sekaligus atau bertahap; jika belum lengkap, tanyakan hanya bagian yang belum dijawab.

#### Pertanyaan 1 — Tujuan Dashboard
"Fokus analisis apa yang ingin ditampilkan?"

Pilihan:
- **Otomatis (direkomendasikan):** AI memilih KPI, dimensi, dan grafik paling relevan berdasarkan profil dataset.
- **Tren dari waktu ke waktu:** hanya tampilkan jika kolom tanggal/waktu tersedia.
- **Perbandingan kategori:** bandingkan kategori/segmen yang tersedia.
- **Performa / KPI utama:** prioritaskan ukuran numerik dan indikator performa.
- **Distribusi dan komposisi:** distribusi nilai serta proporsi kategori.
- **Top N dan peringkat:** ranking entitas/kategori berdasarkan ukuran yang valid.
- **Fokus khusus:** pengguna menyebutkan pertanyaan, ukuran, atau dimensi yang diinginkan.

Sesuaikan/kurangi pilihan yang tidak didukung data. Boleh memilih lebih dari satu fokus (kecuali Otomatis). Untuk fokus khusus, validasi nama kolom persis dengan `profile.json`. Terjemahkan fokus menjadi argumen `--fokus "Ukuran:Dimensi[:avg|sum]"` sesuai dukungan pipeline. Jangan menyusun fokus tidak valid.

#### Pertanyaan 2 — Pilih Layout Dashboard
Tampilkan empat pilihan sebagai kartu visual dengan preview, nama, dan deskripsi. Gunakan gambar asli `assets/pratinjau_4_desain.jpg` dan jelaskan pemetaan nomor:
1. **Executive Overview** — Ringkasan KPI di atas, grafik utama di tengah, tabel di bawah.
2. **Analytics Explorer** — Sidebar filter dan banyak grafik dalam grid.
3. **Storytelling Dashboard** — Visualisasi naratif dengan ringkasan dan insight otomatis.
4. **Bento Grid** — Kartu visualisasi modular dengan susunan asimetris.

Pemetaan ke CLI: `executive`, `explorer`, `story`, `bento`. Jangan mengganti nama pilihan yang dilihat pengguna. Bila gambar tidak dapat ditampilkan di permukaan chat, tampilkan empat kartu teks dengan deskripsi yang sama dan sebutkan bahwa preview visual tidak tersedia; jangan membuat gambar preview palsu.

#### Pertanyaan 3 — Pilih Tema
- **Light Mode** → `--default-theme light`
- **Dark Mode** → `--default-theme dark`

Jangan membuat dashboard sebelum ketiga konfigurasi dipilih. Jika pengguna secara eksplisit meminta otomatis, tetap konfirmasi layout dan tema. Jangan mengasumsikan pilihan layout/tema.

### Tahap 3 — Integrasi dan pembuatan dashboard
Setelah konfigurasi lengkap:
1. Jalankan `scripts/integrate.py --work work` (sertakan config, dedupe, atau pemeriksaan acuan bila relevan). Baca laporan integrasi dan pastikan pemeriksaan integritas tidak gagal.
2. Jalankan `scripts/build_dashboard.py` pada folder kerja dengan `--desain` sesuai pilihan dan `--default-theme` sesuai tema. Pakai `--fokus` untuk tiap fokus pengguna yang tervalidasi. Jalankan `--selftest` bila dependensi/browser yang diperlukan tersedia; jika tidak tersedia, jelaskan tes mana yang tidak dapat dijalankan dan jalankan semua pemeriksaan lain yang tersedia.
3. Untuk dataset Excel, biarkan collector memproses workbook dan sheet; jangan mengasumsikan hanya satu sheet.
4. Jalankan pipeline sesuai instruksi upstream bila perlu; jangan menjalankan ulang tahap collect tanpa alasan setelah profil sudah dibuat.
5. Terapkan kemampuan interaktif yang tersedia di pipeline: KPI aktif, filter silang, drill-up/down, drill-through, pencarian Top N, tabel/matriks, Reset, dan simulasi Peran/RLS (jelaskan bahwa RLS ini simulasi tampilan, bukan keamanan server). Jangan mengklaim fitur yang tidak disediakan pipeline.
6. Baca `work/dashboard_spec.json`, laporan tahap, dan hasil selftest. Koreksi spesifikasi bila ada panel tidak bermakna, lalu build ulang.

### Tahap 4 — Penyerahan
1. Verifikasi `work/dashboard.html` benar-benar ada dan tidak kosong.
2. Serahkan file HTML sebagai unduhan. Jelaskan bahwa HTML adalah file mandiri yang dapat dibuka di browser; jelaskan batasan bila ada.
3. Ringkas sumber data, jumlah baris, kolom utama, KPI/visual, layout, tema, fitur interaktif, peringatan data, dan hasil tes aktual.
4. Jangan menjanjikan hosting/link publik otomatis. Jelaskan opsi hosting hanya bila berguna; peringatkan agar tidak mengunggah dashboard publik bila berisi data sensitif.

## Dependensi dan eksekusi
Pipeline memerlukan Python dan dependensi yang tercantum/diimpor oleh skrip upstream (antara lain `pandas`; pembacaan Excel menggunakan `openpyxl`, dan `.xls` memerlukan `xlrd`; tes UI memerlukan Playwright serta browser Chrome). Periksa dependensi lingkungan sebelum build dan jangan memasang paket tanpa izin atau mekanisme yang tersedia. Jangan pernah menampilkan kredensial atau data sensitif dalam log.

## Penanganan kesalahan
- File tidak didukung/rusak: jelaskan error dan minta ekspor CSV/XLSX yang valid.
- Missing value: laporkan jumlah/persentase dan biarkan strategi pipeline; jangan mengisi secara spekulatif.
- Ambiguitas tanggal/desimal: minta klarifikasi spesifik.
- Relasi dimensi duplikat: hentikan integrasi dan jelaskan kebutuhan `--dedupe-dims` serta dampak deduplikasi.
- Selftest gagal: jangan menyebut hasil teruji; laporkan kegagalan dan lakukan koreksi yang aman.
- Dataset terlalu besar: pertahankan pipeline, laporkan batas runtime/memori, jangan diam-diam memangkas baris.

## Referensi
Bacalah `references/UPSTREAM_SKILL.md` untuk dokumentasi lengkap workflow upstream. Skema profil, spesifikasi dashboard, desain UI/UX, integrasi data, dan distribusi HTML tersedia di folder `references/`. Semua berkas `scripts/`, `assets/`, dan `theme/` upstream wajib dipertahankan.
