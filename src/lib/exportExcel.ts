import * as XLSXLib from "xlsx";

export interface SheetData {
  headers: string[];
  rows: (string | number)[][];
  sheetName?: string;
  colWidths?: number[];
}

function isPhoneNumber(val: string): boolean {
  const digits = val.replace(/[\s\-\+\(\)]/g, "");
  return digits.length >= 9 && /^\d+$/.test(digits);
}

function getXLSX(): typeof XLSXLib | null {
  if (XLSXLib?.utils) return XLSXLib;
  const w = typeof window !== "undefined" && (window as any).XLSX;
  return w ?? null;
}

export function exportToExcel(data: SheetData, filename: string): void {
  const { headers, rows, sheetName = "Маълумот", colWidths } = data;
  const XLSX = getXLSX();

  if (XLSX) {
    try {
      const wsData = [headers, ...rows];
      const ws = XLSX.utils.aoa_to_sheet(wsData);

      ws["!cols"] = colWidths
        ? colWidths.map(w => ({ wch: w }))
        : headers.map((h, i) => ({
            wch: Math.min(
              Math.max(h.length, ...rows.slice(0, 100).map(r => String(r[i] ?? "").length)) + 2,
              50
            ),
          }));

      rows.forEach((row, ri) => {
        row.forEach((cell, ci) => {
          const s = String(cell ?? "");
          if (isPhoneNumber(s)) {
            const addr = XLSX.utils.encode_cell({ r: ri + 1, c: ci });
            if (ws[addr]) { ws[addr].t = "s"; ws[addr].v = s; ws[addr].w = s; }
          }
        });
      });

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
      XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : filename + ".xlsx");
      return;
    } catch (e) {
      console.warn("XLSX export failed, falling back to CSV:", e);
    }
  }

  // Fallback CSV with UTF-8 BOM
  const csvRows = [headers, ...rows]
    .map(row =>
      row.map(cell => {
        const s = String(cell ?? "");
        return s.includes(",") || s.includes('"') || s.includes("\n") || s.includes(";")
          ? `"${s.replace(/"/g, '""')}"`
          : s;
      }).join(",")
    ).join("\r\n");

  const blob = new Blob(["﻿" + csvRows], { type: "text/csv;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url;
  a.download = filename.replace(/\.xlsx$/i, ".csv");
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportMultiSheet(sheets: SheetData[], filename: string): void {
  const XLSX = getXLSX();
  if (!XLSX || sheets.length <= 1) { exportToExcel(sheets[0], filename); return; }

  try {
    const wb = XLSX.utils.book_new();
    sheets.forEach(({ headers, rows, sheetName = "Маълумот", colWidths }) => {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      ws["!cols"] = colWidths
        ? colWidths.map(w => ({ wch: w }))
        : headers.map((h, i) => ({
            wch: Math.min(
              Math.max(h.length, ...rows.slice(0, 100).map(r => String(r[i] ?? "").length)) + 2,
              50
            ),
          }));
      XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    });
    XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : filename + ".xlsx");
  } catch {
    exportToExcel(sheets[0], filename);
  }
}
