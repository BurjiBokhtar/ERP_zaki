export interface PdfColumn {
  label: string;
  align?: "left" | "right" | "center";
}

export interface PdfSummaryItem {
  label: string;
  value: string;
  color?: string;
}

export interface PdfReportData {
  title: string;
  subtitle?: string;
  columns: (string | PdfColumn)[];
  rows: (string | number)[][];
  summary?: PdfSummaryItem[];
  landscape?: boolean;
}

export function exportToPDF(data: PdfReportData): void {
  const { title, subtitle = "", columns, rows, summary = [], landscape = true } = data;

  const cols: PdfColumn[] = columns.map(c => typeof c === "string" ? { label: c } : c);

  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:0;";
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) { document.body.removeChild(iframe); return; }

  const thead = cols.map(c => `<th style="text-align:${c.align ?? "left"}">${c.label}</th>`).join("");
  const tbody = rows.length
    ? rows.map(r => `<tr>${r.map((cell, i) => `<td style="text-align:${cols[i]?.align ?? "left"}">${cell ?? ""}</td>`).join("")}</tr>`).join("")
    : `<tr><td colspan="${cols.length}" style="text-align:center;color:#94a3b8">Маълумот нест</td></tr>`;

  const summaryHtml = summary.length
    ? `<div class="sum">${summary.map(s => `<span>${s.label}: <b style="color:${s.color ?? "#1a1a1a"}">${s.value}</b></span>`).join("")}</div>`
    : "";

  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><style>
    @page{size:A4 ${landscape ? "landscape" : "portrait"};margin:10mm}
    body{font-family:Arial,sans-serif;font-size:11px;color:#1a1a1a}
    h1{font-size:16px;margin:0 0 4px}
    p{font-size:11px;color:#64748b;margin:0 0 14px}
    table{width:100%;border-collapse:collapse}
    th,td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left}
    th{background:#f1f5f9;font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:#64748b}
    .sum{margin-top:14px;display:flex;gap:24px;font-size:12px}
    .sum b{font-size:14px}
  </style></head><body>
    <h1>${title}</h1>
    ${subtitle ? `<p>${subtitle}</p>` : ""}
    <table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>
    ${summaryHtml}
  </body></html>`);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.print();
    setTimeout(() => document.body.removeChild(iframe), 2000);
  }, 400);
}
