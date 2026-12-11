# Pola Gunung — Analisis Statistik Deskriptif Aktivitas Gunung Api

> **Sumber Data:** MAGMA Indonesia, PVMBG  
> **Peringatan:** Aplikasi ini merupakan alat bantu analisis statistik deskriptif dan **bukan** merupakan kanal peringatan resmi PVMBG.

**Pola Gunung** adalah dasbor web untuk membandingkan aktivitas gunung api hari ini dengan pola historisnya sendiri menggunakan statistika deskriptif, tanpa menafsirkan ulang status resmi MAGMA.

---

## Pembagian Peran Tim (5 Orang)

| Peran | Penanggung Jawab | File / Folder Utama |
| :--- | :--- | :--- |
| **Orang 1 — Backend & API Proxy** | Lead Teknis | `backend/app/main.py`, `backend/app/magma_client.py`, `backend/app/config.py` |
| **Orang 2 — Statistika 1 (Runtun Waktu & Status)** | Analis Time-Series | `backend/app/stats_timeseries.py` |
| **Orang 3 — Statistika 2 (VONA, Spasial & Ringkasan)** | Analis Spasial | `backend/app/stats_spatial.py` |
| **Orang 4 — Frontend (Dasbor, ECharts, Leaflet)** | Frontend Dev | `frontend/src/` |
| **Orang 5 — QA, Kepatuhan, Dokumentasi & Demo** | Ketua / PM | `docs/`, audit keamanan, video demo |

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
uvicorn app.main:app --reload --port 8000
```
Dokumentasi API interaktif otomatis tersedia di `http://localhost:8000/docs`.

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```
Aplikasi web berjalan di `http://localhost:5173`.

---

## Alur Kerja Git (Tim 5 Orang)
1. Branch `main` dijaga selalu stabil dan dapat dijalankan.
2. Setiap anggota membuat branch baru untuk fiturnya, misal:
   - `feat/api-proxy`
   - `feat/stats-timeseries`
   - `feat/stats-spatial`
   - `feat/ui-dashboard`
   - `docs/compliance-audit`
3. Setelah selesai, `git push` ke branch masing-masing lalu buat **Pull Request (PR)** ke `main`.
4. Setelah PR di-merge ke `main`, seluruh anggota menjalankan `git pull origin main` agar kode tetap sinkron.

---

## Checklist Kepatuhan MAGMA API Hackathon 2026
- [ ] **Kredensial aman:** `App ID`, `Secret Key`, dan bearer token hanya di backend (`.env`), tidak pernah masuk ke kode atau riwayat Git.
- [ ] **Batas penggunaan API:** Login maksimal 1x per jam, token dipakai ulang, tidak ada *polling* < 3 detik, dan hasil selalu di-*cache*.
- [ ] **Atribusi resmi:** Setiap tampilan mencantumkan sumber `"MAGMA Indonesia, PVMBG"`, waktu pembaruan terakhir, dan keterangan bukan kanal peringatan resmi PVMBG.
- [ ] **Tanpa tafsir ulang status:** Status dan level resmi ditampilkan apa adanya; analisis statistik diberi label terpisah.
- [ ] **Peta potensi/kerentanan resmi:** KRB Gunungapi, Zona Rekomendasi, KRB Gempa, KRB Tsunami, dan Peta Potensi Tsunami ditampilkan langsung dari layer WMS `pmbgi:*` tanpa diprediksi ulang.
- [ ] **Tanpa logo instansi:** Tidak menggunakan logo PVMBG, Badan Geologi, maupun Kementerian ESDM.
- [ ] **Open source & lisensi:** Seluruh library tercatat nama, versi, sumber, dan lisensinya di [docs/DEPENDENCIES_AND_LICENSES.md](docs/DEPENDENCIES_AND_LICENSES.md).
- [ ] **Audit keamanan & AI:** Hasil `pip-audit` / `npm audit` dicatat di [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) dan penggunaan asisten AI dicatat di [docs/AI_USAGE.md](docs/AI_USAGE.md).
