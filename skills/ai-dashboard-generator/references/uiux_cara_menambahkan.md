# Cara memakai dan mengganti modul UI/UX (folder theme/)

Pada skill `dashboard-pipeline`, modul UI/UX adalah folder `theme/`. Tahap 3 memuatnya otomatis. Folder ini bisa dilepas, diganti, atau diubah tanpa menyentuh angka.

1. **Sebelum**: bangun dashboard dengan tema polos: `python scripts/build_dashboard.py --work work --theme plain --selftest`. Simpan `work/selftest_terang.png`.
2. **Dengan modul UI/UX**: bangun ulang tanpa opsi tema (`--theme auto`). Laporan menuliskan `Tema: glass`.
3. **Bandingkan**: tangkapan layar terang, gelap, detail, dan ponsel. Angka tidak berubah (uji 1.967/1.967 tetap lulus).
4. **Ubah gaya**: sunting token di `theme/glass.css` (mis. `--gap`, `--pad-card`, `--r-lg`, `--bg`), lalu bangun ulang.
5. **Ganti tema tanpa menyentuh folder skill**: `--theme-css <berkas.css>` (berkas `<nama>-defs.html` di sebelahnya ikut dimuat bila ada) dan `--default-theme dark|light`.
6. **Folder tema di tempat lain**: `--theme-dir <folder>` (berisi `glass.css`).

7. **Desain**: `--desain executive|explorer|story|bento` memilih salah satu dari empat desain acuan. Susunan panelnya ada di `SCENES` pada `assets/scenes.js`, warnanya di `theme/desain.css` dan `theme/scenes.css`; pembaca dapat menggantinya lewat menu Desain di dashboard.
