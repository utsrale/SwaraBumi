import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppShell from "./components/AppShell.jsx";
import EarlyWarningBanner from "./components/EarlyWarningBanner.jsx";
import { ErrorState, LoadingSkeleton } from "./components/StateViews.jsx";
import SystemComplianceModal from "./components/SystemComplianceModal.jsx";
import BerandaView from "./views/BerandaView.jsx";
import DiskusiView from "./views/DiskusiView.jsx";
import MenuView from "./views/MenuView.jsx";
import NotifikasiView from "./views/NotifikasiView.jsx";
import PanduanView from "./views/PanduanView.jsx";
import PetaView from "./views/PetaView.jsx";
import SpatialLabView from "./views/SpatialLabView.jsx";
import {
  getAiAnomalies,
  getAiRiskAssessment,
  getGeohazardsFeed,
  getHazardsDensity,
  getHealth,
  getLocationAwareness,
  getSpatialLisa,
  getVolcanoAnalytics,
  getVolcanoes,
  getWmsLayers,
} from "./services/api.js";
import { DEFAULT_USER_LOCATION, haversineKm } from "./utils/geo.js";
import {
  DEFAULT_ALERT_PREFS,
  evaluateEarlyWarnings,
  playAlertTone,
  sendBrowserNotification,
  unlockAlertAudio,
} from "./utils/earlyWarning.js";
import {
  loadStorage,
  loadTimedStorage,
  saveStorage,
  saveTimedStorage,
} from "./utils/storage.js";

const THEME_KEY = "swarabumi_theme_v2";
const LANG_KEY = "swarabumi_lang_v1";
const CVD_KEY = "swarabumi_cvd_v1";
const RADIUS_KEY = "swarabumi_radius_km_v1";
const ALERT_PREFS_KEY = "swarabumi_notif_prefs_v2";
const SAVED_LOCATIONS_KEY = "swarabumi_saved_locations_v1";
const MANUAL_LOCATION_KEY = "swarabumi_manual_location_v1";
const FEED_CACHE_KEY = "swarabumi_feed_cache_v1";
const FEED_CACHE_MAX_AGE_MS = 60 * 60 * 1000;
const FEED_REVALIDATE_AFTER_MS = 5 * 60 * 1000;

function formatTitleCaseId(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export default function App() {
  const [activeTab, setActiveTab] = useState("beranda");
  const [showNotifikasi, setShowNotifikasi] = useState(false);
  const [theme, setTheme] = useState(() => loadStorage(THEME_KEY, "light"));
  const [lang, setLang] = useState(() => loadStorage(LANG_KEY, "id"));
  const [cvdMode, setCvdMode] = useState(() => loadStorage(CVD_KEY, false));
  const [userLocation, setUserLocation] = useState(
    () => loadStorage(MANUAL_LOCATION_KEY, null) || DEFAULT_USER_LOCATION
  );
  const [locationStatus, setLocationStatus] = useState(() => {
    if (loadStorage(MANUAL_LOCATION_KEY, null)) return "manual";
    return typeof navigator !== "undefined" && "geolocation" in navigator
      ? "detecting"
      : "denied";
  });
  const [locationError, setLocationError] = useState("");
  const [locationRisk, setLocationRisk] = useState(null);
  const [spatialSummary, setSpatialSummary] = useState(null);
  const userPickedVolcanoRef = useRef(false);
  const gpsWatchIdRef = useRef(null);
  const gpsTimerRef = useRef(null);
  const [radiusKm, setRadiusKm] = useState(() => loadStorage(RADIUS_KEY, 100));
  const [savedLocations, setSavedLocations] = useState(() =>
    loadStorage(SAVED_LOCATIONS_KEY, [])
  );
  const [alertPrefs, setAlertPrefs] = useState(() =>
    loadStorage(ALERT_PREFS_KEY, { ...DEFAULT_ALERT_PREFS, volcano: false })
  );
  const [simulatedAlert, setSimulatedAlert] = useState(null);
  const [dismissedAlertIds, setDismissedAlertIds] = useState([]);
  const notifiedIdsRef = useRef(new Set());
  const [activeChannel, setActiveChannel] = useState("merapi");
  const [systemModalOpen, setSystemModalOpen] = useState(false);

  const [initialCacheEntry] = useState(() =>
    loadTimedStorage(FEED_CACHE_KEY, FEED_CACHE_MAX_AGE_MS)
  );
  const initialCache = initialCacheEntry?.data ?? null;
  const [health, setHealth] = useState(() => initialCache?.health ?? null);
  const [volcanoList, setVolcanoList] = useState(
    () => initialCache?.volcanoList ?? null
  );
  const [selectedId, setSelectedId] = useState("MER");
  const [analytics, setAnalytics] = useState(null);
  const [hazardsDensity, setHazardsDensity] = useState(
    () => initialCache?.hazardsDensity ?? null
  );
  const [geohazardsFeed, setGeohazardsFeed] = useState(
    () => initialCache?.geohazardsFeed ?? null
  );
  const [wmsLayers, setWmsLayers] = useState(
    () => initialCache?.wmsLayers ?? []
  );
  const [mapFilter, setMapFilter] = useState("semua");
  const [loading, setLoading] = useState(() => !initialCache?.volcanoList);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Sync light/dark and cvd classes on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.remove("dark");
      root.classList.add("light");
    }
    if (cvdMode) {
      root.classList.add("cvd");
    } else {
      root.classList.remove("cvd");
    }
    saveStorage(THEME_KEY, theme);
    saveStorage(CVD_KEY, cvdMode);
  }, [theme, cvdMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    saveStorage(LANG_KEY, lang);
  }, [lang]);

  // Unlock shared Web Audio context on the first user gesture
  useEffect(() => {
    const handleFirstGesture = () => unlockAlertAudio();
    window.addEventListener("pointerdown", handleFirstGesture, {
      once: true,
      passive: true,
    });
    window.addEventListener("keydown", handleFirstGesture, {
      once: true,
      passive: true,
    });
    return () => {
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
  }, []);

  // Initial load & timed cache revalidation
  useEffect(() => {
    const hasFreshCache =
      reloadTick === 0 &&
      Boolean(initialCacheEntry?.data?.volcanoList) &&
      initialCacheEntry.ageMs < FEED_REVALIDATE_AFTER_MS;
    if (hasFreshCache) {
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    if (!volcanoList) {
      setLoading(true);
    }

    // Warm backend token & primary volcano list first so cold-start serverless
    // instances do not fire 4 concurrent MAGMA logins at once.
    (async () => {
      try {
        const listResp = await getVolcanoes(controller.signal);
        const [healthResp, densityResp, feedResp, wmsResp] = await Promise.all([
          getHealth(controller.signal).catch(() => null),
          getHazardsDensity(controller.signal).catch(() => null),
          getGeohazardsFeed(controller.signal).catch(() => null),
          getWmsLayers(controller.signal).catch(() => ({ layers: [] })),
        ]);
        if (controller.signal.aborted) return;
        setHealth(healthResp);
        setVolcanoList(listResp);
        setHazardsDensity(densityResp);
        setGeohazardsFeed(feedResp);
        const nextWmsLayers = wmsResp?.layers || [];
        setWmsLayers(nextWmsLayers);
        saveTimedStorage(FEED_CACHE_KEY, {
          health: healthResp,
          volcanoList: listResp,
          hazardsDensity: densityResp,
          geohazardsFeed: feedResp,
          wmsLayers: nextWmsLayers,
        });
        setError("");
        if (listResp?.data?.length > 0) {
          const hasCurrent = listResp.data.some((v) => v.id === selectedId);
          if (!hasCurrent) setSelectedId(listResp.data[0].id);
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        setError(err.message || "Gagal mengambil data dari server backend.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [reloadTick]);

  // Load selected volcano history/pattern summary after volcanoList is ready
  useEffect(() => {
    if (!selectedId || !volcanoList) return undefined;
    const controller = new AbortController();
    getVolcanoAnalytics(selectedId, controller.signal)
      .then((resp) => {
        setAnalytics(resp);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setAnalytics(null);
      });
    return () => controller.abort();
  }, [selectedId, volcanoList, reloadTick]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const handleToggleCvd = useCallback(() => {
    setCvdMode((prev) => !prev);
  }, []);

  const handleChangeRadius = useCallback((nextRadius) => {
    const clamped = Math.max(10, Math.min(500, Math.round(Number(nextRadius) || 100)));
    setRadiusKm(clamped);
    saveStorage(RADIUS_KEY, clamped);
  }, []);

  const handleSelectVolcano = useCallback((id) => {
    userPickedVolcanoRef.current = true;
    setSelectedId(id);
  }, []);

  const clearGpsWatch = useCallback(() => {
    if (
      gpsWatchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    if (gpsTimerRef.current !== null) {
      clearTimeout(gpsTimerRef.current);
      gpsTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearGpsWatch();
  }, [clearGpsWatch]);

  const handleChangeLocation = useCallback(
    (loc) => {
      clearGpsWatch();
      setUserLocation(loc);
      saveStorage(MANUAL_LOCATION_KEY, loc);
      setLocationStatus("manual");
      setLocationError("");
    },
    [clearGpsWatch]
  );

  const handleUseGps = useCallback(
    ({ silent = false } = {}) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        if (!silent) {
          setLocationStatus("unsupported");
          setLocationError(
            "Browser ini tidak mendukung GPS. Pilih kecamatan atau kota secara manual."
          );
        }
        return;
      }
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        if (!silent) {
          setLocationStatus("unsupported");
          setLocationError(
            "GPS memerlukan koneksi HTTPS atau localhost. Pilih kecamatan atau kota secara manual."
          );
        }
        return;
      }

      clearGpsWatch();
      setLocationStatus("detecting");
      setLocationError("");

      let bestPos = null;
      let settled = false;

      const finalize = (pos, err) => {
        if (settled) return;
        settled = true;
        clearGpsWatch();

        if (pos) {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracyM =
            typeof pos.coords.accuracy === "number"
              ? Math.round(pos.coords.accuracy)
              : null;

          // Reject coarse ISP IP gateway guesses (> 3 km) so user's city is never overwritten
          if (accuracyM !== null && accuracyM > 3000) {
            setLocationStatus((prev) =>
              prev === "manual" ? "manual" : "coarse"
            );
            if (!silent) {
              setLocationError(
                `Lokasi browser di perangkat ini hanya perkiraan IP jaringan (±${(
                  accuracyM / 1000
                ).toFixed(
                  1
                )} km, bukan GPS akurat). Ketik kecamatan atau kota Anda di kolom pencarian agar tepat.`
              );
            }
            return;
          }

          saveStorage(MANUAL_LOCATION_KEY, null);
          userPickedVolcanoRef.current = false;
          setUserLocation({
            id: "gps",
            label: "Lokasi GPS Anda",
            lat,
            lng,
            accuracyM,
            gpsTimestamp: Date.now(),
          });
          setLocationStatus("granted");
          setLocationError("");

          // Reverse-label via PVMBG public my-location endpoint (non-blocking)
          getLocationAwareness(lat, lng)
            .then((resp) => {
              const d = resp?.data?.data || resp?.data;
              if (!d || typeof d !== "object") return;
              const kab = formatTitleCaseId(d.kab_kota || d.kabupaten);
              const prov = formatTitleCaseId(d.provinsi);
              const placeLabel = [kab, prov].filter(Boolean).join(", ");
              if (!placeLabel) return;
              setUserLocation((prev) =>
                prev.id === "gps" &&
                Math.abs(prev.lat - lat) < 0.001 &&
                Math.abs(prev.lng - lng) < 0.001
                  ? { ...prev, label: placeLabel }
                  : prev
              );
            })
            .catch(() => {
              // Keep baseLabel silently if reverse lookup fails
            });
          return;
        }

        if (silent) {
          setLocationStatus((prev) => (prev === "detecting" ? "manual" : prev));
          return;
        }

        const code = err?.code;
        let nextStatus = "denied";
        let message =
          "Gagal mendeteksi lokasi GPS. Pilih kecamatan atau kota secara manual.";
        if (code === 1) {
          nextStatus = "denied";
          message =
            "Izin GPS ditolak browser. Aktifkan izin lokasi di bilah alamat browser, atau cari kota manual.";
        } else if (code === 2) {
          nextStatus = "unavailable";
          message =
            "Sinyal lokasi perangkat tidak tersedia. Pastikan layanan lokasi (Windows/HP) aktif, atau cari kota manual.";
        } else if (code === 3) {
          nextStatus = "timeout";
          message =
            "Deteksi GPS melebihi batas waktu. Coba lagi di tempat terbuka atau cari kota manual.";
        }
        setLocationStatus((prev) => (prev === "manual" ? "manual" : nextStatus));
        setLocationError(message);
      };

      // Use watchPosition so mobile/Wi-Fi devices refine from coarse lock to accurate fix
      gpsWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          if (!bestPos || pos.coords.accuracy < bestPos.coords.accuracy) {
            bestPos = pos;
          }
          if (pos.coords.accuracy <= 100) {
            finalize(pos, null);
          }
        },
        (err) => {
          if (err?.code === 1) {
            finalize(null, err);
            return;
          }
          if (bestPos) {
            finalize(bestPos, null);
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );

      gpsTimerRef.current = setTimeout(() => {
        finalize(bestPos, bestPos ? null : { code: 3 });
      }, 6000);
    },
    [clearGpsWatch]
  );

  // Automatically request geolocation on initial load only if no manual city is saved
  useEffect(() => {
    if (loadStorage(MANUAL_LOCATION_KEY, null)) return;
    handleUseGps({ silent: true });
  }, [handleUseGps]);

  // Non-blocking AI risk assessment for Beranda Geo-Intelligence cards
  useEffect(() => {
    const controller = new AbortController();
    getAiRiskAssessment(userLocation.lat, userLocation.lng, controller.signal)
      .then((resp) => {
        if (!controller.signal.aborted) setLocationRisk(resp);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => controller.abort();
  }, [userLocation.lat, userLocation.lng, reloadTick]);

  // Non-blocking Spatial LISA & Isolation Forest summary for Beranda cards
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getSpatialLisa({ days: 30, minMag: 4.0 }, controller.signal).catch(() => null),
      getAiAnomalies({ days: 30, minMag: 3.5 }, controller.signal).catch(() => null),
    ]).then(([lisaRes, anomRes]) => {
      if (controller.signal.aborted) return;
      if (!lisaRes && !anomRes) return;
      const pattern = String(lisaRes?.global_moran?.pattern || "");
      const patternShort = pattern.includes("Clustered")
        ? "Terkelompok"
        : pattern.includes("Dispersed")
          ? "Tersebar"
          : pattern
            ? "Acak"
            : "-";
      setSpatialSummary({
        moranI: lisaRes?.global_moran?.I ?? null,
        pValue: lisaRes?.global_moran?.p_value ?? null,
        patternShort,
        hhCount: lisaRes?.summary_counts?.HH ?? 0,
        anomalyCount: anomRes?.anomaly_count ?? 0,
        sampleSize: anomRes?.sample_size ?? 0,
      });
    });
    return () => controller.abort();
  }, [reloadTick]);

  // Automatically select nearest volcano when GPS is granted
  useEffect(() => {
    if (
      locationStatus !== "granted" ||
      userPickedVolcanoRef.current ||
      !volcanoList?.data?.length
    ) {
      return;
    }
    let nearest = null;
    let minDist = Infinity;
    volcanoList.data.forEach((v) => {
      const dist = haversineKm(userLocation.lat, userLocation.lng, v.lat, v.lon);
      if (dist !== null && dist < minDist) {
        minDist = dist;
        nearest = v;
      }
    });
    if (nearest) {
      setSelectedId(nearest.id);
    }
  }, [userLocation, locationStatus, volcanoList]);

  const handleOpenPetaType = useCallback((hazardType = "semua") => {
    setMapFilter(hazardType);
    setShowNotifikasi(false);
    setActiveTab("peta");
  }, []);

  const handleOpenDiskusiFromMap = useCallback((volcanoId) => {
    const channelMap = { MER: "merapi", LEW: "lewotobi", SMR: "semeru" };
    if (channelMap[volcanoId]) setActiveChannel(channelMap[volcanoId]);
    setShowNotifikasi(false);
    setActiveTab("diskusi");
  }, []);

  const handleRefresh = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  // Periodic background refresh every 5 minutes for early warning polling
  useEffect(() => {
    const timer = setInterval(() => {
      setReloadTick((t) => t + 1);
    }, 300000);
    return () => clearInterval(timer);
  }, []);

  const handleChangeAlertPrefs = useCallback((nextPrefs) => {
    setAlertPrefs(nextPrefs);
    saveStorage(ALERT_PREFS_KEY, nextPrefs);
  }, []);

  const handleAddSavedLocation = useCallback(({ nickname, city }) => {
    if (!city) return;
    const shortCity = city.label.split(",")[0].trim();
    const cleanNick = String(nickname || "").trim();
    const label = cleanNick ? `${cleanNick} (${shortCity})` : city.label;
    const entry = {
      id: `loc-${Date.now()}`,
      label,
      lat: city.lat,
      lng: city.lng,
    };
    setSavedLocations((prev) => {
      const deduped = prev.filter(
        (item) =>
          item.label.toLowerCase() !== label.toLowerCase() &&
          (Math.abs(item.lat - city.lat) > 0.01 ||
            Math.abs(item.lng - city.lng) > 0.01)
      );
      const next = [entry, ...deduped].slice(0, 5);
      saveStorage(SAVED_LOCATIONS_KEY, next);
      return next;
    });
    setUserLocation(entry);
    setLocationStatus("manual");
  }, []);

  const handleRemoveSavedLocation = useCallback((id) => {
    setSavedLocations((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveStorage(SAVED_LOCATIONS_KEY, next);
      return next;
    });
  }, []);

  const activeWarnings = useMemo(
    () =>
      evaluateEarlyWarnings({
        volcanoes: volcanoList?.data || [],
        geohazards: geohazardsFeed?.data || null,
        userLocation,
        savedLocations: [],
        radiusKm,
        prefs: alertPrefs,
        simulatedAlert,
        locationRisk,
      }),
    [
      volcanoList,
      geohazardsFeed,
      userLocation,
      radiusKm,
      alertPrefs,
      simulatedAlert,
      locationRisk,
    ]
  );

  const visibleBannerAlert = useMemo(
    () =>
      activeWarnings.find((w) => !dismissedAlertIds.includes(w.id)) || null,
    [activeWarnings, dismissedAlertIds]
  );

  const handleTriggerSimulation = useCallback(
    (scenario) => {
      setDismissedAlertIds((prev) => prev.filter((id) => id !== scenario.id));
      setSimulatedAlert(scenario);
      if (alertPrefs?.sound) {
        playAlertTone(scenario.severity);
      }
      sendBrowserNotification(scenario);
    },
    [alertPrefs]
  );

  const handleStopSimulation = useCallback(() => {
    setSimulatedAlert(null);
  }, []);

  const handleBannerAction = useCallback(
    (alert) => {
      setShowNotifikasi(false);
      if (alert?.actionTarget?.volcanoId) {
        handleSelectVolcano(alert.actionTarget.volcanoId);
      }
      if (alert?.actionTarget?.tab === "peta") {
        setMapFilter(alert.actionTarget.filter || "semua");
        setActiveTab("peta");
        return;
      }
      if (alert?.actionTarget?.tab === "panduan") {
        setActiveTab("panduan");
        return;
      }
      setActiveTab("peta");
    },
    [handleSelectVolcano]
  );

  const handleDismissBanner = useCallback((alert) => {
    if (!alert) return;
    if (alert.isSimulation) {
      setSimulatedAlert(null);
      return;
    }
    setDismissedAlertIds((prev) =>
      prev.includes(alert.id) ? prev : [...prev, alert.id]
    );
  }, []);

  // Notify on newly detected real high-severity warnings after initial load
  useEffect(() => {
    if (!volcanoList?.data?.length) return;
    const realWarnings = activeWarnings.filter((w) => !w.isSimulation);
    if (notifiedIdsRef.current.size === 0) {
      realWarnings.forEach((w) => notifiedIdsRef.current.add(w.id));
      return;
    }
    const fresh = realWarnings.filter((w) => !notifiedIdsRef.current.has(w.id));
    if (fresh.length > 0) {
      fresh.forEach((w) => notifiedIdsRef.current.add(w.id));
      if (alertPrefs?.sound) {
        playAlertTone(fresh[0].severity);
      }
      sendBrowserNotification(fresh[0]);
    }
  }, [activeWarnings, volcanoList, alertPrefs]);

  const handleSelectNavTab = useCallback((tabId) => {
    setShowNotifikasi(false);
    setActiveTab(tabId);
  }, []);

  const updatedAt = volcanoList?.updated_at || analytics?.updated_at;
  const isStale = Boolean(volcanoList?.is_stale || analytics?.is_stale);
  const mockMode = Boolean(health?.mock_mode);

  const complianceProps = {
    source: volcanoList?.source,
    updatedAt,
    isStale,
    disclaimer: volcanoList?.disclaimer,
    mockMode,
    onRefresh: handleRefresh,
  };

  const weatherPill = useMemo(() => {
    const cityShort = (userLocation?.label || "Lokasi").split(",")[0].trim();
    const daily = locationRisk?.weather?.daily;
    const temps = daily?.temp_max_c || [];
    const precip = daily?.precipitation_mm || [];
    const todayIdx = temps.length >= 8 ? 7 : temps.length - 1;
    const tempVal = todayIdx >= 0 ? temps[todayIdx] : null;
    const rainToday = todayIdx >= 0 ? Number(precip[todayIdx] || 0) : 0;
    const forecast3 = Number(locationRisk?.weather?.forecast_3d_rain_mm || 0);
    const isRainy = rainToday >= 2 || forecast3 >= 20;
    const rainLabel =
      rainToday >= 15
        ? "Hujan lebat"
        : rainToday >= 2 || forecast3 >= 20
          ? "Berpotensi hujan"
          : "Cerah berawan";
    return {
      cityShort,
      tempC: typeof tempVal === "number" && Number.isFinite(tempVal) ? tempVal : null,
      isRainy,
      rainLabel,
    };
  }, [userLocation?.label, locationRisk?.weather]);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={handleSelectNavTab}
      onOpenNotifikasi={() => setShowNotifikasi(true)}
      activeWarningCount={activeWarnings.length}
      fullBleed={!showNotifikasi && activeTab === "peta"}
      lang={lang}
      weatherPill={weatherPill}
      onChangeLocation={handleChangeLocation}
      onUseGps={handleUseGps}
      locationStatus={locationStatus}
      locationError={locationError}
      earlyWarningBanner={
        !showNotifikasi && visibleBannerAlert ? (
          <EarlyWarningBanner
            alert={visibleBannerAlert}
            totalCount={activeWarnings.length}
            onAction={handleBannerAction}
            onOpenCenter={() => setShowNotifikasi(true)}
            onDismiss={handleDismissBanner}
          />
        ) : null
      }
      showBrandHeader={!showNotifikasi && activeTab === "beranda"}
    >
      {showNotifikasi ? (
        <NotifikasiView
          lang={lang}
          userLocation={userLocation}
          radiusKm={radiusKm}
          alertPrefs={alertPrefs}
          onChangeAlertPrefs={handleChangeAlertPrefs}
          onBack={() => setShowNotifikasi(false)}
        />
      ) : (
        <>
          {loading && !volcanoList && <LoadingSkeleton />}

          {!loading &&
            error &&
            !volcanoList &&
            activeTab !== "panduan" &&
            activeTab !== "diskusi" &&
            activeTab !== "lab" &&
            activeTab !== "menu" && (
              <ErrorState
                message={error}
                onRetry={handleRefresh}
                onOpenPanduan={() => setActiveTab("panduan")}
              />
            )}

          {error &&
            volcanoList &&
            (activeTab === "beranda" || activeTab === "peta") && (
              <div className="px-4 sm:px-6 pt-3">
                <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span>
                    Menampilkan data terakhir tersimpan — pembaruan server
                    sementara tertunda.
                  </span>
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="px-3 py-1 rounded-full border border-[var(--line-strong)] bg-[var(--surface)] font-bold text-[var(--ink)] hover:border-[var(--accent)]"
                  >
                    Coba lagi
                  </button>
                </div>
              </div>
            )}

          {(Boolean(volcanoList) || (!loading && !error)) &&
            activeTab === "beranda" && (
            <BerandaView
              volcanoes={volcanoList?.data || []}
              geohazards={geohazardsFeed?.data || null}
              selectedId={selectedId}
              onSelectVolcano={handleSelectVolcano}
              analytics={analytics}
              userLocation={userLocation}
              locationStatus={locationStatus}
              locationError={locationError}
              savedLocations={savedLocations}
              onChangeLocation={handleChangeLocation}
              onAddSavedLocation={handleAddSavedLocation}
              onRemoveSavedLocation={handleRemoveSavedLocation}
              onUseGps={handleUseGps}
              radiusKm={radiusKm}
              onChangeRadius={handleChangeRadius}
              theme={theme}
              complianceProps={complianceProps}
              onOpenPeta={handleOpenPetaType}
              onOpenPanduan={() => setActiveTab("panduan")}
              onOpenDiskusi={handleOpenDiskusiFromMap}
              onOpenLab={() => setActiveTab("lab")}
              locationRisk={locationRisk}
              spatialSummary={spatialSummary}
              lang={lang}
            />
          )}

          {(Boolean(volcanoList) || (!loading && !error)) &&
            activeTab === "peta" && (
            <PetaView
              volcanoes={volcanoList?.data || []}
              geohazards={geohazardsFeed?.data || null}
              selectedId={selectedId}
              onSelectVolcano={handleSelectVolcano}
              hazardsDensity={hazardsDensity}
              wmsLayers={wmsLayers}
              initialFilter={mapFilter}
              userLocation={userLocation}
              locationStatus={locationStatus}
              locationError={locationError}
              savedLocations={savedLocations}
              onChangeLocation={handleChangeLocation}
              onAddSavedLocation={handleAddSavedLocation}
              onRemoveSavedLocation={handleRemoveSavedLocation}
              onUseGps={handleUseGps}
              theme={theme}
              lang={lang}
              complianceProps={complianceProps}
            />
          )}

          {activeTab === "lab" && (
            <SpatialLabView
              userLocation={userLocation}
              locationStatus={locationStatus}
              locationError={locationError}
              onChangeLocation={handleChangeLocation}
              onUseGps={handleUseGps}
              theme={theme}
              cvdMode={cvdMode}
              lang={lang}
              complianceProps={complianceProps}
            />
          )}

          {activeTab === "diskusi" && (
            <DiskusiView
              activeChannel={activeChannel}
              onSelectChannel={setActiveChannel}
              volcanoes={volcanoList?.data || []}
              onOpenPeta={handleOpenPetaType}
            />
          )}

          {activeTab === "panduan" && (
            <PanduanView onOpenPeta={handleOpenPetaType} />
          )}

          {activeTab === "menu" && (
            <MenuView
              lang={lang}
              onChangeLang={setLang}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              cvdMode={cvdMode}
              onToggleCvd={handleToggleCvd}
              radiusKm={radiusKm}
              onChangeRadius={handleChangeRadius}
              userLocation={userLocation}
              locationStatus={locationStatus}
              locationError={locationError}
              savedLocations={savedLocations}
              onChangeLocation={handleChangeLocation}
              onAddSavedLocation={handleAddSavedLocation}
              onRemoveSavedLocation={handleRemoveSavedLocation}
              onUseGps={handleUseGps}
              onOpenNotifikasi={() => setShowNotifikasi(true)}
              onOpenSystemModal={() => setSystemModalOpen(true)}
            />
          )}
        </>
      )}

      <SystemComplianceModal
        open={systemModalOpen}
        onClose={() => setSystemModalOpen(false)}
        mockMode={mockMode}
        updatedAt={updatedAt}
      />
    </AppShell>
  );
}
