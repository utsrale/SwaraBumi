# Kontrak API Internal Pola Gunung

Dokumen ini menjadi kesepakatan format JSON antara **Backend (Orang 1)**, **Statistika (Orang 2 & 3)**, dan **Frontend (Orang 4)**.

## 1. `GET /api/volcanoes`
Mengembalikan status resmi gunung api dari MAGMA tanpa mengubah atau menafsirkan ulang status.

```json
{
  "source": "MAGMA Indonesia, PVMBG",
  "updated_at": "2026-12-09T12:00:00+00:00",
  "is_stale": false,
  "disclaimer": "Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG.",
  "data": [
    {
      "id": "merapi",
      "name": "Merapi",
      "level": 3,
      "status_label": "Level III (Siaga)",
      "lat": -7.5407,
      "lon": 110.4457,
      "reported_at": "2026-12-09T12:00:00+07:00"
    }
  ]
}
```

## 2. `GET /api/volcanoes/{volcano_id}/analytics`
Mengembalikan status resmi + ringkasan warga + hasil analisis statistik deskriptif (`sample_size`, `confidence_interval`, dan `stats_disclaimer`).

## 3. `GET /api/hazards/density`
Mengembalikan titik kepadatan gempa bumi dan gerakan tanah untuk peta Leaflet.

```json
{
  "source": "MAGMA Indonesia, PVMBG",
  "updated_at": "2026-12-09T12:00:00+00:00",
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
