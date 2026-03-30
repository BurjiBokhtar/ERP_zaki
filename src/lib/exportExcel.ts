export interface SheetData {
  headers: string[];
  rows: (string | number | null | undefined)[][];
  sheetName?: string;
}

export function exportToExcel(data: SheetData, filename: string): void {
  const { headers, rows } = data;
  const allRows = [headers, ...rows];

  const tsv = "\uFEFF" + allRows.map(row =>
    row.map(cell => {
      const s = String(cell ?? "");
      // escape tabs and newlines
      return s.replace(/\t/g, " ").replace(/\r?\n/g, " ");
    }).join("\t")
  ).join("\r\n");

  const blob = new Blob([tsv], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = filename.endsWith(".xlsx") || filename.endsWith(".xls") ? filename : filename + ".xlsx";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
