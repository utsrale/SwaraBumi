import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  ChevronDown,
  CloudRain,
  FlaskConical,
  Home,
  Map as MapIcon,
  Menu,
  MessageSquare,
  ShieldCheck,
  Sun,
} from "lucide-react";
import LocationSearchBox from "./LocationSearchBox.jsx";
import { t } from "../utils/i18n.js";

const NAV_ITEMS = [
  { id: "beranda", labelKey: "nav_beranda" },
  { id: "peta", labelKey: "nav_peta" },
  { id: "lab", labelKey: "nav_lab" },
  { id: "diskusi", labelKey: "nav_diskusi" },
  { id: "panduan", labelKey: "nav_panduan" },
  { id: "menu", labelKey: "nav_menu" },
];

const NAV_ICONS = {
  beranda: Home,
  peta: MapIcon,
  lab: FlaskConical,
  diskusi: MessageSquare,
  panduan: ShieldCheck,
  menu: Menu,
};

function NavIcon({ id }) {
  const Icon = NAV_ICONS[id] || Menu;
  return <Icon size={20} strokeWidth={1.85} aria-hidden="true" />;
}

export default function AppShell({
  activeTab,
  onSelectTab,
  onOpenNotifikasi,
  activeWarningCount = 0,
  earlyWarningBanner = null,
  showBrandHeader = true,
  fullBleed = false,
  lang = "id",
  weatherPill = null,
  onChangeLocation,
  onUseGps,
  locationStatus,
  locationError = "",
  children,
}) {
  const [locPopoverOpen, setLocPopoverOpen] = useState(false);
  const popoverRef = useRef(null);

  useEffect(() => {
    if (locationStatus === "granted" && locPopoverOpen) {
      setLocPopoverOpen(false);
    }
  }, [locationStatus]);

  useEffect(() => {
    if (!locPopoverOpen) return undefined;
    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setLocPopoverOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setLocPopoverOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [locPopoverOpen]);

  const isRainy = Boolean(weatherPill?.isRainy);

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex flex-col">
      {/* Sticky Top Header */}
      <header
        className={`sticky top-0 z-[500] bg-[var(--surface)] border-b border-[var(--line)] shrink-0 ${
          showBrandHeader ? "block" : "hidden md:block"
        }`}
      >
        <div
          className={`${
            fullBleed ? "w-full" : "max-w-[1200px]"
          } mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3`}
        >
          <button
            type="button"
            onClick={() => onSelectTab("beranda")}
            className="flex items-center gap-2.5 text-left min-h-[40px] shrink-0"
          >
            <img
              src="/logo-swarabumi.png"
              alt="Logo SwaraBumi"
              className="w-8 h-8 rounded-full object-contain shrink-0 dark:invert"
            />
            <span className="text-lg font-extrabold tracking-tight text-[var(--ink)]">
              SwaraBumi
            </span>
          </button>

          {/* Tablet / Desktop Horizontal Navigation */}
          <nav
            aria-label="Navigasi desktop"
            className="hidden md:flex items-center h-full gap-5"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`h-full px-1 text-sm border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? "border-[var(--accent)] font-bold text-[var(--ink)]"
                      : "border-transparent font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {t(lang, item.labelKey)}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Live Weather/Location Pill + Notification Bell */}
          <div className="flex items-center gap-2 shrink-0">
            {weatherPill && onChangeLocation && (
              <div className="relative" ref={popoverRef}>
                <button
                  type="button"
                  onClick={() => setLocPopoverOpen((v) => !v)}
                  aria-expanded={locPopoverOpen}
                  aria-label="Ubah lokasi atau cari kecamatan dan kota"
                  className="min-h-[38px] px-3 rounded-full border border-[var(--line-strong)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink)] flex items-center gap-1.5 max-w-[180px] sm:max-w-[260px] transition-colors"
                >
                  {isRainy ? (
                    <CloudRain
                      size={15}
                      className="text-[var(--accent)] shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Sun
                      size={15}
                      className="text-[var(--status-2)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {weatherPill.tempC != null && (
                    <span className="tabular-nums shrink-0">
                      {Math.round(weatherPill.tempC)}°C
                    </span>
                  )}
                  <span className="text-[var(--muted)] truncate hidden sm:inline">
                    {weatherPill.cityShort}
                  </span>
                  <span className="text-[var(--muted)] truncate sm:hidden">
                    {weatherPill.cityShort}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`text-[var(--muted)] shrink-0 transition-transform ${
                      locPopoverOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {locPopoverOpen && (
                  <div className="absolute right-0 top-[calc(100%+8px)] w-[300px] sm:w-[340px] rounded-[16px] border border-[var(--line)] bg-[var(--surface)] shadow-lg p-3 z-[600] space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-xs font-extrabold text-[var(--ink)]">
                        Cari Lokasi di Indonesia
                      </span>
                      {weatherPill.rainLabel && (
                        <span className="text-[11px] font-semibold text-[var(--muted)]">
                          {weatherPill.rainLabel}
                        </span>
                      )}
                    </div>
                    <LocationSearchBox
                      autoFocus
                      alwaysShowList
                      compact
                      onUseGps={() => {
                        onUseGps?.();
                      }}
                      locationStatus={locationStatus}
                      locationError={locationError}
                      onSelectLocation={(loc) => {
                        onChangeLocation(loc);
                        setLocPopoverOpen(false);
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenNotifikasi}
              aria-label={
                activeWarningCount > 0
                  ? `${t(lang, "menu_warnings")}, ${activeWarningCount}`
                  : t(lang, "menu_warnings")
              }
              className="relative w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center hover:border-[var(--accent)] shrink-0"
            >
              <Bell size={20} strokeWidth={1.85} aria-hidden="true" />
              {activeWarningCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--status-4)] text-white text-xs font-extrabold flex items-center justify-center leading-none tabular-nums">
                  {activeWarningCount > 9 ? "9+" : activeWarningCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {earlyWarningBanner}

      <main
        className={
          fullBleed
            ? "flex-1 w-full flex flex-col"
            : "flex-1 w-full max-w-[1200px] mx-auto flex flex-col"
        }
      >
        {children}
      </main>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav
        aria-label="Navigasi utama"
        className="md:hidden sticky bottom-0 z-[500] mt-auto bg-[var(--surface)] border-t border-[var(--line)] flex px-2 pt-1.5 pb-3 shrink-0"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-xs ${
                active
                  ? "text-[var(--accent)] font-bold"
                  : "text-[var(--muted)] font-medium"
              }`}
            >
              <NavIcon id={item.id} />
              <span>{t(lang, item.labelKey)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
