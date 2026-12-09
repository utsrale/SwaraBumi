# Daftar Komponen & Lisensi Perangkat Lunak (Open Source)

Sesuai **Ketentuan Teknis Bagian 10**, seluruh library, framework, dan komponen yang dipakai dalam aplikasi wajib open source serta dicatat nama, versi, sumber, dan jenis lisensinya.

> **Catatan untuk Orang 5 (PM/QA):** Perbarui kolom versi persis sesuai `pip freeze` dan `package-lock.json` sebelum pengumpulan akhir pada 13 Desember 2026.

## Backend (Python)

| Nama | Versi | Sumber | Jenis Lisensi | Kegunaan |
| :--- | :--- | :--- | :--- | :--- |
| FastAPI | >=0.115.0 | https://github.com/fastapi/fastapi | MIT | Framework REST API backend |
| Uvicorn | >=0.32.0 | https://github.com/encode/uvicorn | BSD-3-Clause | ASGI web server |
| httpx | >=0.28.0 | https://github.com/encode/httpx | BSD-3-Clause | HTTP client ke API MAGMA |
| pydantic-settings | >=2.6.0 | https://github.com/pydantic/pydantic-settings | MIT | Validasi & pembacaan `.env` |
| python-dotenv | >=1.0.1 | https://github.com/theskumar/python-dotenv | BSD-3-Clause | Dukungan file `.env` |
| pandas | >=2.2.3 | https://github.com/pandas-dev/pandas | BSD-3-Clause | Pengolahan data runtun waktu |
| NumPy | >=2.1.0 | https://github.com/numpy/numpy | BSD-3-Clause | Komputasi numerik |
| SciPy | >=1.14.0 | https://github.com/scipy/scipy | BSD-3-Clause | KDE spasial & uji korelasi |
| statsmodels | >=0.14.4 | https://github.com/statsmodels/statsmodels | BSD-3-Clause | Control chart & model statistik |
| lifelines | >=0.30.0 | https://github.com/CamDavidsonPilon/lifelines | MIT | Estimasi survival Kaplan-Meier |
| pytest | >=8.3.0 | https://github.com/pytest-dev/pytest | MIT | Pengujian otomatis backend |
| pip-audit | >=2.7.0 | https://github.com/pypa/pip-audit | Apache-2.0 | Pemindaian kerentanan dependensi Python |

## Frontend (JavaScript / React)

| Nama | Versi | Sumber | Jenis Lisensi | Kegunaan |
| :--- | :--- | :--- | :--- | :--- |
| React & ReactDOM | ^18.3.1 | https://github.com/facebook/react | MIT | UI library frontend |
| Vite | ^5.4.11 | https://github.com/vitejs/vite | MIT | Build tool & dev server |
| Apache ECharts | ^5.5.1 | https://github.com/apache/echarts | Apache-2.0 | Grafik control chart & mawar angin |
| Leaflet | ^1.9.4 | https://github.com/Leaflet/Leaflet | BSD-2-Clause | Peta interaktif berbasis OpenStreetMap |
| leaflet.heat | ^0.2.0 | https://github.com/Leaflet/Leaflet.heat | BSD-2-Clause | Layer peta kepadatan (heatmap) |
| OpenStreetMap Tiles | - | https://www.openstreetmap.org | ODbL | Basemap peta terbuka |
