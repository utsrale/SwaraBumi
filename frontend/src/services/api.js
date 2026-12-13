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
