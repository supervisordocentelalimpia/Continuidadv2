import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildContinuityWorkbook, CEVAZ_EXCEL_THEME } from "./excelExport.js";
import { readCrmWorkbook } from "./excelImport.js";
import { buildDropoutFrequencyRows } from "./continuityExportData.js";
import { analyzeContinuity } from "./continuidad.js";
import { CRM_STATUSES, CRM_STATUS } from "./crm.js";

const generatedAt = new Date("2026-12-04T16:30:00Z");
const headers = ["Nombre completo", "Cédula", "Categoría", "Nivel", "Frecuencia", "Horario", "Email", "Teléfono", "Estado CRM", "Observaciones"];
const literalNote = '=HYPERLINK("https://example.invalid","Texto literal")';
const list = {
  title: "Estudiantes por contactar y dar seguimiento",
  filterDescription: "Frecuencia: SABATINO",
  headers,
  rows: [["Estudiante sintético", "0012345", "Adultos", "L02", "SABATINO", "8:00 AM - 10:40 AM", "prueba@example.invalid", "+580000000000", CRM_STATUS.FOLLOW_UP, literalNote]],
};
const indicatorRows = [
  ["Estudiantes inscritos período anterior", 10, ""],
  ["Estudiantes inscritos período nuevo", 12, ""],
  ["Estudiantes del período anterior que debían continuar", 9, ""],
  ["Estudiantes reinscritos", 6, "66.7%"],
  ["Estudiantes perdidos", 3, "33.3%"],
  ["Densidad promedio", 2.4, "5 secciones activas"],
];

describe("Excel de continuidad", () => {
  it("conserva datos, tipos, estilos e importación CRM después de escribir y volver a abrir el XLSX", async () => {
    const workbook = await buildContinuityWorkbook({
      indicatorRows, list, generatedAt,
      context: { siteName: "CEVAZ La Limpia", evaluatedPeriod: "Período sintético", frequency: "SABATINO", fileName: "Continuidad_2026-12-04_Sabatino.xlsx" },
      dropoutLevelRows: [["L02", 3]],
      dropoutScheduleRows: [["8:00 AM - 10:40 AM", 9, 3, 6, "33.3%"]],
      dropoutFrequencyRows: [["SABATINO", 9, 3, 6, 33.3]],
      qualityRows: [["Sin advertencias", "La validación no reportó advertencias."]],
    });
    const buffer = await workbook.xlsx.writeBuffer();
    const reopened = new ExcelJS.Workbook();
    await reopened.xlsx.load(buffer);
    expect(reopened.worksheets.filter((sheet) => sheet.state === "visible").map((sheet) => sheet.name)).toEqual([
      "Indicadores", "Fuga por nivel", "Fuga por horario", "Fuga por frecuencia", "Calidad de datos", "Lista actual",
    ]);
    const indicators = reopened.getWorksheet("Indicadores");
    expect(indicators.getCell("A1").value).toBe("Continuidad · 2026-12-04 · Sabatino");
    expect(indicators.getCell("A1").value).not.toContain("CEVAZ");
    expect(indicators.getCell("A1").font.color.argb).toBe(CEVAZ_EXCEL_THEME.blueDark);
    expect(indicators.getRow(12).values.slice(1)).toEqual(["Indicador", "Valor", "Detalle"]);
    expect(indicators.columnCount).toBe(3);
    expect(indicators.getCell("A7").value).toBe("Estudiantes inscritos período anterior");
    expect(indicators.getCell("C7").value).toBe("Estudiantes inscritos período nuevo");
    expect(indicators.getCell("A9").value).toBe("Estudiantes reinscritos");
    expect(indicators.getCell("C9").value).toBe("Estudiantes perdidos");
    expect(["A8", "C8", "A10", "C10"].map((cell) => indicators.getCell(cell).value)).toEqual([10, 12, 6, 3]);
    expect(indicators.getCell("C10").font.color.argb).toBe(CEVAZ_EXCEL_THEME.redDark);
    expect(indicators.getCell("B17").font.color.argb).toBe(CEVAZ_EXCEL_THEME.redDark);
    expect(indicators.getCell("B16").value).toBe(6);
    expect(indicators.getCell("C16").value).toBeCloseTo(0.667);
    expect(indicators.getCell("C16").numFmt).toBe("0.0%");
    expect(indicators.getCell("B18").value).toBe(2.4);
    expect(indicators.getCell("B18").numFmt).toBe("#,##0.0");
    expect(indicators.getCell("C13").value).toBeNull();
    const frequency = reopened.getWorksheet("Fuga por frecuencia");
    expect(frequency.getCell("E7").value).toBeCloseTo(0.333);
    expect(frequency.getCell("E7").numFmt).toBe("0.0%");
    expect(frequency.getCell("A6").fill.fgColor.argb).toBe(CEVAZ_EXCEL_THEME.redDark);
    expect(frequency.getCell("C7").font.color.argb).toBe(CEVAZ_EXCEL_THEME.redDark);
    const students = reopened.getWorksheet("Lista actual");
    expect(students.getCell("A2").value).toBe(list.title);
    expect(students.getRow(6).values.slice(1)).toEqual(headers);
    expect(students.getCell("B7").value).toBe("0012345");
    expect(students.getCell("B7").type).toBe(ExcelJS.ValueType.String);
    expect(students.getCell("H7").value).toBe("+580000000000");
    expect(students.getCell("J7").value).toBe(literalNote);
    expect(students.getCell("J7").type).toBe(ExcelJS.ValueType.String);
    expect(students.getCell("J7").formula).toBeUndefined();
    expect(students.getCell("J7").alignment.wrapText).toBe(true);
    expect(students.getColumn(10).width).toBe(62);
    expect(students.views[0].ySplit).toBe(6);
    expect(students.autoFilter).toBe("A6:J7");
    expect(students.pageSetup.paperSize).toBe(9);
    expect(students.pageSetup.fitToWidth).toBe(1);
    expect(students.getCell("I7").dataValidation).toMatchObject({
      type: "list", formulae: ["ESTADOS_CRM"], errorStyle: "stop", showErrorMessage: true,
    });
    const catalog = reopened.getWorksheet("Opciones CRM");
    expect(catalog.state).toBe("hidden");
    expect(CRM_STATUSES.map((_, index) => catalog.getCell(index + 2, 1).value)).toEqual(CRM_STATUSES);
    expect(reopened.definedNames.getRanges("ESTADOS_CRM").ranges).toEqual([`'Opciones CRM'!$A$2:$A$${CRM_STATUSES.length + 1}`]);
    expect(students.getCell("A5").value).toContain("Registros: 1 · Frecuencia: SABATINO");
    const imported = readCrmWorkbook(buffer, { updatedAt: generatedAt.toISOString() });
    expect(imported.sheetName).toBe("Lista actual");
    expect(imported.headerRow).toBe(6);
    expect(imported.counts.imported).toBe(1);
    expect(imported.records["0012345"]).toEqual({
      status: CRM_STATUS.FOLLOW_UP, observations: literalNote, updatedAt: generatedAt.toISOString(),
    });
  });

  it("mantiene una lista vacía importable sin inventar registros y respeta el alcance", async () => {
    const workbook = await buildContinuityWorkbook({ scope: "list", generatedAt, list: { ...list, rows: [] } });
    expect(workbook.worksheets.filter((sheet) => sheet.state === "visible").map((sheet) => sheet.name)).toEqual(["Lista actual"]);
    const existing = { "10001": { status: CRM_STATUS.FOLLOW_UP, observations: "Conservar" } };
    const result = readCrmWorkbook(await workbook.xlsx.writeBuffer(), { existingRecords: existing });
    expect(result.counts.read).toBe(0);
    expect(result.records).toEqual(existing);
    expect(result.records).not.toBe(existing);
    const indicatorsOnly = await buildContinuityWorkbook({ scope: "indicators", generatedAt, indicatorRows, list });
    expect(indicatorsOnly.getWorksheet("Lista actual")).toBeUndefined();
    expect(indicatorsOnly.getWorksheet("Opciones CRM")).toBeUndefined();
  });

  it("ajusta notas extensas sin truncar el contenido guardado", async () => {
    const notes = "Nota sintética de seguimiento.\n".repeat(18);
    const workbook = await buildContinuityWorkbook({
      scope: "list", generatedAt, list: { ...list, rows: [[...list.rows[0].slice(0, -1), notes]] },
    });
    const sheet = workbook.getWorksheet("Lista actual");
    expect(sheet.getCell("J7").value).toBe(notes);
    expect(sheet.getRow(7).height).toBeGreaterThan(100);
    expect(sheet.getRow(7).height).toBeLessThanOrEqual(409);
  });

  it("fecha el título en Caracas y conserva el catálogo CRM al reabrir el libro", async () => {
    const workbook = await buildContinuityWorkbook({
      scope: "list", generatedAt: new Date("2026-12-05T02:30:00Z"), context: { frequency: "SABATINO" },
      list: { ...list, rows: [[...list.rows[0].slice(0, 8), CRM_STATUS.NO_REPLY, ""]] },
    });
    const reopened = new ExcelJS.Workbook();
    const buffer = await workbook.xlsx.writeBuffer();
    await reopened.xlsx.load(buffer);
    const sheet = reopened.getWorksheet("Lista actual");
    expect(sheet.getCell("A1").value).toBe("Continuidad · 2026-12-04 · SABATINO");
    expect(reopened.title).toBe(sheet.getCell("A1").value);
    expect(sheet.getCell("I7").value).toBe(CRM_STATUS.NO_REPLY);
    expect(sheet.getCell("J7").value).toBeNull();
    const source = reopened.getWorksheet("Opciones CRM");
    expect(source.getCell(CRM_STATUSES.indexOf(CRM_STATUS.NO_REPLY) + 2, 1).value).toBe(CRM_STATUS.NO_REPLY);
    expect(readCrmWorkbook(buffer).records["0012345"].status).toBe(CRM_STATUS.NO_REPLY);
  });
});

describe("fuga por frecuencia", () => {
  const student = (id, frequency, level = "L02") => ({ id, name: `Persona ${id}`, category: "Adultos", levelNorm: level, frequencyNorm: frequency, scheduleBlock: "8:00 AM - 10:40 AM" });
  it("usa la cohorte elegible, excluye graduandos y conserva reinscritos que cambian de frecuencia", () => {
    const analysis = analyzeContinuity({
      oldStudents: [student("10001", "SABATINO"), student("10002", "SABATINO"), student("10003", "SABATINO", "L20"), student("10004", "INTENSIVO A")],
      newStudents: [student("10001", "LUNES"), student("10004", "INTENSIVO B")],
    });
    const rows = buildDropoutFrequencyRows(analysis);
    expect(rows.find((row) => row[0] === "SABATINO")).toEqual(["SABATINO", 2, 1, 1, 50]);
    expect(rows.find((row) => row[0] === "INTENSIVO")).toEqual(["INTENSIVO", 1, 0, 1, 0]);
    expect(rows.reduce((sum, row) => sum + row[1], 0)).toBe(analysis.totals.eligible);
    expect(rows.reduce((sum, row) => sum + row[2], 0)).toBe(analysis.totals.lost);
    expect(buildDropoutFrequencyRows(null)).toEqual([]);
  });
});
