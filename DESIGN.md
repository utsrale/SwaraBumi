# DESIGN.md: SwaraBumi (Pola Gunung UI Lengkap + Chat)

<!-- ryux-context:start -->
- **Product**: SwaraBumi: Aplikasi warga pantauan 4 bencana geologi (Gunung api, Gempa bumi, Tsunami, Gerakan tanah) berbasis data MAGMA Indonesia, PVMBG, dilengkapi Diskusi Komunitas lokal
- **Market**: Indonesia (id-ID)
- **Audience**: Masyarakat umum di wilayah rawan bencana geologi, relawan, serta BPBD setempat
- **UI direction**: Citizen-First Warm Stone Mobile Bundle (menyamakan tampilan dan isi `Pola Gunung — UI lengkap.html` ditambah tab Diskusi Komunitas lokal)
- **Dial**: ENERGY 2 / RHYTHM 3 / MOTION 1
- **Motion direction**: Tenang dan terukur (transisi 150ms/250ms, tanpa animasi berulang)
- **Voice and tone**: Tenang, sederhana, ramah masyarakat umum, dan jujur mengenai sumber resmi serta batas data
- **Product docs paths**: ../Konsep Pola Gunung.pdf, README.md, docs/API_CONTRACT.md, ../Pola Gunung — UI lengkap.html
- **Business rules (Decided)**:
  - Setiap tampilan wajib mencantumkan sumber "MAGMA Indonesia, PVMBG", waktu pembaruan terakhir, dan keterangan "Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG."
  - Status resmi MAGMA (Level I-IV, parameter gempa, status tsunami, rekomendasi gerakan tanah) ditampilkan apa adanya tanpa ditafsirkan ulang.
  - Gambaran pola historis diterjemahkan ke bahasa sehari-hari masyarakat umum dengan keterangan bahwa hal tersebut bukan prakiraan atau status resmi PVMBG.
  - Data kedaluwarsa (`is_stale = true`) wajib menampilkan peringatan data lama dan tombol "Perbarui sekarang".
  - Peta potensi/kerentanan resmi (5 layer WMS `pmbgi:*`) ditampilkan apa adanya tanpa pemodelan ulang.
  - Diskusi komunitas disimpan secara lokal (teks saja, tanpa unggah berkas) dengan banner "Laporan Komunitas | Bukan Data Resmi PVMBG".
  - Tanpa logo PVMBG, Badan Geologi, atau Kementerian ESDM.
<!-- ryux-context:end -->

## Design Contract (UI Finish Gate)

- **User + job:** Warga memeriksa kejadian geologi terkini di Indonesia maupun radius sekitar lokasi GPS mereka, melihat detail masing-masing bencana, mengecek posisi terhadap zona KRB resmi di peta, membaca panduan siaga langkah demi langkah, dan berdiskusi di kanal komunitas wilayah.
- **First-read object:** Header `#C2410C` + Pusat Peringatan Dini -> Strip Peringatan Dini aktif (bila ada bahaya di radius GPS / simulasi) -> judul `Kejadian terkini`, sakelar `Nasional | Sekitar saya`, 5 filter bencana (`Semua | Gunung api | Gempa bumi | Tsunami | Gerakan tanah`), daftar status & kejadian terbaru di kiri, serta ringkasan posisi + pintas Peta KRB dan ringkasan 4 bahaya di kanan.
- **Primary action:** Mengetuk kejadian untuk membuka detail lengkap, memfilter jenis bencana, mengecek posisi GPS di tab `Peta` lebar penuh (5 layer WMS PVMBG), atau membuka `Panduan` / `Diskusi`.
- **Density:** Tata letak editorial datar tanpa kartu melayang maupun bayangan (`shadow: none`), dipisahkan dengan garis tipis `1px` (`--line`) di atas kanvas batu hangat `#F5F4F1` dengan kontras teks `#1F2328` / `#5B6270` dan minimum ukuran teks `12px`.
- **Hierarchy:** Header merek & Pusat Peringatan Dini -> Strip Peringatan Dini aktif -> Judul & pembaruan -> Sakelar cakupan (`Nasional / Sekitar saya`) -> Daftar kejadian & filter (kiri) + Posisi Anda, pintas Peta KRB, Ringkasan 4 bahaya & Legenda (kanan) -> Tab Peta lebar penuh (5 layer WMS + Lokasi saya & Legenda 2 kolom) -> Navigasi (`Beranda | Peta | Diskusi | Panduan | Menu`).
- **Interaction model:** Tata letak responsif adaptif hingga `1200px` dengan navigasi atas bergaris bawah pada tablet/desktop (`>= 768px`), navigasi bawah pada ponsel (`< 768px`), linimasa kronologis bergaris vertikal 4 bahaya pada Beranda, tab Peta lebar penuh, serta subhalaman detail dengan tombol kembali.
- **Responsive priority:** Tampilan 100% pas tanpa geser mendatar pada ponsel (`390px`), tablet (`768px`), maupun desktop (`1280px`), seluruh tombol sentuh >= 44px.
- **Forbidden defaults:** Tanpa *em dash*, tanpa *join* titik tengah, tanpa teks `< 12px`, tanpa jargon statistik mentah untuk warga.

## Visual and motion language

```yaml
direction:
  id: pola-gunung-warm-stone
  name: Citizen-First Warm Stone Mobile Bundle
  status: chosen
  philosophy: Mengikuti persis komposisi kartu hangat, ikon bencana berwarna khas, dan bahasa warga dari Pola Gunung UI lengkap ditambah fitur chat komunitas.
  type:
    families:
      primary: Plus Jakarta Sans
    sizes_px: { caption: 12, body: 14, body_lg: 16, heading: 18, subheading: 20, title: 24, hero_metric: 48 }
  colour:
    modes: [Light, Dark]
    light:
      page: "#FFFFFF"
      backdrop: "#FFFFFF"
      surface: "#FFFFFF"
      section: "#F8FAFC"
      ink: "#0F172A"
      muted: "#475569"
      accent: "#0F172A"
      accent_hover: "#1E293B"
      accent_soft: "#F1F5F9"
      border: "#E2E8F0"
      border_strong: "#CBD5E1"
      info_bg: "#F8FAFC"
      info_border: "#E2E8F0"
      info_ink: "#334155"
      info_accent: "#0F172A"
    dark:
      page: "#000000"
      backdrop: "#000000"
      section: "#141418"
      surface: "#09090B"
      ink: "#FAFAFA"
      muted: "#A1A1AA"
      accent: "#FAFAFA"
      accent_hover: "#E4E4E7"
      accent_soft: "#1E1E24"
      border: "#26262C"
      border_strong: "#3F3F46"
      info_bg: "#09090B"
      info_border: "#26262C"
      info_ink: "#D4D4D8"
      info_accent: "#FAFAFA"
    semantic:
      normal: "#64748B"
      waspada: "#D97706"
      waspada_ink: "#FFFFFF"
      siaga: "#EA580C"
      awas: "#DC2626"
      alert_awas_bg: "#FEF2F2"
      alert_siaga_bg: "#FFF7ED"
      alert_waspada_bg: "#FFFBEB"
      tsunami_ink: "#0F766E"
      normal_dark: "#71717A"
      waspada_dark: "#F59E0B"
      siaga_dark: "#F97316"
      awas_dark: "#EF4444"
      alert_awas_bg_dark: "#2A0E12"
      alert_siaga_bg_dark: "#271509"
      alert_waspada_bg_dark: "#261E0A"
      tsunami_ink_dark: "#2DD4BF"
      tsunami_hero_dark: "#0D9488"
      cvd_waspada: "#0072B2"
      cvd_siaga: "#E69F00"
      cvd_awas: "#D55E00"
  shape:
    radius: [10, 16, 20]
  depth:
    shadow: none
  motion:
    durations: [150, 250]
```
