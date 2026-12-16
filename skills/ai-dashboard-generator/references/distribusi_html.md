# Membagikan dashboard.html

`dashboard.html` adalah satu berkas mandiri (data, grafik, dan skrip ada di dalamnya), jadi cukup dibuka di peramban dan tidak membutuhkan server basis data. Ada beberapa cara membagikannya, dari yang paling sederhana.

## 1. Kirim berkas langsung (paling sederhana)
Kirim `dashboard.html` lewat email atau pesan, lalu penerima membukanya dengan klik ganda. Cocok untuk satu atau dua orang. Penerima juga dapat menekan tombol **Ekspor PDF** di dashboard untuk menyimpan tampilannya sebagai PDF, atau kamu kirim `dashboard.pdf` hasil `--pdf`.

## 2. Google Drive: tidak cocok untuk HTML
Drive hanya menampilkan isi berkas `.html` sebagai teks atau memintanya diunduh, tidak menjalankannya sebagai halaman. Gunakan Drive hanya untuk menyimpan berkas atau membagikan PDF.

## Tautan lewat artifact Claude (cepat, tanpa tombol PDF)
Di sesi Claude yang punya alat artifact, skill dapat menerbitkan dashboard sebagai halaman dengan tautan claude.ai. Halaman baru hanya terlihat oleh pemiliknya sampai ia membagikannya dari halaman artifact. Batasannya: halaman artifact berjalan di bingkai terkurung yang memblokir dialog cetak dan unduhan, sehingga tombol Ekspor PDF tidak berfungsi dan disembunyikan (`--tanpa-pdf`). Pembaca tetap bisa memakai filter, desain, dan tema.

## Tautan umum tanpa Claude: drag and drop (paling mudah)
Siapkan folder berisi satu berkas bernama `index.html` (salinan `dashboard.html`), lalu seret ke salah satu layanan berikut. Hasilnya tautan biasa yang dapat dibuka siapa saja, dan tombol Ekspor PDF berfungsi karena halaman berjalan di peramban biasa (bangun tanpa `--tanpa-pdf`).
- **Netlify Drop** (app.netlify.com/drop): tidak perlu akun untuk memulai, akun dapat diklaim belakangan. Untuk memperbarui, seret folder yang baru ke situs yang sama.
- **Cloudflare Pages, Direct Upload**: seret folder atau berkas zip lewat dashboard Cloudflare. Paket gratis membatasi 500 deploy per bulan. Cocok bila sudah memakai Cloudflare.
- **Vercel Drop** (vercel.com/drop): butuh akun; paket Hobby hanya untuk non-komersial.
- **GitHub Pages**: gratis hanya untuk repositori publik, dan tidak boleh dipakai sebagai hosting bisnis atau toko daring. Karena repositorinya publik, jangan unggah data yang sensitif.
Semua tautan di atas bersifat publik: siapa pun yang memegang tautan dapat membaca data yang tertanam.

## Mengapa skill tidak menerbitkan tautan sendiri (hasil uji, 15 Desember 2026)
Sebelum memutuskan hasil utama berupa berkas, jalur otomatis ini diuji dan semuanya terbentur batas teknis:
- **Artifact Claude:** halaman hanya terlihat oleh pemiliknya sampai dibagikan, dan di paket Free opsi berbagi tautan terbatas. Tidak memenuhi syarat "siapa saja dapat membuka".
- **Connector Netlify:** operasi `deploy-site` tidak mengunggah berkas. Ia hanya mengembalikan perintah `npx` yang harus dijalankan di shell dalam folder situs. Di sandbox Claude, host `mcp.netlify.com` dan `api.netlify.com` diblokir, dan pada paket Free hanya package manager yang dapat diizinkan, sehingga perintah itu tidak bisa dijalankan. Tiap pengguna juga harus menghubungkan akun Netlify miliknya sendiri.
- **`import-claude-design-from-url` (Netlify):** meminta Netlify mengambil HTML dari URL publik lalu membuat situs. Tool ini disediakan untuk ekspor Claude Design, dan skill tidak punya URL publik sementara untuk berkas (artifact bersifat privat).
- **Mengirim isi HTML lewat argumen connector:** tidak realistis karena dashboard Superstore sekitar 1,4 MB.
- **Server kelompok atau token bersama:** data semua pengguna melewati satu pihak dan rawan disalahgunakan, jadi tidak diambil.
Kesimpulan: berkas HTML mandiri plus PDF adalah hasil yang selalu bisa dibuka siapa saja. Tautan publik dibuat pengguna sendiri lewat drag and drop di atas, sebagai langkah tambahan.

## 3. Vercel (lewat CLI): tautan publik atau terbatas (disarankan)
1. Buat folder kosong, salin `dashboard.html` ke dalamnya dengan nama `index.html`.
2. Pasang CLI sekali saja: `npm i -g vercel`, lalu `vercel login`.
3. Di folder itu jalankan `vercel` untuk pratinjau, atau `vercel --prod` untuk alamat produksi. Berkas statis seperti `index.html` tidak melalui proses build.
4. Untuk memperbarui, ganti `index.html` lalu jalankan `vercel --prod` lagi.

Atur siapa yang boleh membuka lewat Project Settings, bagian Deployment Protection:
- **Publik**: tautan produksi pada domain kustom dapat dibuka siapa saja, karena Standard Protection tidak melindungi domain produksi kustom.
- **Terbatas untuk akun Vercel**: Vercel Authentication tersedia di semua paket tanpa biaya tambahan. Pembaca harus punya akun Vercel yang diberi akses, jadi kurang praktis untuk dosen atau klien.
- **Kata sandi**: Password Protection hanya ada di paket Pro atau Enterprise, dan di Pro dikenai biaya tambahan per proyek.

Catatan penting:
- Paket Hobby (gratis) hanya untuk penggunaan pribadi non-komersial. Untuk dashboard klien Exito ID, gunakan paket berbayar atau layanan lain.
- Batas unggah berkas statis lewat CLI pada Hobby adalah 100 MB; satu dashboard hanya berukuran sekitar ratusan KB hingga beberapa MB.
- Seluruh data ikut tertanam di HTML. Siapa pun yang boleh membuka tautan itu juga dapat membaca datanya lewat "lihat sumber halaman". Jangan mempublikasikan data pribadi atau rahasia pada tautan publik; sembunyikan kolom sensitif sebelum membangun dashboard.

## 4. Hosting sendiri
Letakkan `index.html` pada server statis apa pun. Untuk akses terbatas tanpa biaya paket, server milik sendiri yang dipublikasikan lewat Cloudflare Tunnel dapat dilindungi dengan Cloudflare Access (periksa batas pengguna pada paket gratis saat dipakai). GitHub Pages dan Netlify juga dapat menyajikan berkas statis, tetapi tautan GitHub Pages pada repositori publik dapat diakses siapa saja.

## Memilih
| Kebutuhan | Pilihan |
|---|---|
| Satu atau dua orang, sekali kirim | Kirim berkas atau PDF |
| Dosen atau tim membuka lewat tautan | Netlify Drop atau Cloudflare Pages (drag and drop), atau Vercel |
| Klien, data tidak boleh bocor | Hosting sendiri dengan akses terbatas, atau Vercel dengan Password Protection (Pro) |
| Cetak atau dilampirkan di laporan | tombol Ekspor PDF di dashboard, atau `--pdf` |

Tombol Ekspor PDF bekerja sama pada semua cara di atas, karena seluruh prosesnya berjalan di peramban pembaca dan tidak memanggil server.
