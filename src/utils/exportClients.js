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
