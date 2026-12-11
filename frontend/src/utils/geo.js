export const PRESET_CITIES = [
  { id: "surakarta", label: "Surakarta, Jawa Tengah", lat: -7.5755, lng: 110.8243 },
  { id: "sleman", label: "Sleman, DI Yogyakarta", lat: -7.716, lng: 110.355 },
  { id: "lumajang", label: "Lumajang, Jawa Timur", lat: -8.1335, lng: 113.2248 },
  { id: "florestimur", label: "Flores Timur, NTT", lat: -8.342, lng: 122.982 },
  { id: "larantuka", label: "Larantuka, NTT", lat: -8.3436, lng: 122.9828 },
  { id: "cianjur", label: "Cianjur, Jawa Barat", lat: -6.8207, lng: 107.1425 },
  { id: "padang", label: "Padang, Sumatera Barat", lat: -0.9471, lng: 100.4172 },
  { id: "palu", label: "Palu, Sulawesi Tengah", lat: -0.8917, lng: 119.8707 },
];

export const DEFAULT_USER_LOCATION = PRESET_CITIES[1];

export function haversineKm(lat1, lon1, lat2, lon2) {
  if (
    typeof lat1 !== "number" ||
    typeof lon1 !== "number" ||
    typeof lat2 !== "number" ||
    typeof lon2 !== "number" ||
    Number.isNaN(lat1) ||
    Number.isNaN(lon1) ||
    Number.isNaN(lat2) ||
    Number.isNaN(lon2)
  ) {
    return null;
  }
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDecimalId(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value));
}

export function formatWibTimestamp(isoString) {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  try {
    const formatted = new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
      hour12: false,
    }).format(date);
    return `${formatted} WIB`;
  } catch {
    return isoString;
  }
}

export function formatWibTimeOnly(isoString) {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";
  try {
    const formatted = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
      hour12: false,
    }).format(date);
    return `${formatted} WIB`;
  } catch {
    return "-";
  }
}
