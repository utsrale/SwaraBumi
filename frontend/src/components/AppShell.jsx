import React from "react";
import {
  Bell,
  FlaskConical,
  Home,
  Map as MapIcon,
  Menu,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "beranda", label: "Beranda" },
  { id: "peta", label: "Peta" },
  { id: "lab", label: "Lab Spasial" },
  { id: "diskusi", label: "Diskusi" },
  { id: "panduan", label: "Panduan" },
  { id: "menu", label: "Menu" },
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
  children,
}) {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex flex-col">
      {/* Sticky Top Header: always visible on md+ (desktop/tablet), or on mobile Beranda */}
      <header
        className={`sticky top-0 z-40 bg-[var(--surface)] border-b border-[var(--line)] shrink-0 ${
          showBrandHeader ? "block" : "hidden md:block"
        }`}
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectTab("beranda")}
            className="flex items-center gap-2.5 text-left min-h-[40px]"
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
            className="hidden md:flex items-center h-full gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`h-full px-1 text-sm border-b-2 transition-colors ${
                    active
                      ? "border-[var(--accent)] font-bold text-[var(--ink)]"
                      : "border-transparent font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onOpenNotifikasi}
            aria-label={
              activeWarningCount > 0
                ? `Pusat Peringatan Dini, ${activeWarningCount} peringatan aktif`
                : "Pusat Peringatan Dini"
            }
            className="relative w-10 h-10 rounded-full border border-[var(--line)] text-[var(--ink)] flex items-center justify-center hover:border-[var(--line-strong)] shrink-0"
          >
            <Bell size={20} strokeWidth={1.85} aria-hidden="true" />
            {activeWarningCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--status-4)] text-white text-xs font-extrabold flex items-center justify-center leading-none tabular-nums">
                {activeWarningCount > 9 ? "9+" : activeWarningCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {earlyWarningBanner}

      <main className="flex-1 w-full max-w-[1200px] mx-auto flex flex-col">
        {children}
      </main>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav
        aria-label="Navigasi utama"
        className="md:hidden sticky bottom-0 z-40 mt-auto bg-[var(--surface)] border-t border-[var(--line)] flex px-2 pt-1.5 pb-3 shrink-0"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex-1 min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-xs ${
                active
                  ? "font-bold text-[var(--accent)]"
                  : "font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <NavIcon id={item.id} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
