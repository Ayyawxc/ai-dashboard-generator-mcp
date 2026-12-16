# Prinsip desain yang dipakai

- Hierarki: judul (tanpa kotak) → penyaring → KPI → grafik → detail (laci kaca). Satu tingkat kotak saja; tidak ada kotak di dalam kotak.
- Ruang kosong adalah bagian desain: jarak antar kartu 20px, padding kartu 22×28px, KPI 16×22px. Kurangi elemen sebelum mengecilkan jarak.
- Interaksi terlihat: elemen terpilih penuh, lainnya 38%; fokus papan ketik; tombol KPI memiliki status aktif.
- Tipografi sistem (SF di perangkat Apple, Segoe/Inter di tempat lain), angka tabular agar rata.
- Warna: biru sebagai seri utama; merah hanya untuk nilai negatif pada ukuran berpolaritas (status, bukan identitas).
- Gerak singkat (≤ 0.3 s), dimatikan oleh `prefers-reduced-motion`.
- Rujukan: panduan skill dataviz (palet tervalidasi, aturan tanda), dukungan `backdrop-filter` pada MDN.

## Empat desain acuan
Kelompok menyepakati empat desain: Executive Overview, Analytics Explorer, Storytelling, dan Bento. Perbedaan utamanya ada pada kepadatan dan tujuan baca, bukan pada data.

| Desain | Pembaca dan tujuan | Ciri tampilan |
|---|---|---|
| Executive Overview | Pimpinan yang butuh ringkasan cepat | Kartu KPI di atas, grafik tren dan komposisi, latar abu polos |
| Analytics Explorer | Analis yang menelusuri data | Rel KPI kiri, jarak rapat, panel padat, latar biru muda |
| Storytelling | Penyaji yang menyampaikan temuan | Gradasi hijau kebiruan, kartu "Sorotan" berisi kalimat temuan |
| Bento | Ringkasan modular yang mudah dipindai | Kartu besar bersudut membulat, angka besar, aksen limau |

Menambah desain baru: tambahkan blok `html[data-desain=<nama>]` pada `theme/scenes.css` (variabel `--acc`, `--acc2`, `--acc-hot`, `--d1`–`--d6`, `--dot-off`, `--hero-a/b`, lengkap dengan versi `[data-theme=dark]`), tambahkan susunan panelnya pada `SCENES` di `assets/scenes.js` (area grid, kolom, baris, dan daftar panel), lalu daftarkan nama dan layout bawaannya pada `DESAIN` di `assets/app.js` dan `DESAIN_LAYOUT` di `scripts/build_dashboard.py`.
