# Config bagian `integrate`

```json
{"integrate": {
  "fact": "transaksi",
  "relations": [{"from":"transaksi.Kode Produk","to":"produk.Kode Produk"}],
  "dedupe_dims": false,
  "primary_date": "Order Date",
  "month_names": "en",
  "derived": [
    {"type":"bins","name":"Profit Category","source":"Profit",
     "rules":[{"op":">","value":100,"label":"High"},{"op":">","value":0,"label":"Medium"}],"else":"Loss"},
    {"type":"split","source":"Order ID","delimiter":"-","names":["Prefix","Tahun","Urut"]},
    {"type":"replace","source":"Segment","name":"Segmen","map":{"Consumer":"Konsumen"}}],
  "unpivot": [{"name":"x","table":"t","id_vars":["id"],"value_vars":["jan","feb"]}],
  "summaries": [{"name":"per_kategori","group":["Category"],"agg":{"Sales":"sum"}}],
  "acuan": "angka_acuan.csv",
  "checks": [{"dimensi":"Category","group":["Category"],"measure":"Sales","where":{"Segment":"Consumer"}}]}}
```
`angka_acuan.csv`: kolom `dimensi,nilai,jumlah`; `nilai` majemuk dipisah `|` (mis. `Category|Product Name`); `TOTAL` memakai nilai `All`.

## Pemetaan fitur Power BI
| Power BI | Opsi skill |
|---|---|
| Merge Queries | relasi otomatis/manual, join kiri banyak-ke-satu |
| Append Queries | beberapa `--source` bertabel sama pada tahap 1 (`--append`) |
| Conditional Column | `derived: bins` |
| Split Column / Replace Values | `derived: split` / `replace` |
| Remove Duplicates | `--dedupe-dims` |
| Group By | `summaries` |
| Unpivot Columns | `unpivot` |
| Tabel Calendar (CALENDAR) | `dim_date.csv` otomatis |
| Relasi tidak aktif + USERELATIONSHIP | kolom `<tanggal> Year`, `<tanggal> Year-Month` |
