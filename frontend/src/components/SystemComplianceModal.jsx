import React, { useEffect, useRef } from "react";

export default function SystemComplianceModal({
  open,
  onClose,
  mockMode,
  updatedAt,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="system-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="fixed inset-0 z-50 m-auto w-[calc(100%-2rem)] max-w-xl rounded-[16px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] p-0 overflow-hidden backdrop:bg-black/50"
    >
      <div>
        <div className="h-14 px-5 border-b border-[var(--line)] flex items-center justify-between">
          <h2 id="system-modal-title" className="text-base font-bold">
            Status Sistem, Keamanan &amp; Lisensi SwaraBumi
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-2 min-w-[36px] min-h-[36px] rounded-[10px] hover:bg-[var(--canvas)] text-[var(--muted)] hover:text-[var(--ink)]"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs leading-relaxed">
          <div className="rounded-[10px] border border-[var(--line)] overflow-hidden">
            <table className="w-full text-left border-collapse">
              <tbody className="divide-y divide-[var(--line)]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold text-[var(--muted)] w-1/3 bg-[var(--canvas)]">
                    Backend Proxy
                  </th>
                  <td className="py-2.5 px-3">
                    Kredensial MAGMA (App ID, Secret Key, Token) hanya disimpan
                    di backend FastAPI melalui <code>.env.example</code>.
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 px-3 font-semibold text-[var(--muted)] bg-[var(--canvas)]">
                    Kebijakan Cache
                  </th>
                  <td className="py-2.5 px-3">
                    Cache TTL 5 menit tanpa polling di bawah 3 detik. Mode saat
                    ini:{" "}
                    <strong>{mockMode ? "Data contoh (mock)" : "MAGMA API"}</strong>
                    {updatedAt ? ` (${updatedAt})` : ""}.
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 px-3 font-semibold text-[var(--muted)] bg-[var(--canvas)]">
                    Kepatuhan Peta
                  </th>
                  <td className="py-2.5 px-3">
                    5 layer resmi PVMBG (<code>pmbgi:*</code>) ditampilkan apa
                    adanya melalui proxy WMS tanpa pemodelan ulang.
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 px-3 font-semibold text-[var(--muted)] bg-[var(--canvas)]">
                    Diskusi Komunitas
                  </th>
                  <td className="py-2.5 px-3">
                    Pesan teks lokal di perangkat (<code>localStorage</code>),
                    tanpa unggah berkas, dan terpisah dari data resmi PVMBG.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-sm font-bold">Komponen Open Source</h3>
            <p className="text-[var(--muted)]">
              Frontend: React 18 (MIT), Vite (MIT), Tailwind CSS (MIT), dan
              Apache ECharts (Apache-2.0).
            </p>
            <p className="text-[var(--muted)]">
              Peta &amp; tipografi: Leaflet, leaflet.heat (BSD-2-Clause),
              OpenStreetMap (ODbL), FastAPI (MIT), dan SIL OFL 1.1.
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--line)] text-[var(--muted)]">
            Sumber data kebencanaan:{" "}
            <strong className="text-[var(--ink)]">MAGMA Indonesia, PVMBG</strong>.
            SwaraBumi bukan merupakan kanal peringatan resmi PVMBG.
          </div>
        </div>
      </div>
    </dialog>
  );
}
