// PDFs de texto reales con registros ficticios. No contienen datos personales.
// El generador no usa ninguna biblioteca de PDF de la aplicación.
export function textPdf(lines) {
  const escaped = (value) => String(value).replace(/[\\()]/g, "\\$&");
  const content = `BT /F1 9 Tf 42 800 Td 15 TL\n${lines.map((line, index) => `${index ? "T* " : ""}(${escaped(line)}) Tj`).join("\n")}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let document = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(document));
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  document += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(document);
}

const course = (level, days, students) => [
  "CATEGORIA: ADULTOS",
  `NIVEL: LEVEL ${level}`,
  `HORARIO: ${days} 1:00 PM - 2:30 PM`,
  "PROFESOR: INSTRUCTOR DE PRUEBA",
  `CURSO ID: TEST${level}`,
  ...students.map(([id, name], index) => `${index + 1} ${id} ${name} prueba@example.invalid 00000000000`),
];

export const oldPdf = {
  name: "anterior-ficticio.pdf", mimeType: "application/pdf",
  buffer: textPdf([
    "LISTA DE ALUMNOS - DATOS FICTICIOS",
    "PERIODO: ADULTOS PRUEBA ANTERIOR",
    ...course("01", "TUESDAY THURSDAY", [["TEST001", "ALFA FICTICIO"], ["TEST002", "BETA FICTICIO"]]),
    ...course("02", "TUESDAY THURSDAY", [["TEST003", "GAMMA FICTICIO"]]),
    ...course("02", "SATURDAY", [["TEST004", "DELTA FICTICIO"]]),
    ...course("20", "TUESDAY THURSDAY", [["TEST005", "EGRESO FICTICIO"]]),
  ]),
};

export const newPdf = {
  name: "nuevo-ficticio.pdf", mimeType: "application/pdf",
  buffer: textPdf([
    "LISTA DE ALUMNOS - DATOS FICTICIOS",
    "PERIODO: ADULTOS PRUEBA NUEVO",
    ...course("02", "TUESDAY THURSDAY", [["TEST001", "ALFA FICTICIO"]]),
    ...course("03", "WEDNESDAY FRIDAY", [["TEST003", "GAMMA FICTICIO"]]),
    ...course("01", "TUESDAY THURSDAY", [["TEST006", "INGRESO FICTICIO"]]),
    ...course("05", "SATURDAY", [["TEST007", "EXTERNO FICTICIO"]]),
  ]),
};

export async function uploadAnalysis(page) {
  await page.getByLabel("PDFs del período anterior").setInputFiles(oldPdf);
  await page.getByLabel("PDFs del período nuevo").setInputFiles(newPdf);
  await page.getByRole("button", { name: /Procesar|Analizar/ }).click();
  await page.getByRole("button", { name: "Reportes por frecuencia" }).waitFor();
}
