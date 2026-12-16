# Pemetaan fitur Power BI ke skill

Status: **Ya** = ada di skill; **Sebagian** = ada dengan bentuk berbeda; **Tidak** = tidak ada padanan HTML.

| Fitur Power BI | Status | Padanan |
|---|---|---|
| Card / KPI | Ya | kartu KPI (ukuran) dan `counts` |
| Area/line chart waktu | Ya | `area` |
| Bar / clustered bar / column | Ya | `bar`, `column_group` |
| Matrix (cross-tab) + conditional formatting | Ya | `matrix` |
| Slicer (tombol/daftar), sync slicers | Ya | `slicers`, berlaku ke seluruh visual |
| Cross-filter / cross-highlight | Ya | klik elemen; non-terpilih diredupkan |
| Hierarchy drill-down/up | Ya | `bar` dengan `dims` |
| Drill-through | Ya | klik ganda batang / tombol Detail |
| Tooltip | Ya | tooltip nilai-lebih-dulu |
| Dynamic title / SWITCH-SELECTEDVALUE | Ya | `{m}` pada judul, kartu KPI sebagai pemilih ukuran |
| Top N | Ya | `top` |
| Measure YTD, YoY, % of total, RANKX | Sebagian | belum otomatis; dapat ditambah sebagai ukuran turunan di tahap 2 |
| What-if parameter | Tidak | tidak ada di versi ini |
| RLS | Sebagian | simulasi peran di antarmuka (bukan keamanan sungguhan) |
| Dim_Date, relasi tidak aktif | Ya | tahap 2 |
| Merge/Append/Group By/Unpivot dll. | Ya | tahap 2 |
| Performance Analyzer, Publish ke Service, sembunyikan kolom | Tidak | tidak ada padanan HTML |

Catatan: pemetaan ini disusun dari ringkasan fitur Diandra; cocokkan butir per butir dengan daftar 32 fitur yang final.
