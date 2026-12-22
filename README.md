# SwaraBumi v2 — Open Geo-Intelligence & Spatial AI Platform

> **Platform kebencanaan geologi Dual-Mode** (*Mode Warga + Lab Spasial & AI*) yang mengintegrasikan data terbuka permanen **BMKG TEWS**, **USGS FDSN**, **Open-Meteo**, dan **PVMBG Public / GeoServer WMS** — dibangun 100% dengan teknologi *open-source* dan AI/ML lokal tanpa biaya API.

[![Live Demo](https://img.shields.io/badge/Live_Demo-swarabumi.web.id-0f766e?style=for-the-badge)](https://swarabumi.web.id)
[![API Docs](https://img.shields.io/badge/API_Docs-Swagger_UI-2563eb?style=for-the-badge)](https://swarabumi-production.up.railway.app/docs)
[![Video Demo](https://img.shields.io/badge/Video_Demo-Google_Drive-d97706?style=for-the-badge)](https://drive.google.com/file/d/18uTKMThxmm9IMOWFv4jFeZE8pL7HKXcg/view?usp=drive_link)
[![GitHub](https://img.shields.io/badge/Repo-utsrale%2FSwaraBumi-111827?style=for-the-badge)](https://github.com/utsrale/SwaraBumi)

> **Catatan Kepatuhan:** Seluruh analisis spasial dan keluaran AI/ML lokal bersifat indikatif/deskriptif, **bukan** kanal peringatan dini resmi PVMBG maupun BMKG.

## Tangkapan Layar

| Mode Warga (Beranda) | Peta KRB Resmi PVMBG (WMS) |
| :---: | :---: |
| ![Beranda Mode Warga](docs/assets/01-beranda-mode-warga.png) | ![Peta KRB WMS](docs/assets/02-peta-krb-wms.png) |

| Lab Spasial — Peta Klaster LISA | AI Risk Assessment (XAI 0–100) |
| :---: | :---: |
| ![Lab Spasial LISA Map](docs/assets/04-lab-spasial-lisa-map.png) | ![AI Risk Assessment](docs/assets/05-ai-risk-assessment-xai.png) |

---

## Mengapa SwaraBumi?

Data kebencanaan geologi di Indonesia tersebar di beberapa sumber dengan format teknis yang sulit dicerna masyarakat awam, namun tetap membutuhkan kedalaman analisis spasial bagi peneliti atau relawan. **SwaraBumi v2** menjembatani keduanya dalam satu aplikasi:

- **Untuk Warga:** Informasi 4 bahaya geologi (Gunung Api, Gempa Bumi, Tsunami, Gerakan Tanah) yang ringkas, berbasis lokasi pengguna, dilengkapi peta KRB resmi dan panduan kesiapsiagaan.
- **Untuk Analis & Peneliti:** *Lab Spasial & AI* interaktif untuk eksplorasi hotspot spasial, analisis seismisitas, deteksi anomali multivariat, dan ekspor data siap olah ke QGIS/ArcGIS.

---

## Fitur Utama

### 1. Mode Warga (Citizen-Friendly UX)
- **Beranda Terpadu (Nasional & Sekitar Saya):** 4 kartu ringkasan bahaya geologi, linimasa gabungan *real-time*, dan filter radius berbasis GPS / kota pantauan.
- **Peta Bahaya Resmi (PVMBG GeoServer WMS):** Menampilkan 5 layer resmi `pmbgi:*` (`KRB_GA_2023_KSP`, `ga_rek`, `krb_gempa_bumi_indonesia`, `krb_tsunami_indonesia`, `peta_potensi_tsunami_indonesia`) apa adanya melalui proxy backend ber-cache TTL 24 jam, dilengkapi 2D Gaussian KDE dan pengecekan posisi pengguna terhadap zona bahaya.
- **Notifikasi, Panduan & Diskusi:** Ringkasan peringatan aktif berbasis radius, panduan kesiapsiagaan BNPB/PVMBG, serta kanal diskusi warga.

### 2. Mode Analis (`Lab Spasial & AI`)
- **Spatial Analytics:** Validasi QC GIS (`EPSG:4326`), matriks bobot spasial $W$ (*k*-NN & *Distance Band*), **Global Moran's I**, **Local Moran's I (LISA Hotspot)** GeoJSON, **Gutenberg-Richter *b-value***, serta **EWMA & CUSUM Control Chart**.
- **100% Local AI/ML (`scikit-learn`):** Deteksi anomali multivariat **Isolation Forest**, **Explainable Multi-Hazard Composite Risk Scorer (0–100)**, dan **Deterministic AI Brief** (nol biaya API eksternal).
- **Ekspor 1-Klik:** Unduh hasil analisis dalam format **GeoJSON** (QGIS/ArcGIS), **CSV** (*AI-scored*), dan laporan **Markdown (`.md`)**.

---

## Arsitektur Sistem

```text
┌───────────────────────────────────────────────────────────────────┐
│                         Sumber Data Terbuka                       │
│  BMKG TEWS  ·  USGS FDSN GeoJSON  ·  Open-Meteo  ·  PVMBG WMS     │
└───────────────────────────────┬───────────────────────────────────┘
                                │
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│                    Backend (FastAPI · Python)                     │
│  • open_data_hub.py     Integrasi feed terbuka + fallback cache   │
│  • magma_client.py      Proxy WMS & auth rate-limited (1x/jam)    │
│  • spatial_analytics.py Global/Local Moran's I, b-value, EWMA     │
│  • ai_engine.py         Isolation Forest + Risk Scorer (0–100)    │
└───────────────────────────────┬───────────────────────────────────┘
                                │ REST JSON / GeoJSON / WMS PNG
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│              Frontend (React 18 · Vite 5 · Tailwind 4)            │
│  • Mode Warga   Beranda, Peta WMS, Notifikasi, Panduan, Diskusi   │
│  • Lab Spasial  Apache ECharts, Leaflet + Heat, Ekspor 1-Klik     │
└───────────────────────────────────────────────────────────────────┘
```

### Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| **Backend** | Python, FastAPI, Uvicorn, `httpx`, `pydantic-settings`, `python-dotenv` |
| **Spatial & ML** | `numpy`, `scipy`, `scikit-learn` (Isolation Forest, Risk Scoring) |
| **Frontend** | React 18, Vite 5, Tailwind CSS 4, `lucide-react` |
| **Visualisasi & GIS** | Apache ECharts 5, Leaflet 1.9, `leaflet.heat`, OpenStreetMap |
| **Testing & Audit** | Vitest, Testing Library, `pytest`, `pip-audit`, `npm audit` |

---

## Endpoint API Utama

| Endpoint | Deskripsi |
| :--- | :--- |
| `GET /api/health` | Status layanan backend |
| `GET /api/volcanoes` | Daftar & status resmi gunung api |
| `GET /api/volcanoes/{id}/analytics` | Statistika deskriptif gunung api (EWMA, *Z-score*, mawar angin) |
| `GET /api/geohazards/feed` | Linimasa gabungan 4 bahaya geologi |
| `GET /api/hazards/density` | Titik kepadatan kejadian untuk heatmap Leaflet |
| `GET /api/geohazard/my-location?lat=&lng=` | Pengecekan potensi bahaya di koordinat pengguna |
| `GET /api/geohazard/wms` | Proxy tile WMS resmi PVMBG (`pmbgi:*`) ber-cache TTL 24 jam |
| `GET /api/spatial/lisa` | Global Moran's I & LISA GeoJSON `FeatureCollection` |
| `GET /api/spatial/seismicity` | Gutenberg-Richter *b-value*, sebaran kedalaman, & EWMA/CUSUM |
| `GET /api/ai/anomalies` | Deteksi anomali multivariat dengan Isolation Forest |
| `GET /api/ai/risk-assessment?lat=&lng=` | Explainable Multi-Hazard Risk Score + Deterministic Brief |
| `GET /api/spatial/export?format=geojson\|csv\|markdown` | Ekspor data spasial & laporan analisis |

Dokumentasi interaktif Swagger tersedia di: `https://swarabumi-production.up.railway.app/docs`

---

## Menjalankan Secara Lokal

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
copy ..\.env.example .env
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```
API berjalan di `http://127.0.0.1:8000` (Swagger: `/docs`).

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```
Aplikasi web berjalan di `http://127.0.0.1:5173`.

---

## Dokumentasi & Kepatuhan (MAGMA API Hackathon 2026)

| Dokumen | Tautan |
| :--- | :--- |
| **Kontrak API & Pemetaan MAGMA v2** | [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) |
| **Daftar Komponen & Lisensi Open Source** | [`docs/DEPENDENCIES_AND_LICENSES.md`](docs/DEPENDENCIES_AND_LICENSES.md) |
| **Hasil Audit Keamanan (`pip-audit` & `npm audit`)** | [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) |
| **Catatan Penggunaan Asisten AI** | [`docs/AI_USAGE.md`](docs/AI_USAGE.md) |
| **Skrip Demo** | [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) |

<details>
<summary><strong>Checklist Kepatuhan MAGMA API Hackathon 2026</strong></summary>

- [x] **Kredensial aman:** `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, dan bearer token hanya disimpan di backend (`.env` & `backend/data/`), tidak pernah masuk ke kode atau riwayat Git.
- [x] **Batas penggunaan API:** Login maksimal 1x per jam (`MIN_LOGIN_INTERVAL_SECONDS = 3600`), token disimpan persisten & dipakai ulang, interval *polling* >= 3 detik, dan hasil API serta tile WMS selalu di-*cache*.
- [x] **Atribusi resmi:** Setiap tampilan mencantumkan sumber resmi, waktu pembaruan terakhir, dan keterangan bukan kanal peringatan resmi PVMBG.
- [x] **Tanpa tafsir ulang status:** Status dan level resmi ditampilkan apa adanya; analisis statistik diberi label terpisah.
- [x] **Peta potensi/kerentanan resmi:** 5 layer WMS `pmbgi:*` ditampilkan langsung tanpa diprediksi ulang, dengan penanda bila tile gagal dimuat.
- [x] **Tanpa logo instansi:** Tidak menggunakan logo PVMBG, Badan Geologi, maupun Kementerian ESDM.
- [x] **Open source & lisensi:** Seluruh library tercatat di [`docs/DEPENDENCIES_AND_LICENSES.md`](docs/DEPENDENCIES_AND_LICENSES.md).
- [x] **Audit keamanan & AI:** Dicatat di [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) dan [`docs/AI_USAGE.md`](docs/AI_USAGE.md).

</details>
