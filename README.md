<div align="center">

# SwaraBumi v2.1

### Platform Open Geo-Intelligence & Kesiapsiagaan Bencana Geologi Indonesia

Memadukan **8 sumber data terbuka permanen** (gratis, tanpa API key kedaluwarsa), **analitik spasial** (Global Moran's I, LISA, Gutenberg-Richter), dan **AI/ML lokal (`scikit-learn`)** dalam satu aplikasi ramah warga dan siap pakai bagi analis.

[![Live Demo](https://img.shields.io/badge/Live_App-swarabumi.web.id-0284C7?style=for-the-badge)](https://swarabumi.web.id)
[![API Docs](https://img.shields.io/badge/API_Docs-Swagger_UI-0F766E?style=for-the-badge)](https://swarabumi-production.up.railway.app/docs)
[![Video Demo](https://img.shields.io/badge/Video_Demo-Google_Drive-D97706?style=for-the-badge)](https://drive.google.com/file/d/18uTKMThxmm9IMOWFv4jFeZE8pL7HKXcg/view?usp=drive_link)
[![Version](https://img.shields.io/badge/Version-2.1-0369A1?style=for-the-badge)](https://github.com/utsrale/SwaraBumi/releases)

![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet_1.9-199900?style=flat-square&logo=leaflet&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?style=flat-square&logo=scikitlearn&logoColor=white)
![Vercel](https://img.shields.io/badge/Frontend-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)
![Railway](https://img.shields.io/badge/Backend-Railway-0B0D0E?style=flat-square&logo=railway&logoColor=white)

> **Catatan Kepatuhan:** Seluruh analisis spasial dan skor risiko bersifat indikatif berbasis data terbuka, **bukan** kanal peringatan dini resmi PVMBG, BMKG, maupun BPBD.

</div>

---

## Tangkapan Layar (Live v2.1)

| Beranda (Hero + 6 Kartu Siaga) | Peta 4 Mode + Radar Hujan & Cek Titik Ini |
| :---: | :---: |
| ![Beranda SwaraBumi v2.1](docs/assets/01-beranda-mode-warga.png) | ![Peta SwaraBumi v2.1](docs/assets/02-peta-krb-wms.png) |

| Analisis (Mode Warga) | Analisis (Mode Analis & XAI 6-Faktor) |
| :---: | :---: |
| ![Analisis Mode Warga](docs/assets/04-lab-spasial-lisa-map.png) | ![Analisis Mode Analis](docs/assets/05-ai-risk-assessment-xai.png) |

---

## Sumber Data Terbuka Permanen

SwaraBumi v2.1 dirancang agar **selalu hidup tanpa risiko token kedaluwarsa** dengan menggabungkan layanan publik permanen berikut:

| Sumber | Data yang Diambil | Peran di SwaraBumi |
| :--- | :--- | :--- |
| **BMKG TEWS** | `autogempa`, `gempaterkini`, `gempadirasakan` | Gempa terbaru Indonesia, MMI dirasakan, & status potensi tsunami |
| **USGS FDSN GeoJSON** | Katalog gempa 14 s.d. 120 hari | Analisis LISA Hotspot, Gutenberg-Richter, & Isolation Forest |
| **Open-Meteo Forecast & Geocoding** | Hujan 7h lalu + 7h depan, angin, suhu, pencarian desa/kecamatan | Pemicu hujan longsor/lahar, pill cuaca header, & pencarian wilayah ID |
| **Open-Meteo Air Quality** | `PM2.5`, `PM10`, `SO₂`, `US/EU AQI` | Pemantauan debu/abu vulkanik, gas belerang, & kualitas udara warga |
| **Open-Meteo Elevation (DEM)** | Batch 5-titik DEM stencil (±100 m N/S/E/W) | Estimasi elevasi (`mdpl`), kemiringan lereng (`°`/`%`), & flag pesisir `≤ 15 m` |
| **Open-Meteo Flood (Copernicus GloFAS)** | Debit sungai harian 30h lalu + 7h depan (`m³/s`) | Rasio anomali debit & deteksi dini potensi banjir/lahar sungai |
| **RainViewer API** | Tile radar hujan real-time (6 frame terbaru) | Overlay **Radar Hujan Live** di tab Peta lengkap dengan jam WIB |
| **PVMBG Public & BIG Rupabumi** | `my-location` publik & basemap Rupabumi Indonesia (BIG) | Wilayah administratif, cakupan zona KRB, & peta dasar resmi RI |

---

## Fitur Utama

### 1. Beranda Siaga Warga (1 Kolom Penuh)
- **Hero Ringkas & Aksi Cepat:** Status kondisi lokasi aktif, 3 langkah siaga harian, pintasan **Lihat panduan siaga**, **Buka Peta**, **Bagikan ke WhatsApp**, serta nomor darurat langsung (`112`, `115`, `117`).
- **6 Kartu Kondisi Sekitar:** Kondisi lokasi Anda, Gempa dan tsunami, Cuaca dan longsor (+ lereng DEM), Gunung terdekat, **Kualitas udara & abu**, dan **Debit sungai & banjir**.
- **Linimasa Kartu Seragam per Hari:** Pengelompokan rapi (`Hari ini`, `Kemarin`, tanggal) dengan **normalisasi otomatis** lokasi bahasa Inggris USGS & huruf kapital BMKG ke bahasa Indonesia, filter kategori (`Semua`, `Gempa`, `Gunung`, `Longsor`), dan tombol **Muat lebih banyak**.

### 2. Peta Interaktif Fokus (Single-Select)
- **4 Mode Eksklusif (Tidak Bertumpuk):** `Radar Hujan` *(default)*, `Gempa Live`, `Gunung Api`, dan `Hotspot LISA`, lengkap dengan legenda dinamis yang otomatis menyesuaikan mode aktif.
- **3 Pilihan Basemap Resmi:** **Peta** (`OpenStreetMap`), **Rupabumi BIG** (`Badan Informasi Geospasial RI`), dan **Satelit** (`Esri World Imagery + Hybrid Labels`).
- **Pin Pintar `Cek Titik Ini`:** Klik titik mana saja di peta untuk mengecek zona KRB PVMBG, skor risiko 0 s.d. 100, elevasi (`mdpl`) & kemiringan lereng (`°`), kualitas udara (`AQI / PM10 / SO₂`), serta debit sungai (`m³/s`).

### 3. Analisis Dual-Mode (`Mode Warga` & `Mode Analis`)
- **Mode Warga (Ringkas):** Menampilkan kondisi risiko lokasi, grafik curah hujan 14 hari, 3 kartu ringkasan (Udara & Abu, Elevasi & Lereng, Debit Sungai), peta sebaran gempa sederhana, dan daftar gempa tidak biasa tanpa jargon statistik.
- **Mode Analis (Teknis):**
  - Validasi QC GIS (`EPSG:4326`), bobot spasial $W$ (*k*-NN & *Distance Band*), **Global Moran's I**, **Local Moran's I (LISA Hotspot)** GeoJSON.
  - **Gutenberg-Richter *b-value***, grafik kendali **EWMA & CUSUM**, serta deteksi anomali multivariat **Isolation Forest** (`scikit-learn`).
  - **Ekspor 1-Klik:** Unduh **GeoJSON** (siap buka di QGIS/ArcGIS), **CSV** (*AI-scored*), dan **Laporan Markdown (`.md`)**.

### 4. Skor Risiko Multi-Bahaya 6-Faktor (0 s.d. 100)
Setiap koordinat dihitung secara transparan menggunakan **Explainable Composite Risk Scorer** (total bobot `1.00`):

| Faktor | Bobot | Sumber Data |
| :--- | :---: | :--- |
| Paparan Seismik 30 Hari (radius 200 km) | `24%` | USGS FDSN |
| Zona KRB & Kerentanan | `22%` | PVMBG Public |
| Pemicu Hujan & Kemiringan Lereng DEM | `20%` | Open-Meteo Forecast + Elevation |
| Debit Sungai & Potensi Banjir/Lahar | `12%` | Open-Meteo Flood (Copernicus GloFAS) |
| Kedekatan Gunung Api Aktif | `12%` | Katalog Referensi Gunung Api |
| Kualitas Udara, Debu/Abu (PM10) & SO₂ | `10%` | Open-Meteo Air Quality |

### 5. Notifikasi, Panduan, GPS Akurat & Aksesibilitas
- **Notifikasi & Alarm Minimalis:** Izin notifikasi browser, filter batas magnitudo gempa (`M 4,0+` s.d. `M 6,0+`), dan nada alarm Web Audio dengan fallback WAV.
- **Peringatan Dini Berbasis Lokasi Aktif:** Banner atas mengikuti koordinat aktif (GPS/kota pilihan) dan data hujan/debit sungai lokal secara real-time.
- **GPS Pintar (`watchPosition`):** Penyempurnaan koordinat di HP/Wi-Fi, otomatis menolak titik perkiraan IP ISP kasar (`> 3 km`) agar kota pilihan pengguna tidak tertimpa, serta lingkaran akurasi & *auto-fly* di Peta.
- **Panduan & Checklist Tas Siaga 72 Jam:** Langkah sebelum/saat/sesudah untuk 4 bencana geologi lengkap dengan checklist interaktif tersimpan lokal.
- **Bilingual & Tema:** Dukungan penuh **Indonesia / English (`ID`/`EN`)**, **Mode Terang (Bright Sky Blue)** default, **Mode Gelap**, **Ramah Buta Warna (CVD)**, dan radius pantauan fleksibel (`10` s.d. `500 km`).

---

## Arsitektur Sistem

```mermaid
flowchart LR
  subgraph OpenAPIs["8 Sumber Data Terbuka"]
    BMKG["BMKG TEWS"]
    USGS["USGS FDSN"]
    OM["Open-Meteo<br/>Cuaca, AQ, DEM, GloFAS"]
    RV["RainViewer Radar"]
    PVMBG["PVMBG Public & BIG"]
  end

  subgraph Backend["FastAPI Backend (Railway)"]
    HUB["open_data_hub.py<br/>TTL Cache & Fallback"]
    SP["spatial_analytics.py<br/>Moran's I, LISA, b-value"]
    AI["ai_engine.py<br/>Isolation Forest & XAI 6-Faktor"]
    API["main.py<br/>REST API & Exports"]
  end

  subgraph Frontend["React 18 + Vite (Vercel)"]
    UI["Beranda · Peta · Analisis<br/>Diskusi · Panduan · Menu"]
  end

  BMKG & USGS & OM & RV & PVMBG --> HUB
  HUB --> SP & AI --> API --> UI
```

---

## Endpoint API Utama

| Endpoint | Deskripsi |
| :--- | :--- |
| `GET /api/health` | Status layanan backend & sumber data |
| `GET /api/volcanoes` | Daftar katalog referensi gunung api + aktivitas seismik sekitar |
| `GET /api/volcanoes/{id}/analytics` | Statistika deskriptif gunung api (EWMA, *Z-score*, mawar angin) |
| `GET /api/geohazards/feed` | Feed gabungan gempa BMKG/USGS, tsunami, & indikator hujan longsor |
| `GET /api/hazards/density` | Grid kepadatan 2D Gaussian KDE untuk visualisasi |
| `GET /api/geohazard/my-location?lat=&lng=` | Pengecekan wilayah & KRB publik PVMBG di koordinat pengguna |
| `GET /api/weather/radar` | URL template & daftar frame terbaru **RainViewer Live Radar** |
| `GET /api/spatial/lisa` | Global Moran's I & LISA GeoJSON `FeatureCollection` |
| `GET /api/spatial/seismicity` | Gutenberg-Richter *b-value*, kedalaman, & EWMA/CUSUM |
| `GET /api/ai/anomalies` | Deteksi anomali multivariat dengan `IsolationForest` |
| `GET /api/ai/risk-assessment?lat=&lng=` | Skor Risiko 6-Faktor, AQ, DEM, GloFAS, & ringkasan lokasi |
| `GET /api/spatial/export?format=geojson\|csv\|markdown` | Ekspor data spasial & laporan analisis |

Dokumentasi interaktif Swagger: [`https://swarabumi-production.up.railway.app/docs`](https://swarabumi-production.up.railway.app/docs)

---

## Menjalankan Secara Lokal & Pengujian

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
pip install -r requirements-dev.txt
copy ..\.env.example .env

# Jalankan server:
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1

# Jalankan pengujian backend (25 tests):
pytest -v
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
copy .env.example .env

# Jalankan dev server:
npm run dev

# Pengujian unit (21 tests) & build produksi:
npm test
npm run build
```

### Deployment
- **Frontend:** Auto-deploy ke **Vercel** (`https://swarabumi.web.id`) setiap ada push ke branch `main`.
- **Backend:** Auto-deploy ke **Railway** (`https://swarabumi-production.up.railway.app`, Root Directory `backend`) setiap ada push ke branch `main`.

---

## Dokumentasi & Kepatuhan

| Dokumen | Tautan |
| :--- | :--- |
| **Kontrak API & Pemetaan Data** | [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) |
| **Daftar Komponen & Lisensi Open Source** | [`docs/DEPENDENCIES_AND_LICENSES.md`](docs/DEPENDENCIES_AND_LICENSES.md) |
| **Hasil Audit Keamanan (`pip-audit` & `npm audit`)** | [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) |
| **Catatan Penggunaan Asisten AI** | [`docs/AI_USAGE.md`](docs/AI_USAGE.md) |
| **Skrip Demo** | [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) |

<details>
<summary><strong>Checklist Kepatuhan & Transparansi Data</strong></summary>

- [x] **Tanpa kredensial di repositori:** Semua variabel lingkungan dikelola melalui `.env` / platform hosting, tidak pernah di-commit ke Git.
- [x] **Atribusi & penafian jelas:** Setiap tampilan mencantumkan sumber data terbuka dan keterangan bahwa aplikasi bukan kanal peringatan dini resmi PVMBG/BMKG.
- [x] **Transparansi skor risiko:** Semua bobot faktor (seismik, KRB, hujan/DEM, GloFAS, udara/SO₂, gunung api) ditampilkan terbuka di Mode Analis.
- [x] **Tanpa logo instansi:** Tidak menggunakan logo resmi PVMBG, Badan Geologi, maupun Kementerian ESDM.
- [x] **Open source & teruji:** 25/25 tes backend (`pytest`) dan 21/21 tes frontend (`vitest`) lulus; seluruh dependensi tercatat di [`docs/DEPENDENCIES_AND_LICENSES.md`](docs/DEPENDENCIES_AND_LICENSES.md).

</details>
