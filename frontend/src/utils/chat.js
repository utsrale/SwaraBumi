export const CHAT_MAX_LENGTH = 280;
export const REPLY_MAX_LENGTH = 200;
export const CHAT_COOLDOWN_MS = 5000;

export const CHAT_CATEGORIES = [
  "Semua",
  "Hujan Abu",
  "Akses Jalan",
  "Posko & Logistik",
  "Tanya Jawab",
];

export const DISCUSSION_CHANNELS = [
  { id: "merapi", volcanoId: "MER", hazardType: "gunung_api", slug: "#merapi-diy-jateng", title: "Merapi (DIY & Jateng)" },
  { id: "lewotobi", volcanoId: "LEW", hazardType: "gunung_api", slug: "#lewotobi-florestimur", title: "Lewotobi (Flores Timur)" },
  { id: "semeru", volcanoId: "SMR", hazardType: "gunung_api", slug: "#semeru-lumajang", title: "Semeru (Lumajang)" },
  { id: "selatan-jawa", volcanoId: null, hazardType: "gempa_bumi", slug: "#selatan-jawa-gempa", title: "Gempa Selatan Jawa" },
  { id: "banjarnegara", volcanoId: null, hazardType: "gerakan_tanah", slug: "#banjarnegara-longsor", title: "Longsor Banjarnegara" },
];

export const DEFAULT_DISCUSSION_MESSAGES = {
  merapi: [
    {
      id: "sample-m1",
      sender: "Relawan Cangkringan",
      kecamatan: "Cangkringan",
      category: "Akses Jalan",
      time: "Contoh laporan",
      text: "Jalur evakuasi utama sektor selatan terpantau lancar dan tidak tertutup material.",
      confirms: 0,
      isSample: true,
    },
    {
      id: "sample-m2",
      sender: "Warga Pakem",
      kecamatan: "Pakem",
      category: "Hujan Abu",
      time: "Contoh laporan",
      text: "Wilayah Pakem cerah berawan, belum teramati hujan abu tipis sore ini.",
      confirms: 0,
      isSample: true,
    },
  ],
  lewotobi: [
    {
      id: "sample-l1",
      sender: "Relawan Wulanggitang",
      kecamatan: "Wulanggitang",
      category: "Hujan Abu",
      time: "Contoh laporan",
      text: "Abu vulkanik tipis teramati di jalan poros Boru. Pengendara motor diimbau memakai kacamata dan masker.",
      confirms: 0,
      isSample: true,
    },
  ],
  semeru: [
    {
      id: "sample-s1",
      sender: "Relawan Candipuro",
      kecamatan: "Candipuro",
      category: "Akses Jalan",
      time: "Contoh laporan",
      text: "Akses jembatan utama masih dapat dilalui normal; tetap pantau curah hujan di puncak.",
      confirms: 0,
      isSample: true,
    },
  ],
  "selatan-jawa": [
    {
      id: "sample-g1",
      sender: "Warga Pesisir",
      kecamatan: "Kroya",
      category: "Tanya Jawab",
      time: "Contoh laporan",
      text: "Guncangan terasa ringan beberapa detik, listrik dan jaringan seluler tetap normal.",
      confirms: 0,
      isSample: true,
    },
  ],
  banjarnegara: [
    {
      id: "sample-b1",
      sender: "Relawan Karangkobar",
      kecamatan: "Karangkobar",
      category: "Posko & Logistik",
      time: "Contoh laporan",
      text: "Saluran drainase lereng utara sudah dibersihkan warga menjelang hujan sore.",
      confirms: 0,
      isSample: true,
    },
  ],
};

export function validateChatMessage({ sender, kecamatan, category, text }) {
  const cleanSender = String(sender || "").trim();
  const cleanKecamatan = String(kecamatan || "").trim();
  const cleanCategory = String(category || "").trim();
  const cleanText = String(text || "").trim();

  if (cleanSender.length < 2) {
    return { valid: false, error: "Isi nama atau panggilan minimal 2 karakter." };
  }
  if (cleanSender.length > 48) {
    return { valid: false, error: "Nama maksimal 48 karakter." };
  }
  if (cleanKecamatan.length < 2) {
    return { valid: false, error: "Isi nama kecamatan atau desa minimal 2 karakter." };
  }
  if (!CHAT_CATEGORIES.includes(cleanCategory) || cleanCategory === "Semua") {
    return { valid: false, error: "Pilih kategori laporan yang valid." };
  }
  if (cleanText.length < 5) {
    return { valid: false, error: "Tulis laporan minimal 5 karakter agar jelas bagi warga lain." };
  }
  if (cleanText.length > CHAT_MAX_LENGTH) {
    return {
      valid: false,
      error: `Pesan melebihi batas ${CHAT_MAX_LENGTH} karakter.`,
    };
  }

  return {
    valid: true,
    error: "",
    payload: {
      sender: cleanSender,
      kecamatan: cleanKecamatan,
      category: cleanCategory,
      text: cleanText,
    },
  };
}

export function validateReplyMessage({ sender, text }) {
  const cleanSender = String(sender || "").trim();
  const cleanText = String(text || "").trim();

  if (cleanSender.length < 2) {
    return { valid: false, error: "Isi nama Anda minimal 2 karakter sebelum membalas." };
  }
  if (cleanSender.length > 48) {
    return { valid: false, error: "Nama maksimal 48 karakter." };
  }
  if (cleanText.length < 2) {
    return { valid: false, error: "Tulis balasan minimal 2 karakter." };
  }
  if (cleanText.length > REPLY_MAX_LENGTH) {
    return {
      valid: false,
      error: `Balasan melebihi batas ${REPLY_MAX_LENGTH} karakter.`,
    };
  }

  return {
    valid: true,
    error: "",
    payload: {
      sender: cleanSender,
      text: cleanText,
    },
  };
}
