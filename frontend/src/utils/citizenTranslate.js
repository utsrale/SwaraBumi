export const SECTOR_LABELS_ID = {
  N: "Utara",
  NE: "Timur Laut",
  E: "Timur",
  SE: "Tenggara",
  S: "Selatan",
  SW: "Barat Daya",
  W: "Barat",
  NW: "Barat Laut",
};

/**
 * Translate raw historical Z-score into plain everyday Indonesian for citizens.
 */
export function describeActivityLevel(zScore) {
  if (typeof zScore !== "number" || Number.isNaN(zScore)) {
    return {
      label: "Data belum cukup",
      shortLabel: "Belum cukup",
      description:
        "Catatan harian belum cukup untuk dibandingkan dengan kebiasaan biasanya.",
      pinPercent: 50,
    };
  }

  const pinPercent = Math.max(6, Math.min(94, ((zScore + 2) / 5) * 100));

  if (zScore < 0.5) {
    return {
      label: "Seperti Biasanya",
      shortLabel: "Biasa",
      description:
        "Aktivitas kegempaan hari ini masih berada di kisaran wajar seperti hari-hari biasa gunung ini.",
      pinPercent,
    };
  }
  if (zScore < 1.5) {
    return {
      label: "Sedikit Lebih Ramai",
      shortLabel: "Agak Ramai",
      description:
        "Aktivitas hari ini sedikit lebih tinggi dibandingkan rata-rata harian biasanya.",
      pinPercent,
    };
  }
  if (zScore < 2.0) {
    return {
      label: "Lebih Tinggi dari Biasanya",
      shortLabel: "Lebih Ramai",
      description:
        "Aktivitas hari ini lebih ramai dibandingkan sebagian besar hari sebelumnya di gunung ini.",
      pinPercent,
    };
  }
  return {
    label: "Jauh Lebih Ramai dari Biasanya",
    shortLabel: "Sangat Ramai",
    description:
      "Aktivitas hari ini termasuk yang paling ramai dibandingkan catatan harian gunung ini.",
    pinPercent,
  };
}

/**
 * Return the dominant wind/ash direction from wind_rose sectors.
 */
export function getDominantWindDirection(windRose) {
  const sectors = windRose?.sectors;
  if (!sectors || typeof sectors !== "object") return null;

  let bestCode = null;
  let bestCount = 0;

  Object.entries(sectors).forEach(([code, rawCount]) => {
    const count = Number(rawCount || 0);
    if (count > bestCount && SECTOR_LABELS_ID[code]) {
      bestCode = code;
      bestCount = count;
    }
  });

  if (!bestCode) return null;
  return {
    code: bestCode,
    label: SECTOR_LABELS_ID[bestCode],
    count: bestCount,
  };
}

/**
 * Plain-language citizen guidance per official MAGMA status level (1-4).
 */
export function describeLevelGuidance(level) {
  const lv = Number(level);
  if (lv === 4) {
    return "Status Awas: patuhi perintah pengungsian dari BPBD dan PVMBG serta jauhi seluruh zona bahaya.";
  }
  if (lv === 3) {
    return "Status Siaga: siapkan tas siaga keluarga, pantau informasi BPBD setempat, dan jauhi radius bahaya resmi.";
  }
  if (lv === 2) {
    return "Status Waspada: tetap tenang, ikuti perkembangan resmi PVMBG, dan hindari aktivitas mendekati kawah.";
  }
  return "Status Normal: kondisi terpantau normal, tetap kenali jalur evakuasi di wilayah Anda.";
}
