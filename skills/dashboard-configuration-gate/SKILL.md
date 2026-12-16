---
name: dashboard-configuration-gate
description: Wajib digunakan setiap kali pengguna meminta dashboard dari dataset. Memaksa profiling lebih dahulu, lalu mengumpulkan tiga konfigurasi interaktif sebelum pipeline build boleh dijalankan.
---

# Mandatory dashboard configuration gate

This skill is a required pre-build gate for every dashboard request. It supplements the bundled `ai-dashboard-generator` skill and takes precedence over any fallback that would create a dashboard immediately or ask configuration as plain prose.

## Non-negotiable sequence

1. Locate the user's uploaded CSV/XLSX/XLS file(s).
2. Run only the collection/profiling stage first:
   `python scripts/collect.py --source "<uploaded-file>" --out work`
   Use the actual mounted file path supplied by the host. Never guess paths.
3. Read `work/profile.json` and `work/laporan_pengumpulan.md`. Determine the real columns, data types/roles, row counts, missing values, date coverage, numeric measures, categorical dimensions, and warnings.
4. If date/decimal parsing is ambiguous, ask one precise clarification and stop until resolved. Do not ask the user to repeat dataset facts already present in the profile.
5. Render the three configuration questions below as interactive choice controls in the assistant response. Do not start integration or dashboard generation until all three have explicit answers.

## Required interactive configuration UI

Use the host's native structured choice controls (radio/select controls for single-choice questions and multi-select controls where stated). Present all three questions together when the host supports it. Each question must have a visible label, selectable options, and a clear selected state. Do not replace controls with a numbered prose list, ask the user to type option names, or infer defaults. If the host cannot render a control, stop and explain that the configuration UI is unavailable rather than silently building a dashboard.

### Question 1 — Tujuan Dashboard

Generate options from the actual profile. Include only choices supported by available columns and data types. Always include **Otomatis (direkomendasikan)**.

Possible options:
- Otomatis — AI selects meaningful KPIs, dimensions, and charts from the profile.
- Tren dari waktu ke waktu — only if a date/time column exists.
- Perbandingan kategori — only if categorical dimensions exist.
- Performa / KPI utama — only if valid numeric measures exist.
- Distribusi dan komposisi — only if measures and/or categorical dimensions support it.
- Top N dan peringkat — only if a rankable entity/dimension and numeric measure exist.
- Fokus khusus — user may specify a question; validate every requested column against `profile.json`.

Allow multiple selections for analytical focuses except `Otomatis`, which is exclusive. Do not offer impossible analyses. Do not ask for metrics/columns if they are already clear from the profile; use them to translate the selected focus into valid pipeline arguments.

### Question 2 — Pilih Layout Dashboard

Show four visual selection cards, each with its own selectable control, title, exact description, and preview:

1. **Executive Overview** — Ringkasan KPI di atas, grafik utama di tengah, tabel di bawah.
2. **Analytics Explorer** — Sidebar filter dan banyak grafik dalam grid.
3. **Storytelling Dashboard** — Visualisasi naratif dengan ringkasan otomatis.
4. **Bento Grid** — Kartu visualisasi modular dengan susunan asimetris.

The bundled asset `assets/pratinjau_4_desain.jpg` is the original preview sheet for the four layouts. Display it immediately above the four choice cards so the numbered examples correspond to the cards. Do not substitute generated or unrelated images. If the host supports cropping/displaying image regions, use the corresponding quadrant/row preview for each card; otherwise keep the original preview sheet visible and retain all four separate selectable cards. The selected card must be visibly indicated.

CLI mapping:
- Executive Overview → `--desain executive`
- Analytics Explorer → `--desain explorer`
- Storytelling Dashboard → `--desain story`
- Bento Grid → `--desain bento`

### Question 3 — Tema Dashboard

Show a single-choice control:
- **Light Mode** → `--default-theme light`
- **Dark Mode** → `--default-theme dark`

## Gate state and resumption

Keep the dataset profile and each answer as configuration state for this dashboard request:
`{focus: [...], layout: "executive|explorer|story|bento", theme: "light|dark"}`.

- If the user answers only some questions, preserve those answers and ask only for the missing question(s).
- Do not re-ask a question already answered unless the user changes it.
- Do not treat silence, an uploaded file, or a generic "buat dashboard" request as consent to defaults.
- Even when focus is **Otomatis**, layout and theme are still mandatory.
- If the user explicitly supplies a layout or theme in their message, treat that as the answer for that field and ask only for remaining fields.
- The gate is complete only when focus, layout, and theme are all explicit.

## After the gate is complete

Only now run the existing `dashboard-pipeline` workflow, preserving all upstream scripts, checks, themes, and functionality:

1. Run `scripts/integrate.py --work work` with applicable integration configuration and integrity checks.
2. Run `scripts/build_dashboard.py` using the chosen `--desain` and `--default-theme`; add validated `--fokus` arguments for selected focus areas. For **Otomatis**, omit `--fokus` and let the pipeline recommend visuals from the data.
3. Inspect `work/dashboard_spec.json`, collection/integration reports, and warnings. Remove only meaningless panels through the supported spec and rebuild if necessary.
4. Run `--selftest` whenever Playwright and its browser are available. Report exact tests passed/failed/unavailable; never claim unrun tests passed.
5. Verify `work/dashboard.html` exists and is non-empty. Deliver it as a downloadable standalone HTML file and summarize the actual data, selected configuration, interactions, warnings, and test result.

Preserve all original dashboard features supported by the bundled pipeline, including KPI selection, cross-filtering, drill-up/down, drill-through, Top N search, tables/matrices, reset, and simulated role/RLS controls. Explain that simulated RLS is not server-side security. Never fabricate metrics or insights.
