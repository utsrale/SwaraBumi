const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

async function fetchJson(path) {
  const url = API_BASE ? `${API_BASE}${path}` : path;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat mengakses ${path}`);
  }
  return response.json();
}

export function getVolcanoes() {
  return fetchJson("/api/volcanoes");
}

export function getVolcanoAnalytics(volcanoId) {
  return fetchJson(`/api/volcanoes/${encodeURIComponent(volcanoId)}/analytics`);
}

export const WMS_PROXY_URL = API_BASE
  ? `${API_BASE}/api/geohazard/wms`
  : "/api/geohazard/wms";

export function getHazardsDensity() {
  return fetchJson("/api/hazards/density");
}

export function getWmsLayers() {
  return fetchJson("/api/geohazard/wms-layers");
}
