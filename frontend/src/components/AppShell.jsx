import React from "react";

const NAV_ITEMS = [
  { id: "beranda", label: "Beranda" },
  { id: "peta", label: "Peta" },
  { id: "diskusi", label: "Diskusi" },
  { id: "panduan", label: "Panduan" },
  { id: "menu", label: "Menu" },
];

function NavIcon({ id }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  if (id === "beranda") {
    return (
      <svg {...common}>
        <path d="M3 11.5 12 4l9 7.5" />
        <path d="M5.5 10v9.5h13V10" />
      </svg>
    );
  }
  if (id === "peta") {
    return (
      <svg {...common}>
        <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4z" />
        <path d="M9 4v14M15 6v14" />
      </svg>
    );
  }
  if (id === "diskusi") {
    return (
      <svg {...common}>
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    );
  }
  if (id === "panduan") {
    return (
      <svg {...common}>
        <path d="M12 3.5 5 6v5.5c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6l-7-2.5z" />
        <path d="m9 12 2.2 2.2L15.5 10" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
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
            <div className="w-8 h-8 rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center shrink-0">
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
                <path d="M3 19 9.5 8l3 4.5L15 9l6 10z" />
              </svg>
            </div>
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
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
              <path d="M10 21h4" />
            </svg>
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
