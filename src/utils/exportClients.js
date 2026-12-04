// Las bibliotecas de exportación se descargan cuando se necesitan.
let pdfMakePromise;

export function loadPdfMake() {
  if (!pdfMakePromise) {
    pdfMakePromise = Promise.all([
      import("pdfmake/build/pdfmake"),
      import("pdfmake/build/vfs_fonts"),
    ]).then(([pdfModule, fontsModule]) => {
      const pdfMake = pdfModule.default ?? pdfModule;
      const fontExport = fontsModule.default ?? fontsModule;
      const fonts = fontExport.pdfMake?.vfs ?? fontExport.vfs ?? fontExport;
      pdfMake.addVirtualFileSystem(fonts);
      return pdfMake;
    }).catch((error) => {
      pdfMakePromise = undefined;
      throw error;
    });
  }
  return pdfMakePromise;
}

export function getExportDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Use the frequencies actually included in the exported data, in Caracas time. */
export function getExcelFileName(frequencies = [], date = new Date()) {
  const distinct = [...new Set(frequencies.map((value) => String(value ?? "").trim()).filter(Boolean))];
  const label = distinct.length > 1 ? "Varias frecuencias" : distinct[0] || "Sin frecuencia";
  const safeLabel = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return `Continuidad_${getExportDate(date)}_${safeLabel}.xlsx`;
}
