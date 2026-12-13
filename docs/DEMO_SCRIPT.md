# Skrip Video Demonstrasi SwaraBumi (2–3 Menit)

Panduan ini disusun untuk memenuhi **Aturan 6.4 MAGMA API Hackathon 2026**: demonstrasi singkat, informatif, dan mudah dipahami juri dalam waktu singkat.

---

## Checklist Sebelum Merekam
- Pastikan aplikasi sudah berjalan di URL HTTPS produksi (Vercel + Render), atau lokal (`http://127.0.0.1:5173/`) dengan `USE_MOCK_DATA=false`.
- Pastikan izin lokasi (GPS) browser diaktifkan bila ingin mendemonstrasikan deteksi posisi otomatis.
- Gunakan resolusi layar `1280×720` atau `1920×1080` dengan zoom browser `100%` agar teks dan grafik terbaca jelas.

---

## Alur & Narasi Demonstrasi

### 1. Pembuka & Masalah (0:00 – 0:25)
- **Tampilan:** Halaman **Beranda** SwaraBumi.
- **Poin yang disampaikan:**
  - Perkenalkan **SwaraBumi**, aplikasi web pendamping ketangguhan bencana geologi berbasis data resmi **MAGMA Indonesia, PVMBG**.
  - Tunjukkan bahwa sejak awal layar menampilkan atribusi **"MAGMA Indonesia, PVMBG"**, waktu pembaruan terakhir, dan penegasan bahwa aplikasi ini **bukan kanal peringatan resmi PVMBG**.

### 2. Beranda 4 Bahaya & Filter Lokasi / GPS (0:25 – 1:05)
- **Tampilan:** Header lokasi + 4 kartu ringkasan bahaya + Linimasa di Beranda.
- **Aksi di layar:**
  1. Tunjukkan 4 kartu ringkasan interaktif (**Gunung api**, **Gempa bumi**, **Tsunami**, **Gerakan tanah**).
  2. Klik salah satu kartu (mis. **Gunung api** atau **Gempa bumi**) untuk memfilter linimasa, lalu klik kembali untuk menampilkan semua.
  3. Ubah cakupan dari **Nasional** ke **Sekitar saya**, lalu klik chip lokasi di header untuk menunjukkan tombol **Gunakan GPS**, daftar kota pantauan, dan pengaturan radius (50 / 100 / 250 km).

### 3. Analisis Statistika Deskriptif Gunung Api (1:05 – 1:50)
- **Tampilan:** Klik salah satu gunung api di linimasa (mis. **Merapi**) untuk membuka halaman detail.
- **Aksi & poin yang disampaikan:**
  - Tunjukkan bahwa **status resmi PVMBG** (mis. *Level III Siaga*) ditampilkan apa adanya tanpa ditafsirkan ulang.
  - Gulir ke bagian **Analisis Statistik Deskriptif** (EWMA *control chart*, *Z-score* & persentil aktivitas harian, mawar angin sebaran abu VONA, serta estimasi durasi status Kaplan-Meier) dan tunjukkan label pemisah bahwa statistik bersifat deskriptif historis, bukan prakiraan resmi.

### 4. Peta Bahaya Resmi WMS PVMBG & Kepatuhan (1:50 – 2:25)
- **Tampilan:** Tab **Peta**.
- **Aksi & poin yang disampaikan:**
  - Tunjukkan 5 layer resmi **`pmbgi:*` PVMBG** (*KRB Gunungapi*, *Zona Rekomendasi*, *Gempa bumi*, *Tsunami*, *Potensi Tsunami*) yang di-proxy melalui backend dengan cache TTL 24 jam dan ditampilkan apa adanya tanpa prediksi ulang.
  - Tunjukkan posisi pengguna terhadap zona bahaya PVMBG di panel **Lokasi saya**.

### 5. Arsitektur 100% Open Source & Penutup (2:25 – 2:50)
- **Tampilan:** Buka dialog info kepatuhan / kembali ke Beranda atau `docs/DEPENDENCIES_AND_LICENSES.md`.
- **Poin yang disampaikan:**
  - Tegaskan bahwa SwaraBumi dibangun **100% open source** (FastAPI, Python, React, Vite, Tailwind CSS, Apache ECharts, Leaflet, Lucide), menjaga kredensial hanya di environment server, menerapkan *single-flight* login maksimal 1x/jam + hormati `Retry-After`, serta siap dipasang mandiri (*self-hosted*).

---

## Cara Upload ke Google Drive
1. Ekspor video dalam format `.mp4` (durasi 2–3 menit).
2. Unggah ke Google Drive, klik kanan → **Share** → ubah akses menjadi **Anyone with the link (Viewer)**.
3. Tempelkan tautan tersebut pada kolom **Demonstrasi Aplikasi** di `README.md` dan formulir pengumpulan Hackathon.
