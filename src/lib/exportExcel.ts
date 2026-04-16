/**
 * Excel export using SheetJS (xlsx) library loaded from CDN
 * Falls back to CSV if SheetJS not available
 */

export interface SheetData {
  headers: string[];
  rows: (string | number)[][];
  sheetName?: string;
  colWidths?: number[];
}

// Phone number detection - don't treat as numeric
function isPhoneNumber(val: string): boolean {
  const digits = val.replace(/[\s\-\+\(\)]/g, "");
  return digits.length >= 9 && /^\d+$/.test(digits);
}

export function exportToExcel(data: SheetData, filename: string): void {
  const { headers, rows, sheetName = "Маълумот", colWidths } = data;

  // Try SheetJS if available
  const XLSX = (window as any).XLSX;
  if (XLSX) {
    try {
      const wsData = [headers, ...rows];
      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Set column widths
      if (colWidths) {
        ws["!cols"] = colWidths.map(w => ({ wch: w }));
      } else {
        // Auto width based on headers
        ws["!cols"] = headers.map((h, i) => {
          const maxLen = Math.max(
            h.length,
            ...rows.map(r => String(r[i] ?? "").length).slice(0, 100)
          );
          return { wch: Math.min(maxLen + 2, 50) };
        });
      }

      // Force phone/long number columns to text
      rows.forEach((row, ri) => {
        row.forEach((cell, ci) => {
          const s = String(cell ?? "");
          if (isPhoneNumber(s)) {
            const addr = XLSX.utils.encode_cell({ r: ri + 1, c: ci });
            if (ws[addr]) {
              ws[addr].t = "s"; // force string type
              ws[addr].v = s;
              ws[addr].w = s;
            }
          }
        });
      });

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
      XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : filename + ".xlsx");
      return;
    } catch (e) {
      console.warn("SheetJS failed, falling back to CSV:", e);
    }
  }

  // Fallback: proper CSV with UTF-8 BOM (opens correctly in Excel)
  const csvRows = [headers, ...rows].map(row =>
    row.map(cell => {
      const s = String(cell ?? "");
      // Always quote fields that contain comma, quote, or newline
      if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes(";")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    }).join(",")
  ).join("\r\n");

  const blob = new Blob(["\uFEFF" + csvRows], { type: "text/csv;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  // Save as .csv so Excel opens without format warning
  a.download = filename.replace(".xlsx", ".csv");
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Multiple sheets - exports first sheet */
export function exportMultiSheet(sheets: SheetData[], filename: string): void {
  exportToExcel(sheets[0], filename);
}
