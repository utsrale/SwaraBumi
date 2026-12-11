import React, { useMemo, useState } from "react";
import { formatDecimalId } from "../utils/geo.js";
import {
  SIMULATION_SCENARIOS,
  getHazardAlertSummary,
  playAlertTone,
} from "../utils/earlyWarning.js";

export default function NotifikasiView({
  volcanoes,
  geohazards,
  userLocation,
  radiusKm,
  alertPrefs,
  onChangeAlertPrefs,
  activeWarnings = [],
  simulatedAlert,
  onTriggerSimulation,
  onStopSimulation,
  onBack,
  onSelectVolcanoAndOpen,
  onOpenPetaFilter,
}) {
  const [notifPerm, setNotifPerm] = useState(() =>
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "unsupported"
  );

  const hazardSummary = useMemo(
    () =>
      getHazardAlertSummary({
        volcanoes,
        geohazards,
        userLocation,
        radiusKm,
        simulatedAlert,
      }),
    [volcanoes, geohazards, userLocation, radiusKm, simulatedAlert]
  );

  async function handleRequestBrowserNotif() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPerm("unsupported");
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotifPerm(result);
    } catch {
      setNotifPerm("denied");
    }
  }

  function togglePref(key) {
    onChangeAlertPrefs({
      ...alertPrefs,
      [key]: !alertPrefs[key],
    });
  }

  const latestEq = geohazards?.earthquakes?.[0];
  const topVolcano = volcanoes?.[0];

  return (
    <div className="pb-10 max-w-[900px] w-full mx-auto">
      <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-[var(--line)] flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center shrink-0 hover:border-[var(--line-strong)]"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">
            Pusat Peringatan Dini
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Pantauan aktif 4 bahaya geologi untuk {userLocation?.label || "lokasi Anda"} dalam radius {radiusKm} km
          </p>
        </div>
      </div>

      <div className="px-4 sm:px-6 divide-y divide-[var(--line)]">
        {/* 1. Ringkasan 4 Bahaya */}
        <section className="py-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--muted)]">
              Status 4 bahaya di sekitar Anda
            </h2>
            <span className="text-xs font-bold text-[var(--ink)] tabular-nums">
              {activeWarnings.length} aktif
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 border-y border-[var(--line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
            <div className="divide-y divide-[var(--line)]">
              {hazardSummary.slice(0, 2).map((item) => (
                <div
                  key={item.id}
                  className="py-3 sm:pr-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--ink)]">
                      {item.name}
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">
                      {item.label}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-[10px] text-xs font-bold ${
                      item.status === "awas"
                        ? "bg-[var(--status-4)] text-white"
                        : item.status === "siaga"
                          ? "bg-[var(--status-3)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-subtle)] text-[var(--muted)]"
                    }`}
                  >
                    {item.status === "awas"
                      ? "Awas"
                      : item.status === "siaga"
                        ? "Siaga"
                        : "Aman"}
                  </span>
                </div>
              ))}
            </div>

            <div className="divide-y divide-[var(--line)]">
              {hazardSummary.slice(2, 4).map((item) => (
                <div
                  key={item.id}
                  className="py-3 sm:pl-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--ink)]">
                      {item.name}
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">
                      {item.label}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-[10px] text-xs font-bold ${
                      item.status === "awas"
                        ? "bg-[var(--status-4)] text-white"
                        : item.status === "siaga"
                          ? "bg-[var(--status-3)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-subtle)] text-[var(--muted)]"
                    }`}
                  >
                    {item.status === "awas"
                      ? "Awas"
                      : item.status === "siaga"
                        ? "Siaga"
                        : "Aman"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. Notifikasi Browser & Alarm Suara */}
        <section className="py-5 space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--muted)]">
            Saluran peringatan & ambang batas
          </h2>

          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-sm">
            <div className="py-3 flex flex-wrap items-center justify-between gap-3 min-h-[48px]">
              <div>
                <div className="font-bold text-[var(--ink)]">
                  Notifikasi perangkat (Browser)
                </div>
                <div className="text-xs text-[var(--muted)]">
                  {notifPerm === "granted"
                    ? "Aktif. Peringatan baru akan muncul di layar perangkat Anda."
                    : notifPerm === "denied"
                      ? "Diblokir oleh browser. Izinkan notifikasi di pengaturan situs browser."
                      : notifPerm === "unsupported"
                        ? "Browser Anda tidak mendukung Web Notification API."
                        : "Belum aktif. Aktifkan agar peringatan muncul saat ada pembaruan."}
                </div>
              </div>
              {notifPerm === "default" && (
                <button
                  type="button"
                  onClick={handleRequestBrowserNotif}
                  className="px-3.5 py-2 min-h-[40px] rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] text-xs font-bold hover:bg-[var(--accent-hover)]"
                >
                  Aktifkan Notifikasi Browser
                </button>
              )}
              {notifPerm === "granted" && (
                <span className="text-xs font-bold text-[var(--tsunami-ink)]">
                  Aktif
                </span>
              )}
            </div>

            <div className="py-3 flex flex-wrap items-center justify-between gap-3 min-h-[48px]">
              <label className="flex items-center gap-3 flex-1 min-w-[200px]">
                <input
                  type="checkbox"
                  checked={Boolean(alertPrefs?.sound)}
                  onChange={() => togglePref("sound")}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>
                  <span className="block font-bold text-[var(--ink)]">
                    Suara alarm peringatan
                  </span>
                  <span className="block text-xs text-[var(--muted)]">
                    Bunyikan nada peringatan singkat saat ada bahaya baru
                  </span>
                </span>
              </label>
              <button
                type="button"
                onClick={() => playAlertTone("awas")}
                className="px-3 py-2 min-h-[38px] rounded-[10px] border border-[var(--line-strong)] text-xs font-bold text-[var(--ink)] hover:border-[var(--ink)]"
              >
                Tes suara
              </button>
            </div>

            <label className="py-3 flex items-center justify-between min-h-[48px]">
              <span>Gunung api Level II (Waspada) di radius saya</span>
              <input
                type="checkbox"
                checked={Boolean(alertPrefs?.lv2)}
                onChange={() => togglePref("lv2")}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            <label className="py-3 flex items-center justify-between min-h-[48px]">
              <span>Gunung api Level III (Siaga) di radius saya</span>
              <input
                type="checkbox"
                checked={Boolean(alertPrefs?.lv3)}
                onChange={() => togglePref("lv3")}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            <div className="py-3 flex items-center justify-between min-h-[48px]">
              <span>Gunung api Level IV (Awas) nasional</span>
              <span className="text-xs font-bold text-[var(--status-4)]">
                Selalu aktif
              </span>
            </div>
            <label className="py-3 flex items-center justify-between min-h-[48px]">
              <span>Gempa bumi M 5,0+ di radius saya</span>
              <input
                type="checkbox"
                checked={Boolean(alertPrefs?.quake)}
                onChange={() => togglePref("quake")}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            <label className="py-3 flex items-center justify-between min-h-[48px]">
              <span>Peringatan potensi Tsunami</span>
              <input
                type="checkbox"
                checked={Boolean(alertPrefs?.tsunami)}
                onChange={() => togglePref("tsunami")}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            <label className="py-3 flex items-center justify-between min-h-[48px]">
              <span>Potensi Gerakan Tanah menengah atau tinggi di radius saya</span>
              <input
                type="checkbox"
                checked={Boolean(alertPrefs?.landslide)}
                onChange={() => togglePref("landslide")}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
          </div>
        </section>

        {/* 3. Uji Simulasi Peringatan */}
        <section className="py-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--muted)]">
                Uji simulasi peringatan dini
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Coba tampilan strip darurat, suara alarm, dan notifikasi perangkat tanpa menunggu kejadian nyata.
              </p>
            </div>
            {simulatedAlert && (
              <button
                type="button"
                onClick={onStopSimulation}
                className="px-3 py-2 min-h-[38px] rounded-[10px] border border-[var(--status-4)] text-xs font-bold text-[var(--status-4)]"
              >
                Hentikan Simulasi
              </button>
            )}
          </div>

          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {SIMULATION_SCENARIOS.map((sc) => {
              const isActive = simulatedAlert?.id === sc.id;
              return (
                <div
                  key={sc.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-bold text-[var(--ink)]">
                      {sc.title}
                    </div>
                    <p className="text-xs text-[var(--muted)] leading-relaxed">
                      {sc.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      isActive ? onStopSimulation() : onTriggerSimulation(sc)
                    }
                    className={`shrink-0 px-3.5 py-2 min-h-[40px] rounded-[10px] text-xs font-bold ${
                      isActive
                        ? "border border-[var(--line-strong)] text-[var(--ink)]"
                        : "bg-[var(--ink)] text-[var(--surface)]"
                    }`}
                  >
                    {isActive ? "Simulasi Aktif (Matikan)" : "Jalankan Simulasi"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Riwayat / Peringatan Aktif & Terbaru */}
        <section className="py-5 space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--muted)]">
            Peringatan & kejadian terbaru
          </h2>

          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {activeWarnings.map((warn) => (
              <div
                key={warn.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-bold text-[var(--muted)]">
                    {warn.isSimulation ? "Simulasi Uji" : "Peringatan Aktif"} | {warn.reportedAt}
                  </div>
                  <div className="text-sm font-bold text-[var(--ink)]">
                    {warn.title}
                  </div>
                  <div className="text-xs text-[var(--muted)]">{warn.summary}</div>
                </div>
                {onOpenPetaFilter && warn.actionTarget?.filter && (
                  <button
                    type="button"
                    onClick={() => onOpenPetaFilter(warn.actionTarget.filter)}
                    className="shrink-0 px-3 py-2 min-h-[38px] rounded-[10px] border border-[var(--line-strong)] text-xs font-bold text-[var(--ink)]"
                  >
                    Buka peta
                  </button>
                )}
              </div>
            ))}

            {topVolcano && (
              <button
                type="button"
                onClick={() => onSelectVolcanoAndOpen(topVolcano.id)}
                className="w-full py-3 text-left space-y-0.5 hover:bg-[var(--surface-subtle)]/40 transition-colors"
              >
                <div className="text-xs text-[var(--muted)]">
                  Status resmi, {topVolcano.reported_at || "-"}
                </div>
                <div className="text-sm font-bold text-[var(--ink)]">
                  {topVolcano.name}: {topVolcano.status_label}
                </div>
                <div className="text-xs text-[var(--muted)]">
                  Sumber MAGMA Indonesia, PVMBG
                </div>
              </button>
            )}

            {latestEq && (
              <div className="py-3 space-y-0.5">
                <div className="text-xs text-[var(--muted)]">
                  Gempa bumi, {latestEq.reported_at}
                </div>
                <div className="text-sm font-bold text-[var(--ink)]">
                  M {formatDecimalId(latestEq.magnitude, 1)}, {latestEq.location}
                </div>
                <div className="text-xs text-[var(--muted)]">
                  {latestEq.tsunami_status}
                </div>
              </div>
            )}
          </div>
        </section>

        <p className="py-5 text-xs text-[var(--muted)] leading-relaxed">
          Pemberitahuan di aplikasi bisa terlambat atau tidak sampai. Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG, jadi tetap ikuti arahan BPBD setempat dan sirine resmi.
        </p>
      </div>
    </div>
  );
}
