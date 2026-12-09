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
npm audit
```

## 2. Log Hasil Pemeriksaan (Isi pada 13 Desember 2026)

- **Tanggal pemeriksaan:** *(belum dijalankan — isi setelah install dependensi)*
- **Hasil `pip-audit`:** *(tempel ringkasan output di sini)*
- **Hasil `npm audit`:** *(tempel ringkasan output di sini)*
- **Checklist Keamanan Tambahan:**
  - [ ] Tidak ada `Secret Key`, token, atau password di kode sumber maupun riwayat Git.
  - [ ] File `.env.example` tersedia dan `.env` tercantum di `.gitignore`.
  - [ ] Aplikasi demo berjalan menggunakan HTTPS.
  - [ ] Semua input API tervalidasi dan tidak ada fitur unggah berkas/admin tanpa autentikasi.
