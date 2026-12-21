# SwaraBumi v2 — Open Geo-Intelligence & Spatial AI Platform

> **Sumber Data Terbuka:** BMKG TEWS, USGS FDSN, Open-Meteo & PVMBG (Public/WMS)  
> **Peringatan:** Analisis spasial dan AI/ML lokal bersifat indikatif/deskriptif, **bukan** merupakan kanal peringatan dini resmi instansi.

**SwaraBumi v2** adalah platform geo-intelligence kebencanaan Dual-Mode (**Mode Warga + Lab Spasial & AI**) yang memadukan data terbuka permanen tanpa API key kedaluwarsa:
1. **BMKG TEWS** (`autogempa`, `gempaterkini`, `gempadirasakan`) — gempa bumi real-time Indonesia.
2. **USGS FDSN GeoJSON** — katalog seismik 7–120 hari wilayah Indonesia untuk analisis spasial & ML.
3. **Open-Meteo** — curah hujan 7 hari lalu + prakiraan 7 hari ke depan, arah/kecepatan angin (pemicu longsor & lahar hujan).
4. **PVMBG Public & GeoServer WMS** — endpoint publik `my-location` dan 5 layer KRB resmi `pmbgi:*`.

---

## Fitur Utama (Dual-Mode)

- **Mode Warga (Beranda, Peta WMS, Notifikasi, Panduan, Diskusi):** Ringkasan 4 bahaya geologi, linimasa gabungan, filter lokasi GPS, peta KRB resmi PVMBG `pmbgi:*`, serta 2D Gaussian KDE.
- **Mode Analis (`Lab Spasial`):**
  - **Spatial Analytics:** GIS Data QC (`EPSG:4326`), matriks bobot spasial $W$ (*k*-NN & *Distance Band*), **Global Moran's I**, **Local Moran's I (LISA Hotspot)** GeoJSON, **Gutenberg-Richter *b-value***, serta **EWMA & CUSUM Control Chart**.
  - **100% Local AI/ML (`scikit-learn`):** Deteksi anomali multivariat **Isolation Forest**, **Explainable Multi-Hazard Composite Risk Scorer (0–100)**, dan **Deterministic AI Brief** (nol biaya API).
  - **Ekspor 1-Klik:** Unduh GeoJSON (QGIS/ArcGIS), CSV (AI Scored), dan laporan analisis Markdown (`.md`).

---

## Endpoint API Utama

- `GET /api/health`, `GET /api/volcanoes`, `GET /api/volcanoes/{id}/analytics`
- `GET /api/geohazards/feed`, `GET /api/hazards/density`, `GET /api/geohazard/my-location`, `GET /api/geohazard/wms`
- `GET /api/spatial/lisa` — Global Moran's I & LISA GeoJSON FeatureCollection
- `GET /api/spatial/seismicity` — Gutenberg-Richter *b-value*, sebaran kedalaman, & EWMA/CUSUM
- `GET /api/ai/anomalies` — Isolation Forest multivariate anomaly detection
- `GET /api/ai/risk-assessment?lat=&lng=` — Explainable Multi-Hazard Risk Score + Deterministic Brief
- `GET /api/spatial/export?format=geojson|csv|markdown` — Ekspor data spasial & laporan

---

## Peta Bahan Pengumpulan (MAGMA API Hackathon 2026)

| Bahan Pengumpulan | Lokasi / Tautan |
| :--- | :--- |
| **Link Aplikasi Online** | https://swarabumi.web.id (API Docs: https://swarabumi-production.up.railway.app/docs) |
| **Demonstrasi Aplikasi (Aturan 6.4)** | https://drive.google.com/file/d/18uTKMThxmm9IMOWFv4jFeZE8pL7HKXcg/view?usp=drive_link |
| **Dokumentasi Singkat Aplikasi** | Lihat bagian [Fitur Utama](#fitur-utama), [Arsitektur & Kepatuhan](#arsitektur--kepatuhan-open-source), dan [Cara Menjalankan](#cara-menjalankan-secara-lokal) di bawah |
| **Source Code Backend (FastAPI)** | [`backend/`](backend/) |
| **Source Code Frontend (React + Vite)** | [`frontend/`](frontend/) |
| **Daftar Komponen & Lisensi Open Source** | [`docs/DEPENDENCIES_AND_LICENSES.md`](docs/DEPENDENCIES_AND_LICENSES.md) |
| **Kontrak API & Aturan Integrasi MAGMA** | [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) |
| **Hasil Pemindaian Keamanan (`pip-audit` & `npm audit`)** | [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) |
| **Catatan Penggunaan Asisten AI** | [`docs/AI_USAGE.md`](docs/AI_USAGE.md) |

---

## Fitur Utama

- **Beranda Terpadu (Nasional & Sekitar Saya):** 4 kartu ringkasan (Gunung Api, Gempa Bumi, Tsunami, Gerakan Tanah) dan linimasa gabungan seluruh bahaya serta filter lokasi berbasis GPS / kota pantauan.
- **Statistika Deskriptif Gunung Api:** Grafik EWMA *control chart*, *Z-score* & persentil aktivitas harian, mawar angin sebaran abu VONA, dan ringkasan deskriptif dengan label terpisah dari status resmi PVMBG.
- **Peta Bahaya Resmi (WMS PVMBG):** Menampilkan 5 layer resmi `pmbgi:*` (`KRB_GA_2023_KSP`, `ga_rek`, `krb_gempa_bumi_indonesia`, `krb_tsunami_indonesia`, `peta_potensi_tsunami_indonesia`) apa adanya melalui proxy backend ber-cache TTL 24 jam, dilengkapi pengecekan posisi pengguna terhadap zona bahaya.
- **Pusat Peringatan Dini, Panduan & Diskusi:** Ringkasan peringatan aktif berbasis radius, panduan kesiapsiagaan BNPB/PVMBG, serta kanal diskusi warga.

---

## Arsitektur & Kepatuhan Open Source

Seluruh komponen SwaraBumi menggunakan **100% perangkat lunak open source** tanpa komponen proprietary (rincian lengkap versi dan lisensi ada di [`docs/DEPENDENCIES_AND_LICENSES.md`](docs/DEPENDENCIES_AND_LICENSES.md)):

- **Backend:** Python, FastAPI (MIT), Uvicorn (BSD-3-Clause), `httpx` (BSD-3-Clause), `pandas`/`numpy`/`scipy`/`statsmodels` (BSD-3-Clause), `lifelines` (MIT). Token MAGMA & cache data/tile WMS disimpan lokal di server (JSON/SQLite) dengan batas login maksimal 1x/jam, interval *polling* minimal 3 detik, dan cache TTL WMS 24 jam.
- **Frontend:** React (MIT), Vite (MIT), Tailwind CSS (MIT), Apache ECharts (Apache-2.0), Leaflet & `leaflet.heat` (BSD-2-Clause), `lucide-react` (ISC), OpenStreetMap (ODbL).

---

## Cara Menjalankan Secara Lokal

### 1. Backend (FastAPI + Python)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
copy ..\.env.example .env
# Isi MAGMA_APP_ID dan MAGMA_SECRET_KEY di backend/.env lalu set USE_MOCK_DATA=false
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```
Dokumentasi API interaktif otomatis tersedia di `http://127.0.0.1:8000/docs`.

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```
Aplikasi web berjalan di `http://127.0.0.1:5173`.

---

## Checklist Kepatuhan MAGMA API Hackathon 2026

- [x] **Kredensial aman:** `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, dan bearer token hanya disimpan di backend (`.env` & `backend/data/`), tidak pernah masuk ke kode atau riwayat Git.
- [x] **Batas penggunaan API:** Login maksimal 1x per jam (`MIN_LOGIN_INTERVAL_SECONDS = 3600`), token disimpan persisten & dipakai ulang, interval *polling* >= 3 detik, dan hasil API serta tile WMS selalu di-*cache*.
- [x] **Atribusi resmi:** Setiap tampilan mencantumkan sumber `"MAGMA Indonesia, PVMBG"`, waktu pembaruan terakhir, dan keterangan bukan kanal peringatan resmi PVMBG.
- [x] **Tanpa tafsir ulang status:** Status dan level resmi ditampilkan apa adanya; analisis statistik diberi label terpisah.
- [x] **Peta potensi/kerentanan resmi:** KRB Gunungapi, Zona Rekomendasi, KRB Gempa, KRB Tsunami, dan Peta Potensi Tsunami ditampilkan langsung dari layer WMS `pmbgi:*` tanpa diprediksi ulang, dengan penanda bila tile gagal dimuat.
- [x] **Tanpa logo instansi:** Tidak menggunakan logo PVMBG, Badan Geologi, maupun Kementerian ESDM.
- [x] **Open source & lisensi:** Seluruh library tercatat nama, versi, sumber, dan lisensinya di [`docs/DEPENDENCIES_AND_LICENSES.md`](docs/DEPENDENCIES_AND_LICENSES.md).
- [x] **Audit keamanan & AI:** Hasil `pip-audit` dan `npm audit` dicatat di [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md), dan penggunaan asisten AI dicatat di [`docs/AI_USAGE.md`](docs/AI_USAGE.md).
