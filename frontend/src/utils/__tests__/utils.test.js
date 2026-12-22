import { describe, expect, it, vi } from "vitest";
import { formatDecimalId, formatWibTimestamp, haversineKm } from "../geo.js";
import {
  CHAT_MAX_LENGTH,
  REPLY_MAX_LENGTH,
  validateChatMessage,
  validateReplyMessage,
} from "../chat.js";
import {
  loadSessionCache,
  loadStorage,
  loadTimedStorage,
  saveSessionCache,
  saveStorage,
  saveTimedStorage,
} from "../storage.js";
import {
  describeActivityLevel,
  describeLevelGuidance,
  getDominantWindDirection,
} from "../citizenTranslate.js";
import {
  SIMULATION_SCENARIOS,
  evaluateEarlyWarnings,
  getHazardAlertSummary,
  playAlertTone,
} from "../earlyWarning.js";
import { buildHazardTimeline, formatCleanLocation } from "../timeline.js";

describe("geo utilities", () => {
  it("computes realistic distance between Sleman and Merapi", () => {
    const dist = haversineKm(-7.716, 110.355, -7.5407, 110.4457);
    expect(dist).toBeGreaterThan(15);
    expect(dist).toBeLessThan(30);
  });

  it("returns null on invalid coordinates", () => {
    expect(haversineKm(null, 110, -7.5, 110.4)).toBeNull();
  });

  it("formats Indonesian decimals and WIB timestamp", () => {
    expect(formatDecimalId(1.84, 2)).toBe("1,84");
    expect(formatDecimalId(null)).toBe("-");
    expect(formatWibTimestamp("2026-12-11T05:00:00+00:00")).toContain("WIB");
  });
});

describe("chat validation", () => {
  it("accepts valid community message", () => {
    const res = validateChatMessage({
      sender: "Budi",
      kecamatan: "Pakem",
      category: "Hujan Abu",
      text: "Terpantau abu tipis di jalan utama.",
    });
    expect(res.valid).toBe(true);
    expect(res.payload.sender).toBe("Budi");
  });

  it("rejects empty or oversized message", () => {
    expect(
      validateChatMessage({
        sender: "B",
        kecamatan: "Pakem",
        category: "Hujan Abu",
        text: "Tes",
      }).valid
    ).toBe(false);

    expect(
      validateChatMessage({
        sender: "Budi",
        kecamatan: "Pakem",
        category: "Hujan Abu",
        text: "a".repeat(CHAT_MAX_LENGTH + 1),
      }).valid
    ).toBe(false);
  });
});

describe("storage helper", () => {
  it("saves and loads JSON safely", () => {
    expect(saveStorage("swarabumi_test_key", { ok: true })).toBe(true);
    expect(loadStorage("swarabumi_test_key", { ok: false })).toEqual({ ok: true });
  });
});

describe("citizen translation helpers", () => {
  it("translates z-score thresholds into plain Indonesian", () => {
    expect(describeActivityLevel(null).label).toBe("Data belum cukup");
    expect(describeActivityLevel(0.1).label).toBe("Seperti Biasanya");
    expect(describeActivityLevel(1.0).label).toBe("Sedikit Lebih Ramai");
    expect(describeActivityLevel(1.8).label).toBe("Lebih Tinggi dari Biasanya");
    expect(describeActivityLevel(2.7).label).toBe("Jauh Lebih Ramai dari Biasanya");
  });

  it("extracts dominant wind direction in Indonesian", () => {
    expect(getDominantWindDirection(null)).toBeNull();
    expect(
      getDominantWindDirection({ sectors: { N: 1, E: 5, SW: 2 } })
    ).toEqual({ code: "E", label: "Timur", count: 5 });
  });

  it("returns plain guidance per MAGMA level", () => {
    expect(describeLevelGuidance(3)).toContain("Status Siaga");
    expect(describeLevelGuidance(4)).toContain("Status Awas");
  });
});

describe("early warning engine", () => {
  const sampleVolcanoes = [
    {
      id: "LEW",
      name: "Lewotobi Laki-laki",
      level: 4,
      lat: -8.541,
      lon: 122.775,
      region: "Nusa Tenggara Timur",
    },
    {
      id: "MER",
      name: "Merapi",
      level: 3,
      lat: -7.5407,
      lon: 110.4457,
      region: "DIY & Jawa Tengah",
    },
  ];
  const sampleGeohazards = {
    earthquakes: [
      {
        id: "eq-1",
        magnitude: 5.2,
        lat: -7.9,
        lon: 110.4,
        location: "Bantul",
        depth_km: 14,
        tsunami_status: "Tidak berpotensi tsunami",
      },
    ],
    tsunami: { status: "Tidak ada peringatan tsunami" },
    landslides: [],
  };
  const yogyakarta = { lat: -7.7956, lng: 110.3695 };

  it("includes Level IV volcano globally and Level III/quake within radius", () => {
    const warnings = evaluateEarlyWarnings({
      volcanoes: sampleVolcanoes,
      geohazards: sampleGeohazards,
      userLocation: yogyakarta,
      radiusKm: 100,
    });
    const ids = warnings.map((w) => w.id);
    expect(ids).toContain("volcano-LEW-lv4");
    expect(ids).toContain("volcano-MER-lv3");
    expect(ids).toContain("quake-eq-1");
  });

  it("prepends active simulation scenario and summarizes 4 hazards", () => {
    const sim = SIMULATION_SCENARIOS[1];
    const warnings = evaluateEarlyWarnings({
      volcanoes: [],
      geohazards: sampleGeohazards,
      userLocation: yogyakarta,
      radiusKm: 50,
      simulatedAlert: sim,
    });
    expect(warnings[0].id).toBe(sim.id);

    const summary = getHazardAlertSummary({
      volcanoes: sampleVolcanoes,
      geohazards: sampleGeohazards,
      userLocation: yogyakarta,
      radiusKm: 100,
      simulatedAlert: sim,
    });
    expect(summary).toHaveLength(4);
    expect(summary.find((item) => item.id === "tsunami")?.status).toBe("awas");
  });
});

describe("hazard timeline builder", () => {
  const sampleVolcanoes = [
    {
      id: "LEW",
      name: "Lewotobi Laki-laki",
      region: "NTT",
      level: 4,
      status_label: "Level IV (Awas)",
      occurred_at: "2026-12-11T11:30:00+07:00",
    },
    {
      id: "KRA",
      name: "Anak Krakatau",
      region: "Lampung",
      level: 2,
      status_label: "Level II (Waspada)",
      occurred_at: "2026-12-10T18:20:00+07:00",
    },
    {
      id: "DIE",
      name: "Dieng",
      region: "Jawa Tengah",
      level: 1,
      status_label: "Level I (Normal)",
      occurred_at: "2026-12-11T12:00:00+07:00",
    },
  ];
  const sampleEarthquakes = [
    {
      id: "EQ-1",
      location: "Samudra Hindia selatan",
      magnitude: 5.1,
      depth_km: 10,
      mmi: "II-III MMI",
      tsunami_status: "Tidak berpotensi tsunami",
      occurred_at: "2026-12-11T11:48:00+07:00",
    },
    {
      id: "EQ-4",
      location: "Garut selatan",
      magnitude: 3.4,
      depth_km: 18,
      mmi: "II MMI",
      tsunami_status: "Tidak berpotensi tsunami",
      occurred_at: "2026-12-10T21:15:00+07:00",
    },
  ];

  it("groups only active events chronologically into Hari ini and Kemarin", () => {
    const groups = buildHazardTimeline({
      volcanoes: sampleVolcanoes,
      earthquakes: sampleEarthquakes,
      tsunami: {
        active_warnings: 0,
        status_label: "Tidak ada peringatan tsunami aktif",
        occurred_at: "2026-12-11T09:00:00+07:00",
      },
      landslides: [],
      hazardFilter: "semua",
    });

    const allIds = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(allIds).not.toContain("gunung-DIE");
    expect(allIds).not.toContain("tsunami-status");
    expect(groups.map((g) => g.dateGroup)).toEqual(["Hari ini", "Kemarin"]);
    expect(groups[0].items[0].id).toBe("gempa-EQ-1");
    expect(groups[0].items[0].timeLabel).toBe("11:48");
    expect(groups[0].items[0].prominent).toBe(true);
    expect(groups[1].items[0].id).toBe("gempa-EQ-4");
    expect(groups[1].items[0].prominent).toBe(false);
  });

  it("filters timeline by hazard type", () => {
    const groups = buildHazardTimeline({
      volcanoes: sampleVolcanoes,
      earthquakes: sampleEarthquakes,
      hazardFilter: "gunung_api",
    });
    const allIds = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(allIds).toEqual(["gunung-LEW", "gunung-KRA"]);
  });

  it("uses short Indonesian dates for date-only MAGMA volcano records without --:-- and sorts by severity", () => {
    const dateOnlyVolcanoes = [
      {
        id: "AWU",
        name: "Awu",
        region: "Sulawesi Utara",
        level: 3,
        status_label: "Level III (Siaga)",
        reported_at: "2026-12-13",
      },
      {
        id: "KRA",
        name: "Anak Krakatau",
        region: "Lampung",
        level: 2,
        status_label: "Level II (Waspada)",
        reported_at: "2026-12-12",
      },
      {
        id: "MER",
        name: "Merapi",
        region: "DI Yogyakarta",
        level: 3,
        status_label: "Level III (Siaga)",
        reported_at: "2026-12-12",
      },
      {
        id: "TAM",
        name: "Tambora",
        region: "NTB",
        level: 2,
        status_label: "Level II (Waspada)",
        reported_at: "2026-07-03",
      },
    ];

    const groups = buildHazardTimeline({
      volcanoes: dateOnlyVolcanoes,
      earthquakes: [
        {
          id: "EQ-LIVE",
          location: "Pesisir Selatan",
          magnitude: 4.5,
          depth_km: 15,
          tsunami_status: "Tidak berpotensi tsunami",
          occurred_at: "2026-12-13T14:20:00+07:00",
        },
      ],
    });

    expect(groups.map((g) => g.dateGroup)).toEqual(["Hari ini", "Kemarin", "3 Jul"]);
    expect(groups[0].items.map((i) => i.id)).toEqual(["gempa-EQ-LIVE", "gunung-AWU"]);
    expect(groups[0].items[0].timeLabel).toBe("14:20");
    expect(groups[0].items[1].timeLabel).toBe("13 Des");
    expect(groups[1].items.map((i) => i.id)).toEqual(["gunung-MER", "gunung-KRA"]);
    expect(groups[1].items[0].timeLabel).toBe("12 Des");
    expect(groups[2].items[0].timeLabel).toBe("3 Jul");
    const allTimeLabels = groups.flatMap((g) => g.items.map((i) => i.timeLabel));
    expect(allTimeLabels).not.toContain("--:--");
  });
  it("cleans USGS English & BMKG uppercase locations and hides technical noise", () => {
    expect(formatCleanLocation("146 km WSW of Ternate, Indonesia")).toBe(
      "146 km Barat Daya Ternate"
    );
    expect(formatCleanLocation("Banda Sea")).toBe("Laut Banda");
    expect(formatCleanLocation("201 km BaratDaya SERAMBAGIANTIMUR-MALUKU")).toBe(
      "201 km Barat Daya Seram Bagian Timur, Maluku"
    );
    expect(formatCleanLocation("Pusat gempa berada di laut 30 km timur Morowali")).toBe(
      "Laut 30 km timur Morowali"
    );

    const groups = buildHazardTimeline({
      earthquakes: [
        {
          id: "eq-clean",
          location: "146 km WSW of Ternate, Indonesia",
          magnitude: 4.9,
          depth_km: 35,
          mmi: "Data seismik global USGS",
          tsunami_status: "Tidak berpotensi tsunami",
          occurred_at: "2026-12-20T08:16:00+00:00",
        },
      ],
    });
    const item = groups[0].items[0];
    expect(item.badgeText).toBe("M 4,9");
    expect(item.displayTitle).toBe("146 km Barat Daya Ternate");
    expect(item.subtitle).not.toContain("Data seismik global USGS");
    expect(item.subtitle).toContain("Kedalaman 35 km");
  });
});

describe("multi-location watchlist warnings", () => {
  it("triggers warning when a saved family location is near a Level III volcano", () => {
    const warnings = evaluateEarlyWarnings({
      volcanoes: [
        {
          id: "SMR",
          name: "Semeru",
          level: 3,
          lat: -8.1077,
          lon: 112.9224,
          region: "Jawa Timur",
        },
      ],
      userLocation: { label: "Padang", lat: -0.9471, lng: 100.4172 },
      savedLocations: [
        { id: "loc-1", label: "Rumah Orang Tua (Lumajang)", lat: -8.1335, lng: 113.2248 },
      ],
      radiusKm: 50,
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0].matchedLocationLabel).toBe("Rumah Orang Tua (Lumajang)");
    expect(warnings[0].title).toContain("Rumah Orang Tua (Lumajang)");
  });

  it("uses active locationRisk hydromet/flood instead of distant hardcoded regions", () => {
    const warnings = evaluateEarlyWarnings({
      volcanoes: [],
      geohazards: {
        earthquakes: [],
        tsunami: { active_warnings: 0 },
        landslides: [
          {
            id: "GT-JATIM-1",
            title: "Pantauan Pemicu Hujan — Lereng Pronojiwo, Lumajang",
            location: "Lereng Pronojiwo, Lumajang",
            lat: -8.21,
            lon: 112.94,
            movement_type: "Indikator hidrometeorologi Open-Meteo (pemicu tinggi)",
          },
        ],
      },
      userLocation: { label: "Surakarta, Jawa Tengah", lat: -7.5666, lng: 110.8167 },
      savedLocations: [],
      radiusKm: 100,
      locationRisk: {
        weather: { past_7d_rain_mm: 135, forecast_3d_rain_mm: 40 },
        flood: {
          available: true,
          flood_level: "Tinggi",
          current_discharge_m3s: 24.5,
          forecast_7d_max_m3s: 60.2,
        },
      },
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0].title).toContain("Surakarta");
    expect(warnings[0].title).not.toContain("Lumajang");
    expect(warnings[0].distanceKm).toBeNull();
  });
});

describe("sessionStorage TTL cache", () => {
  it("returns cached data within TTL and evicts when expired", () => {
    const key = "swarabumi_test_session_cache";
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(1_000_000);

    expect(saveSessionCache(key, { count: 69 })).toBe(true);
    expect(loadSessionCache(key, 300_000)).toEqual({ count: 69 });

    nowSpy.mockReturnValue(1_000_000 + 300_001);
    expect(loadSessionCache(key, 300_000)).toBeNull();
    expect(window.sessionStorage.getItem(key)).toBeNull();

    nowSpy.mockRestore();
  });
});

describe("discussion reply validator", () => {
  it("validates short reply messages and rejects invalid inputs", () => {
    expect(
      validateReplyMessage({ sender: "Budi", text: "Jalur sudah aman dilalui." })
    ).toEqual({
      valid: true,
      error: "",
      payload: { sender: "Budi", text: "Jalur sudah aman dilalui." },
    });

    expect(validateReplyMessage({ sender: "B", text: "Oke" }).valid).toBe(false);
    expect(
      validateReplyMessage({
        sender: "Budi",
        text: "x".repeat(REPLY_MAX_LENGTH + 1),
      }).valid
    ).toBe(false);
  });
});

describe("localStorage timed cache", () => {
  it("hydrates within maxAgeMs and evicts after expiry", () => {
    const key = "swarabumi_test_timed_cache";
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(2_000_000);

    expect(saveTimedStorage(key, { volcanoCount: 69 })).toBe(true);
    nowSpy.mockReturnValue(2_000_000 + 120_000);
    const loaded = loadTimedStorage(key, 3_600_000);
    expect(loaded?.data).toEqual({ volcanoCount: 69 });
    expect(loaded?.ageMs).toBe(120_000);

    nowSpy.mockReturnValue(2_000_000 + 3_600_001);
    expect(loadTimedStorage(key, 3_600_000)).toBeNull();
    expect(window.localStorage.getItem(key)).toBeNull();

    nowSpy.mockRestore();
  });
});

describe("alert tone audio", () => {
  it("resumes suspended AudioContext and starts oscillators", async () => {
    const startSpy = vi.fn();
    const stopSpy = vi.fn();
    const resumeSpy = vi.fn(function () {
      this.state = "running";
      return Promise.resolve();
    });

    class MockAudioContext {
      constructor() {
        this.state = "suspended";
        this.currentTime = 0;
        this.destination = {};
      }
      resume = resumeSpy;
      createGain() {
        return {
          gain: {
            value: 1,
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
      createOscillator() {
        return {
          type: "sine",
          frequency: { value: 440 },
          connect: vi.fn(),
          start: startSpy,
          stop: stopSpy,
        };
      }
    }

    const prevAudioCtx = window.AudioContext;
    window.AudioContext = MockAudioContext;
    try {
      const ok = await playAlertTone("awas");
      expect(ok).toBe(true);
      expect(resumeSpy).toHaveBeenCalledTimes(1);
      expect(startSpy).toHaveBeenCalledTimes(6);
      expect(stopSpy).toHaveBeenCalledTimes(6);
    } finally {
      window.AudioContext = prevAudioCtx;
    }
  });
});
