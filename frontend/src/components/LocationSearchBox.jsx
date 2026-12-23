import React, { useEffect, useRef, useState } from "react";
import { Crosshair, MapPin, Search, X } from "lucide-react";
import { searchIndonesiaPlaces } from "../services/api.js";
import { PRESET_CITIES } from "../utils/geo.js";

export default function LocationSearchBox({
  onSelectLocation,
  onUseGps,
  locationStatus,
  locationError = "",
  placeholder = "Cari desa, kecamatan, kota...",
  autoFocus = false,
  alwaysShowList = false,
  compact = false,
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(alwaysShowList);
  const inputRef = useRef(null);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return undefined;
    }

    setSearching(true);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchIndonesiaPlaces(q, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            setResults(items);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const showDropdown = alwaysShowList || focused || query.trim().length > 0;
  const trimmed = query.trim();

  const pick = (loc) => {
    onSelectLocation?.(loc);
    setQuery("");
    setResults([]);
    if (!alwaysShowList) setFocused(false);
  };

  return (
    <div className="relative w-full">
      <div
        className={`flex items-center gap-2 rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] focus-within:border-[var(--accent)] px-3 ${
          compact ? "h-10" : "h-11"
        }`}
      >
        <Search size={16} className="text-[var(--muted)] shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQuery("");
              setResults([]);
              if (!alwaysShowList) setFocused(false);
            }
          }}
          placeholder={placeholder}
          aria-label="Cari lokasi di Indonesia"
          className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
            }}
            aria-label="Hapus pencarian"
            className="text-[var(--muted)] hover:text-[var(--ink)] p-1"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
        {onUseGps && (
          <button
            type="button"
            disabled={locationStatus === "detecting"}
            onClick={() => {
              onUseGps();
            }}
            aria-label="Gunakan lokasi GPS"
            title="Gunakan lokasi GPS"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold hover:opacity-90 disabled:opacity-60 shrink-0"
          >
            <Crosshair
              size={13}
              aria-hidden="true"
              className={locationStatus === "detecting" ? "animate-pulse" : ""}
            />
            <span className="hidden sm:inline">
              {locationStatus === "detecting" ? "Mencari..." : "GPS"}
            </span>
          </button>
        )}
      </div>

      {locationError && (
        <div
          role="status"
          className="mt-1.5 rounded-[10px] border border-[var(--status-2)] bg-[var(--gempa-bg)] px-3 py-2 text-[11px] leading-snug text-[var(--gempa-ink)]"
        >
          {locationError}
        </div>
      )}

      {showDropdown && (
        <div
          className={`${
            alwaysShowList
              ? "mt-2"
              : "absolute left-0 right-0 top-[calc(100%+6px)] z-[500] shadow-md"
          } rounded-[12px] border border-[var(--line)] bg-[var(--surface)] overflow-hidden max-h-[260px] overflow-y-auto`}
        >
          {trimmed.length >= 2 ? (
            searching ? (
              <div className="px-3 py-3 text-xs text-[var(--muted)]">
                Mencari "{trimmed}"...
              </div>
            ) : results.length === 0 ? (
              <div className="px-3 py-3 text-xs text-[var(--muted)]">
                Tidak ada wilayah ditemukan untuk "{trimmed}".
              </div>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {results.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() =>
                        pick({
                          id: `search-${item.id}`,
                          label: item.label,
                          lat: item.lat,
                          lng: item.lng,
                        })
                      }
                      className="w-full px-3 py-2.5 text-left hover:bg-[var(--surface-subtle)] flex items-start gap-2.5 transition-colors"
                    >
                      <MapPin
                        size={14}
                        className="text-[var(--accent)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-[var(--ink)] truncate">
                          {item.name}
                        </span>
                        <span className="block text-[11px] text-[var(--muted)] truncate">
                          {item.sublabel || "Indonesia"}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="p-2.5 space-y-1.5">
              <div className="px-1 text-[11px] font-bold text-[var(--muted)]">
                Kota cepat
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_CITIES.map((city) => (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => pick(city)}
                    className="px-2.5 py-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--ink)]"
                  >
                    {city.label.split(",")[0]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
