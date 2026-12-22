const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

async function fetchJson(path, signal) {
  const url = API_BASE ? `${API_BASE}${path}` : path;
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat mengakses ${path}`);
  }
  return response.json();
}

export function getHealth(signal) {
  return fetchJson("/api/health", signal);
}

export function getVolcanoes(signal) {
  return fetchJson("/api/volcanoes", signal);
}

export function getVolcanoAnalytics(volcanoId, signal) {
  return fetchJson(`/api/volcanoes/${encodeURIComponent(volcanoId)}/analytics`, signal);
}

export function getHazardsDensity(signal) {
  return fetchJson("/api/hazards/density", signal);
}

export function getGeohazardsFeed(signal) {
  return fetchJson("/api/geohazards/feed", signal);
}

export function getWmsLayers(signal) {
  return fetchJson("/api/geohazard/wms-layers", signal);
}

export function getLocationAwareness(lat, lng, signal) {
  const params = new URLSearchParams({
    lat: String(Number(lat).toFixed(5)),
    lng: String(Number(lng).toFixed(5)),
  });
  return fetchJson(`/api/geohazard/my-location?${params.toString()}`, signal);
}

export const WMS_PROXY_URL = API_BASE
  ? `${API_BASE}/api/geohazard/wms`
  : "/api/geohazard/wms";

export function getWmsLegendUrl(layer) {
  const path = `/api/geohazard/wms-legend?layer=${encodeURIComponent(layer)}`;
  return API_BASE ? `${API_BASE}${path}` : path;
}

export function getSpatialLisa(params = {}, signal) {
  const qs = new URLSearchParams({
    days: String(params.days ?? 30),
    min_mag: String(params.minMag ?? 4.0),
    weight_type: String(params.weightType ?? "knn"),
    k: String(params.k ?? 6),
    distance_km: String(params.distanceKm ?? 350),
    grid_deg: String(params.gridDeg ?? 1.5),
  });
  return fetchJson(`/api/spatial/lisa?${qs.toString()}`, signal);
}

export function getSpatialSeismicity(params = {}, signal) {
  const qs = new URLSearchParams({
    days: String(params.days ?? 30),
    min_mag: String(params.minMag ?? 3.5),
  });
  return fetchJson(`/api/spatial/seismicity?${qs.toString()}`, signal);
}

export function getAiAnomalies(params = {}, signal) {
  const qs = new URLSearchParams({
    days: String(params.days ?? 30),
    min_mag: String(params.minMag ?? 3.5),
    contamination: String(params.contamination ?? 0.08),
  });
  return fetchJson(`/api/ai/anomalies?${qs.toString()}`, signal);
}

export function getAiRiskAssessment(lat, lng, signal) {
  const qs = new URLSearchParams({
    lat: String(Number(lat).toFixed(4)),
    lng: String(Number(lng).toFixed(4)),
  });
  return fetchJson(`/api/ai/risk-assessment?${qs.toString()}`, signal);
}

export function getRainRadar(signal) {
  return fetchJson("/api/weather/radar", signal);
}

export function getSpatialExportUrl(format = "geojson", days = 30, minMag = 4.0) {
  const qs = new URLSearchParams({
    format,
    days: String(days),
    min_mag: String(minMag),
  });
  const path = `/api/spatial/export?${qs.toString()}`;
  return API_BASE ? `${API_BASE}${path}` : path;
}

export async function searchIndonesiaPlaces(query, signal) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?` +
    new URLSearchParams({
      name: q,
      count: "6",
      language: "id",
      countryCode: "ID",
    }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) return [];
  const payload = await response.json();
  return (payload.results || []).map((item) => ({
    id: String(item.id),
    name: String(item.name || "").trim(),
    admin2: String(item.admin2 || "").trim(),
    admin1: String(item.admin1 || "").trim(),
    label: [item.name, item.admin1].filter(Boolean).join(", "),
    sublabel: [item.admin2, item.admin1].filter(Boolean).join(", "),
    lat: Number(item.latitude),
    lng: Number(item.longitude),
  }));
}
