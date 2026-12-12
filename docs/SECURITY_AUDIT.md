# Hasil Pemindaian Kerentanan Dependensi & Keamanan

Sesuai **Ketentuan Teknis Bagian 7**, setiap tim wajib melampirkan hasil pemindaian kerentanan dependensi (`pip-audit` dan `npm audit`) pada dokumentasi aplikasi sebelum pengumpulan akhir.

## 1. Perintah Pemeriksaan

### Backend (Python)
```bash
cd backend
pip-audit -r requirements.txt
```

### Frontend (Node.js)
```bash
cd frontend
npm audit --omit=dev
npm audit
```

## 2. Log Hasil Pemeriksaan (13 Desember 2026)

- **Tanggal pemeriksaan:** `2026-12-13`
- **Hasil `pip-audit -r requirements.txt`:**
  - `Found 2 known vulnerabilities in 1 package`: `pytest 8.4.2` (`PYSEC-2026-1845`, fix `9.0.3`).
  - Seluruh paket runtime produksi backend (`fastapi`, `uvicorn`, `httpx`, `pydantic-settings`, `python-dotenv`, `pandas`, `numpy`, `scipy`, `statsmodels`, `lifelines`) **0 kerentanan**. `pytest` hanya digunakan untuk unit test lokal.
- **Hasil `npm audit --omit=dev` (dependensi produksi):**
  - `1 moderate severity vulnerability`: `echarts <6.1.0` (`GHSA-fgmj-fm8m-jvvx`, XSS — perbaikan tersedia via upgrade major ke `echarts@6.1.0`).
  - **Mitigasi:** Konfigurasi ECharts pada SwaraBumi hanya menerima data numerik tervalidasi dari backend proxy dan tidak merender HTML bebas dari input pengguna.
- **Hasil `npm audit` (seluruh dependensi termasuk `devDependencies`):**
  - `6 vulnerabilities (3 moderate, 1 high, 2 critical)`: `echarts <6.1.0` (moderate) serta `esbuild <=0.24.2` / `vite <=6.4.3`, `@vitest/mocker <=4.1.11`, `tinypool <=2.1.1` / `vitest` pada `devDependencies` (hanya dipakai saat dev server & test lokal, tidak ikut di bundle produksi `dist/`).
- **Checklist Keamanan Tambahan:**
  - [x] Tidak ada `Secret Key`, token, atau password di kode sumber maupun riwayat Git.
  - [x] File `.env.example` tersedia dan `.env` tercantum di `.gitignore`.
  - [ ] Aplikasi demo berjalan menggunakan HTTPS *(isi/centang setelah deploy online selesai)*.
  - [x] Semua input API tervalidasi (`VOLCANO_ID_PATTERN`, allowlist layer `pmbgi:*` WMS, validasi `bbox`) dan tidak ada fitur unggah berkas atau panel admin tanpa autentikasi.
