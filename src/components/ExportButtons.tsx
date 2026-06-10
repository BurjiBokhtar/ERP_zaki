"use client";

export default function ExportButtons({ onPdf, onExcel, label }: { onPdf?: () => void; onExcel?: () => void; label?: string }) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      {label && <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600, marginRight: 2 }}>{label}</span>}
      {onPdf && (
        <button onClick={onPdf} className="exp-btn exp-btn-pdf" type="button">
          <span>📄</span><span>PDF</span>
        </button>
      )}
      {onExcel && (
        <button onClick={onExcel} className="exp-btn exp-btn-xlsx" type="button">
          <span>📊</span><span>Excel</span>
        </button>
      )}
      <style jsx>{`
        .exp-btn {
          display: flex; align-items: center; gap: 6px;
          padding: 8px 14px; border-radius: 12px; border: 1px solid #e2e8f0;
          background: #fff; font-size: 11.5px; font-weight: 600; color: #475569;
          font-family: inherit; cursor: pointer; transition: transform .15s, box-shadow .15s, color .15s, border-color .15s;
        }
        .exp-btn-pdf:hover { border-color: #fecaca; color: #dc2626; background: #fef2f2; transform: translateY(-1px); box-shadow: 0 4px 12px rgba(220,38,38,.12); }
        .exp-btn-xlsx:hover { border-color: #bbf7d0; color: #16a34a; background: #f0fdf4; transform: translateY(-1px); box-shadow: 0 4px 12px rgba(22,163,74,.12); }
      `}</style>
    </div>
  );
}
