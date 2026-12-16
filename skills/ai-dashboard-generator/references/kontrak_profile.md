# Kontrak profile.json

```
{generated, sources:[{table, kind, path|mysql...}], warnings:[...],
 tables:{ <nama>:{ rows, duplicate_rows, warnings,
   columns:[{name, dtype, role, null, null_pct, distinct, sample, min, max, decimals, agg,
             date_format, decimal_sep, thousands_sep, ambigu, edge_spaces}] } } }
```
- `dtype`: text | integer | decimal | date.
- `role` (tebakan, dapat dikoreksi di tahap 2/3): `measure` (angka yang dijumlahkan), `dimension` (≤ sekitar 60 nilai berbeda), `dimension_high` (banyak nilai berbeda, mis. nama produk), `id`, `date`, `text`.
- `agg`: `sum` atau `avg` (rata-rata untuk nama seperti discount, rate, price, harga, persen).
- `ambigu`: tanggal atau desimal yang dapat dibaca dua cara; ditulis juga ke `warnings`.
- `edge_spaces`: jumlah nilai dengan spasi di awal/akhir (kunci join selalu di-`strip`, nilai asli tidak diubah).
