# Daftar Komponen & Lisensi Perangkat Lunak (Open Source)

Sesuai **Ketentuan Teknis Bagian 10**, seluruh library, framework, dan komponen yang dipakai dalam aplikasi **SwaraBumi** wajib open source serta dicatat nama, versi, sumber, dan jenis lisensinya.

> **Catatan:** Seluruh pustaka frontend dan backend yang digunakan telah diverifikasi menggunakan lisensi open source berstandar OSI (MIT, BSD-2-Clause, BSD-3-Clause, Apache-2.0, ISC, SIL OFL-1.1, ODbL).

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

## Frontend (JavaScript / React / Tailwind CSS)

| Nama | Versi | Sumber | Jenis Lisensi | Kegunaan |
| :--- | :--- | :--- | :--- | :--- |
| React & ReactDOM | ^18.3.1 | https://github.com/facebook/react | MIT | UI library frontend |
| lucide-react | ^1.91.0 | https://github.com/lucide-icons/lucide | ISC | Ikon antarmuka dan navigasi |
| Vite | ^5.4.11 | https://github.com/vitejs/vite | MIT | Build tool & dev server |
| @vitejs/plugin-react | ^4.3.3 | https://github.com/vitejs/vite-plugin-react | MIT | Plugin React untuk Vite |
| Tailwind CSS | ^4.1.11 | https://github.com/tailwindlabs/tailwindcss | MIT | Framework utilitas CSS |
| @tailwindcss/vite | ^4.1.11 | https://github.com/tailwindlabs/tailwindcss | MIT | Plugin integrasi Tailwind CSS v4 untuk Vite |
| Apache ECharts | ^5.5.1 | https://github.com/apache/echarts | Apache-2.0 | Grafik EWMA control chart, mawar angin VONA, Kaplan-Meier |
| Leaflet | ^1.9.4 | https://github.com/Leaflet/Leaflet | BSD-2-Clause | Peta interaktif berbasis OpenStreetMap & layer WMS |
| leaflet.heat | ^0.2.0 | https://github.com/Leaflet/Leaflet.heat | BSD-2-Clause | Layer peta kepadatan (heatmap) |
| Vitest | ^2.1.8 | https://github.com/vitest-dev/vitest | MIT | Pengujian unit & komponen frontend |
| @testing-library/react | ^16.1.0 | https://github.com/testing-library/react-testing-library | MIT | Utilitas pengujian komponen React |
| jsdom | ^25.0.1 | https://github.com/jsdom/jsdom | MIT | Lingkungan DOM untuk Vitest |
| OpenStreetMap Tiles | - | https://www.openstreetmap.org | ODbL | Basemap peta terbuka |
| Plus Jakarta Sans | Google Fonts | https://github.com/tokotype/PlusJakartaSans | SIL OFL-1.1 | Tipografi utama antarmuka |
| IBM Plex Mono | Google Fonts | https://github.com/IBM/plex | SIL OFL-1.1 | Tipografi angka tabular & koordinat |
