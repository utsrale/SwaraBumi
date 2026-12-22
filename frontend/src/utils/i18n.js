export const TRANSLATIONS = {
  id: {
    // Navigation
    nav_beranda: "Beranda",
    nav_peta: "Peta",
    nav_lab: "Analisis",
    nav_diskusi: "Diskusi",
    nav_panduan: "Panduan",
    nav_menu: "Menu",

    // Beranda
    scope_national: "Nasional",
    scope_nearby: "Sekitar saya",
    hero_btn_guide: "Lihat panduan siaga",
    hero_btn_wa: "Bagikan ke WhatsApp",
    hero_steps_title: "Langkah siaga hari ini",
    hero_emergency_label: "Nomor darurat:",
    card_condition: "Kondisi lokasi Anda",
    card_quake: "Gempa dan tsunami",
    card_weather: "Cuaca dan longsor",
    card_volcano: "Gunung terdekat",
    card_air_quality: "Kualitas udara & abu",
    card_river_flood: "Debit sungai & banjir",
    terrain_elevation: "Elevasi",
    terrain_slope: "Kemiringan lereng",
    timeline_title: "Linimasa kejadian",
    sidebar_nearby: "Pantauan terdekat",
    sidebar_open_map: "Cek posisi di Peta KRB",
    sidebar_open_analysis: "Lihat Analisis Lengkap",
    status_calm: "Kondisi tenang",
    status_mild: "Waspada ringan",
    status_high: "Waspada tinggi",
    status_alert: "Siaga",
    status_checking: "Sedang memeriksa",
    tsunami_safe: "Aman tsunami",
    rain_heavy: "Hujan tinggi",
    rain_moderate: "Hujan sedang",
    rain_light: "Hujan ringan",

    // Peta HUD
    map_search_placeholder: "Cari desa, kecamatan, kota di peta...",
    map_info_legend: "Info & Legenda",
    map_inspect_title: "Cek Titik Ini",
    map_inspect_hint:
      "Klik titik mana saja di peta untuk memeriksa zona KRB PVMBG, gunung terdekat, curah hujan, dan kondisi risiko di lokasi tersebut.",
    map_set_primary: "Jadikan lokasi utama",
    map_primary_saved: "Dijadikan lokasi utama",
    map_chip_quakes: "Gempa Live",
    map_chip_lisa: "Hotspot LISA",
    map_chip_radar: "Radar Hujan",

    // Analisis
    analysis_citizen_title: "Analisis Kondisi & Sekitar Anda",
    analysis_citizen_sub:
      "Ringkasan risiko wilayah, prakiraan curah hujan 14 hari, daerah paling sering gempa, dan gempa tidak biasa dalam bahasa sehari-hari.",
    analysis_analyst_title: "Lab Spasial & Skor Risiko Multi-Bahaya",
    analysis_analyst_sub:
      "Pipeline GIS (CRS QC, Spatial Weights, Global Moran's I, LISA Hotspot, Gutenberg-Richter) & Machine Learning lokal (Isolation Forest & Explainable Risk Scorer).",
    mode_citizen: "Mode Warga (Ringkas)",
    mode_analyst: "Mode Analis (Teknis)",
    analysis_sec1_rain: "Riwayat & Prakiraan Curah Hujan 14 Hari",
    analysis_sec2_map: "Peta Wilayah Paling Sering Gempa (30 Hari Terakhir)",
    analysis_sec3_anomalies: "Gempa Tidak Biasa Bulan Ini",

    // Menu
    menu_title: "Menu",
    menu_version_line: "SwaraBumi versi 2.0.0",
    menu_settings: "Pengaturan",
    menu_about: "Tentang aplikasi",
    menu_language: "Bahasa",
    menu_language_sub: "Bahasa dan tampilan",
    menu_theme: "Tampilan",
    menu_theme_light: "Terang",
    menu_theme_dark: "Gelap OLED",
    menu_cvd: "Ramah buta warna (CVD)",
    menu_cvd_on: "Aktif",
    menu_cvd_off: "Nonaktif",
    menu_warnings: "Notifikasi & Alarm",
    menu_radius: "Radius sekitar saya",
    menu_radius_short: "Sekitar saya",
    menu_radius_custom: "Atur jarak bebas (10 - 500 km)",
    menu_radius_note:
      "Radius hanya menyaring daftar kejadian di Sekitar saya. Dampak bencana dapat menjangkau lebih jauh.",
    menu_version: "Versi",
    menu_sources: "Sumber data & arsitektur",
    menu_api_docs: "Dokumentasi API (Swagger)",
    menu_repo_license: "Repositori & lisensi open source",
    menu_back: "Kembali ke Menu",

    // Notifikasi & Alarm
    notif_title: "Notifikasi & Alarm",
    notif_subtitle: "Atur pemberitahuan dan suara alarm untuk",
    notif_channel_section: "Saluran notifikasi & suara",
    notif_browser_title: "Notifikasi perangkat (Browser)",
    notif_browser_enable: "Aktifkan",
    notif_browser_on: "Aktif",
    notif_browser_denied:
      "Diblokir oleh browser. Izinkan notifikasi di pengaturan situs.",
    notif_browser_unsupported: "Browser ini tidak mendukung notifikasi.",
    notif_browser_default:
      "Aktifkan agar pemberitahuan tetap muncul saat tab tidak dilihat.",
    notif_sound_title: "Suara alarm peringatan",
    notif_sound_desc: "Bunyikan nada singkat saat ada bahaya baru di radius Anda",
    notif_sound_test: "Tes suara",
    notif_sound_playing: "Memutar...",
    notif_sound_played:
      "Nada uji diputar. Pastikan volume perangkat dan tab browser aktif.",
    notif_sound_blocked:
      "Browser memblokir audio. Izinkan suara di pengaturan situs.",
    notif_triggers_section: "Pemicu alarm sekitar Anda",
    notif_quake_title: "Gempa bumi di radius saya",
    notif_quake_min_mag: "Batas magnitudo minimal",
    notif_tsunami_title: "Potensi tsunami (BMKG & USGS)",
    notif_tsunami_desc: "Aktif bila terdeteksi gempa berpotensi tsunami",
    notif_rain_title: "Hujan tinggi & pemicu longsor",
    notif_rain_desc: "Pemicu hidrometeorologi Open-Meteo di radius Anda",
    notif_volcano_title: "Gunung api terdekat (katalog referensi)",
    notif_volcano_desc: "Opsional; berbasis katalog referensi bukan live MAGMA v2",
    notif_disclaimer:
      "Alarm di aplikasi adalah alat bantu berbasis data terbuka, bukan sirine atau peringatan dini resmi BMKG, PVMBG, maupun BPBD.",
  },
  en: {
    // Navigation
    nav_beranda: "Home",
    nav_peta: "Map",
    nav_lab: "Analysis",
    nav_diskusi: "Community",
    nav_panduan: "Guide",
    nav_menu: "Menu",

    // Beranda
    scope_national: "National",
    scope_nearby: "Near me",
    hero_btn_guide: "View safety guide",
    hero_btn_wa: "Share to WhatsApp",
    hero_steps_title: "Today's safety steps",
    hero_emergency_label: "Emergency:",
    card_condition: "Local condition",
    card_quake: "Earthquake & tsunami",
    card_weather: "Rain & landslide",
    card_volcano: "Nearest volcano",
    card_air_quality: "Air quality & ash",
    card_river_flood: "River flow & flood",
    terrain_elevation: "Elevation",
    terrain_slope: "Terrain slope",
    timeline_title: "Event timeline",
    sidebar_nearby: "Nearest watch",
    sidebar_open_map: "Check KRB Hazard Map",
    sidebar_open_analysis: "Open Full Analysis",
    status_calm: "Calm",
    status_mild: "Mild watch",
    status_high: "High watch",
    status_alert: "Alert",
    status_checking: "Checking",
    tsunami_safe: "No tsunami warning",
    rain_heavy: "Heavy rain",
    rain_moderate: "Moderate rain",
    rain_light: "Light rain",

    // Peta HUD
    map_search_placeholder: "Search village, district, or city...",
    map_info_legend: "Info & Legend",
    map_inspect_title: "Inspect This Point",
    map_inspect_hint:
      "Click any point on the map to inspect PVMBG KRB hazard zones, nearest volcano, rainfall, and local risk.",
    map_set_primary: "Set as primary location",
    map_primary_saved: "Saved as primary location",
    map_chip_quakes: "Live Quakes",
    map_chip_lisa: "LISA Hotspots",
    map_chip_radar: "Rain Radar",

    // Analisis
    analysis_citizen_title: "Local Condition & Risk Analysis",
    analysis_citizen_sub:
      "Area risk summary, 14-day rainfall outlook, frequent earthquake zones, and unusual quakes in plain language.",
    analysis_analyst_title: "Spatial Lab & Multi-Hazard Risk Scorer",
    analysis_analyst_sub:
      "GIS pipeline (CRS QC, Spatial Weights, Global Moran's I, LISA Hotspots, Gutenberg-Richter) & local ML (Isolation Forest & Explainable Risk Scorer).",
    mode_citizen: "Citizen Mode (Simple)",
    mode_analyst: "Analyst Mode (Technical)",
    analysis_sec1_rain: "14-Day Rainfall History & Forecast",
    analysis_sec2_map: "Most Active Earthquake Areas (Last 30 Days)",
    analysis_sec3_anomalies: "Unusual Earthquakes This Month",

    // Menu
    menu_title: "Menu",
    menu_version_line: "SwaraBumi version 2.0.0",
    menu_settings: "Settings",
    menu_about: "About",
    menu_language: "Language",
    menu_language_sub: "Language and appearance",
    menu_theme: "Appearance",
    menu_theme_light: "Light",
    menu_theme_dark: "Dark",
    menu_cvd: "Colorblind-safe palette (CVD)",
    menu_cvd_on: "On",
    menu_cvd_off: "Off",
    menu_warnings: "Notifications & Alerts",
    menu_radius: "Nearby radius",
    menu_radius_short: "Nearby radius",
    menu_radius_custom: "Set custom distance (10 - 500 km)",
    menu_radius_note:
      "Radius only filters events in the Near me view. Real hazard impacts can reach farther.",
    menu_version: "Version",
    menu_sources: "Data sources & architecture",
    menu_api_docs: "API Documentation (Swagger)",
    menu_repo_license: "Repository & open source licenses",
    menu_back: "Back to Menu",

    // Notifications & Alerts
    notif_title: "Notifications & Alerts",
    notif_subtitle: "Configure browser notifications and alarm sounds for",
    notif_channel_section: "Notification & sound channels",
    notif_browser_title: "Browser notifications",
    notif_browser_enable: "Enable",
    notif_browser_on: "Active",
    notif_browser_denied:
      "Blocked by browser. Allow notifications in site settings.",
    notif_browser_unsupported: "This browser does not support notifications.",
    notif_browser_default:
      "Enable to receive alerts even when this tab is in the background.",
    notif_sound_title: "Alarm sound",
    notif_sound_desc: "Play a short alert tone when a new hazard enters your radius",
    notif_sound_test: "Test sound",
    notif_sound_playing: "Playing...",
    notif_sound_played:
      "Test tone played. Make sure device and browser tab sound is unmuted.",
    notif_sound_blocked:
      "Browser blocked audio. Allow sound in site settings.",
    notif_triggers_section: "Alert triggers near you",
    notif_quake_title: "Earthquakes within radius",
    notif_quake_min_mag: "Minimum magnitude threshold",
    notif_tsunami_title: "Tsunami warnings (BMKG & USGS)",
    notif_tsunami_desc: "Triggers if a tsunamigenic earthquake is detected",
    notif_rain_title: "Heavy rain & landslide trigger",
    notif_rain_desc: "Open-Meteo hydrometeorological trigger inside your radius",
    notif_volcano_title: "Nearest volcano (reference catalog)",
    notif_volcano_desc: "Optional; based on reference catalog, not live MAGMA v2",
    notif_disclaimer:
      "In-app alerts are open-data helpers, not official sirens or early warnings from BMKG, PVMBG, or BPBD.",
  },
};

export function t(lang, key) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.id;
  return dict[key] ?? TRANSLATIONS.id[key] ?? key;
}
