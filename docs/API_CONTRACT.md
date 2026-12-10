# Kontrak API Internal Pola Gunung

Dokumen ini menjadi kesepakatan format JSON antara **Backend (Orang 1)**, **Statistika (Orang 2 & 3)**, dan **Frontend (Orang 4)**, serta pemetaannya ke **MAGMA Open API v2**.

## Pemetaan Endpoint MAGMA Open API v2
* **Auth:** `POST /api/login/stakeholder?app_id=...&secret_key=...` (Bearer token di-cache di server, maks login 1x/jam)
* **Daftar & Status Gunung Api:** `GET /api/v2/volcano/list`
* **Runtun Waktu VAR & Status:** `GET /api/v2/volcano/var/filter?code=MER&start_date=...&end_date=...`
* **VONA & Mawar Angin:** `GET /api/v2/volcano/vona/filter?code=MER&start_date=...&end_date=...`
* **Gerakan Tanah & Gempa:** `GET /api/v2/ground-movement/filter` & `GET /api/v2/earthquake-tsunami/filter`
* **Geospatial Publik (tanpa token):** `GET /api/public/geohazard/my-location?lat=...&lng=...`

---

## 1. `GET /api/volcanoes`
Mengembalikan status resmi gunung api dari MAGMA (`ga_code` 3 huruf, mis. `MER`, `KRA`, `SMR`) tanpa mengubah atau menafsirkan ulang status.

```json
{
  "source": "MAGMA Indonesia, PVMBG",
  "updated_at": "2026-12-11T05:00:00+00:00",
  "is_stale": false,
  "disclaimer": "Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.",
  "data": [
    {
      "id": "MER",
      "name": "Merapi",
      "level": 3,
      "status_label": "Level III (Siaga)",
      "lat": -7.5407,
      "lon": 110.4457,
      "reported_at": "2026-12-11",
      "has_vona": false
    }
  ]
}
```

## 2. `GET /api/volcanoes/{volcano_id}/analytics`
Contoh: `GET /api/volcanoes/MER/analytics` atau `GET /api/volcanoes/KRA/analytics`.  
Mengembalikan status resmi + ringkasan warga + hasil analisis statistik deskriptif (`sample_size`, `confidence_interval`, dan `stats_disclaimer`).

## 3. `GET /api/hazards/density`
Mengembalikan titik kepadatan gempa bumi dan gerakan tanah untuk peta Leaflet.

```json
{
  "source": "MAGMA Indonesia, PVMBG",
  "updated_at": "2026-12-11T05:00:00+00:00",
  "is_stale": false,
  "official_disclaimer": "Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.",
  "stats_disclaimer": "Analisis statistik deskriptif, bukan prakiraan atau status resmi PVMBG.",
  "density": {
    "points": [[-7.82, 110.35, 1.0]],
    "confidence_interval": null,
    "sample_size": 1,
    "disclaimer": "Analisis statistik deskriptif, bukan prakiraan atau status resmi PVMBG."
  }
}
```

## 4. `GET /api/geohazard/my-location?lat=-7.542&lng=110.446`
Memproksi endpoint publik MAGMA Geospatial API untuk menampilkan informasi potensi bahaya geologi di koordinat tertentu, lengkap dengan atribusi resmi.
