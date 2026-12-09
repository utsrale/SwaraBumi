import React from "react";

export default function ComplianceBanner({ source, updatedAt, isStale, disclaimer }) {
  return (
    <aside className="compliance-banner" aria-label="Informasi Kepatuhan Sumber Data">
      <div>
        <strong>Sumber:</strong> {source || "MAGMA Indonesia, PVMBG"} |{" "}
        <strong>Diperbarui:</strong> {updatedAt || "-"}
      </div>
      <div>{disclaimer || "Aplikasi ini bukan merupakan kanal peringatan resmi PVMBG."}</div>
      {isStale && (
        <div className="compliance-stale">
          Peringatan: Data cache telah melewati batas kesegaran dan tidak ditampilkan sebagai data terkini.
        </div>
      )}
    </aside>
  );
}
