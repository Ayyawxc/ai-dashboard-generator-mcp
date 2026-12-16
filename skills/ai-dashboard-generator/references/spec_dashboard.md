# Spesifikasi dashboard (dashboard_spec.json)

```json
{"dashboard": {
  "title": "Dashboard Penjualan", "subtitle": "…", "locale": "id", "prefix": "",
  "measures": [{"col":"Sales","agg":"sum","label":"Total Sales","prefix":"","polarity":false}],
  "counts":   [{"label":"Baris","rows":true},{"label":"Pelanggan","distinct":"Customer ID"}],
  "slicers":  ["Year","Region","Segment"],
  "charts": [ ... ],
  "detail":   {"title":"Detail","columns":["Order ID","Sales"]},
  "rls":      {"column":"Region","roles":["Central","East"]}
}}
```
`polarity: true` memberi warna merah pada nilai negatif (otomatis untuk nama seperti profit/laba). `agg: avg` untuk rasio/harga.

## Jenis grafik
| type | kolom | catatan |
|---|---|---|
| `area` | `x`, opsional `series` | tren; tanpa `series` berupa area tipis, dengan `series` garis per seri; klik titik menyaring |
| `bar` | `dims` (hierarki, ≥ 1), `n` | horizontal terurut; ↑ ↓ drill; klik ganda → detail |
| `top` | `dim`, `n`, opsional `measure` | peringkat n teratas; bila kategori lebih banyak dari `n`, kartu mendapat tombol ⤢ (pop-up semua kategori) |
| `column_group` | `x`, `series`, `orientation` (`v`/`h`) | berkelompok; seri > 8 otomatis memakai rampa satu rona |
| `matrix` | `rows`, `cols` | tabulasi silang dengan pemformatan bersyarat dan total; klik sel menyaring dua kolom |

Umum: `id`, `title` (boleh memakai `{m}` ukuran aktif dan `{d}` kolom), `size` (`wide` 8, `half` 6, `med` 4, `full` 12 dari 12 kolom), `measure` (tetapkan ukuran tetap).

## Aturan desain yang dipatuhi (skill dataviz)
Satu sumbu (tanpa dual-axis), warna mengikuti entitas bukan peringkat, maksimal 8 rona kategorikal, garis 2px, batang ≤ 24px dengan ujung membulat 4px, grid hairline, legenda selalu ada untuk ≥ 2 seri, tabel tersedia lewat ☷.

## Desain, layout, tema, dan halaman
- `desain`: `executive` (default), `explorer`, `story`, `bento`. Menentukan tata letak dan tampilan; pembaca dapat menggantinya di dashboard.
- `klasik`: `true` bila grafik dari `charts` harus dipakai apa adanya (tata letak a sampai e). Tanpa ini, tiap desain memakai panel bawaannya; `charts` tetap dibaca untuk menentukan kolom utama (kolom `x` grafik area menjadi sumbu waktu, dimensi pertama grafik `bar` menjadi kategori utama, dimensi keduanya kategori bertingkat, `dim` grafik `top` menjadi entitas).
- `scenes`: opsional, menimpa panel satu desain, mis. `{"bento":[{"area":"stat","type":"bars12","x":"T","pair":1},…]}`. `area` harus salah satu nama area pada desain itu (lihat `SCENES` di `assets/scenes.js`). `type`: `line`, `donut`, `rank` (`style`: avatar, ticks, thin, num, table), `tiles`, `feed` (`mode`: table atau list), `alerts`, `feature`, `flow`, `dots`, `bars12`, `bubbles`, `hero`. `dim` dan `x` boleh berupa nama kolom atau peran (`T` waktu, `A` kategori utama, `L1`–`L3` kategori berkardinalitas rendah, `sub` kategori bertingkat, `ent` entitas).
- `layout`: (hanya mode `klasik`) `a` ringkasan atas, `b` kanan, `c` bawah, `d` fokus satu grafik, `e` panel padat (rel KPI kiri). Bila kosong mengikuti desain (executive, story, bento = `a`; explorer = `e`).
- `theme`: `lapang`, `editorial`, `slate`, `plain` (tema dasar; desain berlaku di atasnya).
- `pages`: `[{"title":"…","measure":"Sales","charts":[…]}]`. Bila ada, `charts` di tingkat atas diabaikan. `id` grafik harus unik di seluruh halaman.
