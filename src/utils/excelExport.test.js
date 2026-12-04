import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildContinuityWorkbook, CEVAZ_EXCEL_THEME } from "./excelExport.js";
import { readCrmWorkbook } from "./excelImport.js";
import { buildDropoutFrequencyRows } from "./continuityExportData.js";
import { analyzeContinuity } from "./continuidad.js";

const generatedAt = new Date("2026-12-04T16:30:00Z");
const headers = ["Estatus CRM", "Estudiante", "Cédula", "Categoría", "Nivel", "Frecuencia", "Horario", "Email", "Teléfono", "Motivo CRM", "Notas CRM"];
const literalNote = '=HYPERLINK("https://example.invalid","Texto literal")';
const list = {
  title: "Deserciones / Fugas",
  filterDescription: "Frecuencia: SABATINO",
  headers,
  rows: [["En Gestión", "Estudiante sintético", "0012345", "Adultos", "L02", "SABATINO", "8:00 AM - 10:40 AM", "prueba@example.invalid", "+580000000000", "Horarios", literalNote]],
};
const indicatorRows = [
  ["Total período anterior", 10, ""],
  ["Total período nuevo", 12, ""],
  ["Estudiantes del período anterior que debían continuar", 9, ""],
  ["Total reinscritos", 6, "66.7%"],
  ["Total pérdida", 3, "33.3%"],
  ["Densidad promedio", 2.4, "5 secciones activas"],
];

describe("Excel de continuidad", () => {
  it("conserva datos, tipos, estilos e importación CRM después de escribir y volver a abrir el XLSX", async () => {
    const workbook = await buildContinuityWorkbook({
      indicatorRows, list, generatedAt,
      context: { siteName: "CEVAZ La Limpia", evaluatedPeriod: "Período sintético" },
      dropoutLevelRows: [["L02", 3]],
      dropoutScheduleRows: [["8:00 AM - 10:40 AM", 9, 3, 6, "33.3%"]],
      dropoutFrequencyRows: [["SABATINO", 9, 3, 6, 33.3]],
      qualityRows: [["Sin advertencias", "La validación no reportó advertencias."]],
    });
    const buffer = await workbook.xlsx.writeBuffer();
    const reopened = new ExcelJS.Workbook();
    await reopened.xlsx.load(buffer);
    expect(reopened.worksheets.map((sheet) => sheet.name)).toEqual([
      "Indicadores", "Fuga por nivel", "Fuga por horario", "Fuga por frecuencia", "Calidad de datos", "Lista actual",
    ]);
    const indicators = reopened.getWorksheet("Indicadores");
    expect(indicators.getCell("A1").fill.fgColor.argb).toBe(CEVAZ_EXCEL_THEME.blueDark);
    expect(indicators.getCell("A6").fill.fgColor.argb).toBe(CEVAZ_EXCEL_THEME.redDark);
    expect(indicators.getCell("C14").value).toBe(6);
    expect(indicators.getCell("D14").value).toBeCloseTo(0.667);
    expect(indicators.getCell("D14").numFmt).toBe("0.0%");
    expect(indicators.getCell("C16").value).toBe(2.4);
    expect(indicators.getCell("C16").numFmt).toBe("#,##0.0");
    const frequency = reopened.getWorksheet("Fuga por frecuencia");
    expect(frequency.getCell("E7").value).toBeCloseTo(0.333);
    expect(frequency.getCell("E7").numFmt).toBe("0.0%");
    const students = reopened.getWorksheet("Lista actual");
    expect(students.getCell("C7").value).toBe("0012345");
    expect(students.getCell("C7").type).toBe(ExcelJS.ValueType.String);
    expect(students.getCell("I7").value).toBe("+580000000000");
    expect(students.getCell("K7").value).toBe(literalNote);
    expect(students.getCell("K7").type).toBe(ExcelJS.ValueType.String);
    expect(students.getCell("K7").formula).toBeUndefined();
    expect(students.getCell("K7").alignment.wrapText).toBe(true);
    expect(students.getColumn(11).width).toBe(62);
    expect(students.views[0].ySplit).toBe(6);
    expect(students.autoFilter).toBe("A6:K7");
    expect(students.pageSetup.paperSize).toBe(9);
    expect(students.pageSetup.fitToWidth).toBe(1);
    expect(students.getCell("A7").dataValidation.type).toBe("list");
    expect(students.getCell("A5").value).toContain("Registros: 1 · Frecuencia: SABATINO");
    const imported = readCrmWorkbook(buffer, { updatedAt: generatedAt.toISOString() });
    expect(imported.sheetName).toBe("Lista actual");
    expect(imported.headerRow).toBe(6);
    expect(imported.counts.imported).toBe(1);
    expect(imported.records["0012345"]).toEqual({
      status: "En Gestión", motive: "Horarios", notes: literalNote, updatedAt: generatedAt.toISOString(),
    });
  });

  it("mantiene una lista vacía importable sin inventar registros y respeta el alcance", async () => {
    const workbook = await buildContinuityWorkbook({ scope: "list", generatedAt, list: { ...list, rows: [] } });
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["Lista actual"]);
    const existing = { "10001": { status: "En Gestión", notes: "Conservar" } };
    const result = readCrmWorkbook(await workbook.xlsx.writeBuffer(), { existingRecords: existing });
    expect(result.counts.read).toBe(0);
    expect(result.records).toEqual(existing);
    expect(result.records).not.toBe(existing);
    const indicatorsOnly = await buildContinuityWorkbook({ scope: "indicators", generatedAt, indicatorRows, list });
    expect(indicatorsOnly.getWorksheet("Lista actual")).toBeUndefined();
  });

  it("ajusta notas extensas sin truncar el contenido guardado", async () => {
    const notes = "Nota sintética de seguimiento.\n".repeat(18);
    const workbook = await buildContinuityWorkbook({
      scope: "list", generatedAt, list: { ...list, rows: [[...list.rows[0].slice(0, -1), notes]] },
    });
    const sheet = workbook.getWorksheet("Lista actual");
    expect(sheet.getCell("K7").value).toBe(notes);
    expect(sheet.getRow(7).height).toBeGreaterThan(100);
    expect(sheet.getRow(7).height).toBeLessThanOrEqual(409);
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
