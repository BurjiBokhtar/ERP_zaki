// Excel export using SheetJS (xlsx) for proper multi-column formatting
// Falls back to TSV if library not available

export interface SheetData {
  headers: string[];
  rows: (string | number | null | undefined)[][];
  sheetName?: string;
  colWidths?: number[]; // optional column widths in chars
}

// Column width auto-calculation
function calcColWidths(headers: string[], rows: (string|number|null|undefined)[][]): number[] {
  return headers.map((h, i) => {
    const headerLen = String(h).length;
    const maxDataLen = rows.reduce((max, row) => {
      const cell = String(row[i] ?? "");
      return Math.max(max, cell.length);
    }, 0);
    return Math.min(Math.max(headerLen, maxDataLen) + 2, 50); // min=header, max=50
  });
}

export function exportToExcel(data: SheetData, filename: string): void {
  const { headers, rows, sheetName = "Ҳисобот" } = data;
  const fname = filename.endsWith(".xlsx") ? filename : filename.replace(/\.xls$/, "") + ".xlsx";

  // Try SheetJS first (proper xlsx with separate columns)
  try {
    const XLSX = (window as any).XLSX || require("xlsx");
    if (XLSX) {
      exportWithSheetJS(XLSX, data, fname, sheetName);
      return;
    }
  } catch {}

  // Fallback: CSV with semicolons (opens correctly in Excel with proper columns)
  exportAsCSV(headers, rows, fname);
}

function exportWithSheetJS(
  XLSX: any,
  { headers, rows, colWidths }: SheetData,
  filename: string,
  sheetName: string
): void {
  const wsData = [
    headers.map(h => ({ v: h, t: "s", s: {
      font: { bold: true, color: { rgb: "FFFFFF" } },
      fill: { fgColor: { rgb: "1A1A1A" } },
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
      border: {
        bottom: { style: "thin", color: { rgb: "CCCCCC" } },
        right:  { style: "thin", color: { rgb: "CCCCCC" } },
      }
    }})),
    ...rows.map((row, ri) =>
      row.map((cell, ci) => {
        const isNum = typeof cell === "number" || (
          typeof cell === "string" && !isNaN(Number(cell)) && cell.trim() !== "" && cell !== ""
        );
        return {
          v: isNum ? Number(cell) : (cell ?? ""),
          t: isNum ? "n" : "s",
          s: {
            alignment: { horizontal: isNum ? "right" : "left", vertical: "center" },
            fill: { fgColor: { rgb: ri % 2 === 0 ? "FFFFFF" : "F7F7F5" } },
            border: {
              bottom: { style: "thin", color: { rgb: "EEEEEE" } },
              right:  { style: "thin", color: { rgb: "EEEEEE" } },
            },
          }
        };
      })
    ),
  ];

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Set column widths
  const autoWidths = calcColWidths(
    headers,
    rows.map(r => r.map(v => v))
  );
  ws["!cols"] = (colWidths || autoWidths).map(w => ({ wch: w }));

  // Freeze header row
  ws["!freeze"] = { xSplit: 0, ySplit: 1 };

  // Auto filter on header row
  const lastCol = String.fromCharCode(65 + headers.length - 1);
  ws["!autofilter"] = { ref: `A1:${lastCol}1` };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename);
}

function exportAsCSV(
  headers: string[],
  rows: (string|number|null|undefined)[][],
  filename: string
): void {
  // Use semicolon separator — opens correctly in Excel Europe/CIS locale
  const sep = ";";
  const allRows = [headers, ...rows];
  const csv = "\uFEFF" + allRows.map(row =>
    row.map(cell => {
      const s = String(cell ?? "");
      // Quote cells that contain separator, newline or quotes
      if (s.includes(sep) || s.includes("\n") || s.includes('"')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    }).join(sep)
  ).join("\r\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = filename.replace(".xlsx", ".csv");
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
