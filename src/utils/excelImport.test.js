import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { readCrmWorkbook } from "./excelImport.js";

const makeWorkbook = (sheets) => {
  const workbook = XLSX.utils.book_new();
  for (const [name, rows] of sheets) XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" });
};
const updatedAt = "2026-12-04T16:30:00Z";

describe("importación CRM", () => {
  it("detecta Lista actual tras indicadores y el encabezado antiguo en la fila 5", () => {
    const buffer = makeWorkbook([
      ["Indicadores", [["Indicador", "Valor"], ["Total pérdida", 1]]],
      ["Lista actual", [
        ["Lista", "Deserciones / Fugas"], ["Filtros", "Todos"], ["Registros", 1], [],
        ["Cédula", "Estatus CRM", "Motivo CRM", "Notas CRM"],
        ["V-12345678", "en gestion", "Horarios", "Nota sintética"],
      ]],
    ]);
    const result = readCrmWorkbook(buffer, { updatedAt });
    expect(result.headerRow).toBe(5);
    expect(result.records["12345678"]).toEqual({ status: "En Gestión", motive: "Horarios", notes: "Nota sintética", updatedAt });
  });

  it("admite el formato legacy y no borra campos existentes por celdas vacías", () => {
    const existingRecords = { "12345678": { status: "En Gestión", motive: "Trabajo", notes: "Nota anterior", updatedAt: "anterior" } };
    const buffer = makeWorkbook([["CRM", [
      ["Cedula", "Estatus CRM", "Motivo", "Notas"],
      [12345678, "", "", "Seguimiento actualizado"],
    ]]]);
    const result = readCrmWorkbook(buffer, { existingRecords, updatedAt });
    expect(result.records["12345678"]).toEqual({ status: "En Gestión", motive: "Trabajo", notes: "Seguimiento actualizado", updatedAt });
    expect(existingRecords["12345678"].notes).toBe("Nota anterior");
    expect(result.counts.imported).toBe(1);
    const second = readCrmWorkbook(buffer, { existingRecords: result.records, updatedAt: "otra fecha" });
    expect(second.counts.unchanged).toBe(1);
    expect(second.records["12345678"].updatedAt).toBe(updatedAt);
  });

  it("informa estados inválidos, estados faltantes y duplicados sin perder el CRM anterior", () => {
    const existingRecords = { "10001": { status: "Rescatado", motive: "Conservar", notes: "Conservar" } };
    const buffer = makeWorkbook([["CRM", [
      ["Cédula", "Estatus CRM", "Motivo CRM", "Notas CRM"],
      ["10001", "Estado inventado", "No aplicar", "No aplicar"],
      ["10002", "", "", "Registro sin estado"],
      ["10003", "Pendiente", "Trabajo", ""],
      ["10003", "Pérdida Definitiva", "", "Última actualización"],
      ["10004", "", "", ""],
    ]]]);
    const result = readCrmWorkbook(buffer, { existingRecords, updatedAt });
    expect(result.counts).toEqual({ read: 5, imported: 2, unchanged: 0, skipped: 1, invalid: 2, duplicates: 1 });
    expect(result.records["10001"]).toEqual(existingRecords["10001"]);
    expect(result.records["10002"]).toBeUndefined();
    expect(result.records["10003"]).toEqual({ status: "Pérdida Definitiva", motive: "Trabajo", notes: "Última actualización", updatedAt });
    expect(result.issues.map((issue) => issue.row)).toEqual([2, 3, 5]);
  });

  it("rechaza fórmulas en campos CRM incluso cuando tienen un valor almacenado", () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Cédula", "Estatus CRM", "Notas CRM"], ["10001", "Pendiente", "Texto calculado"],
    ]);
    sheet.C2.f = 'CONCAT("Texto", " calculado")';
    XLSX.utils.book_append_sheet(workbook, sheet, "CRM");
    const result = readCrmWorkbook(XLSX.write(workbook, { type: "array", bookType: "xlsx" }));
    expect(result.counts.invalid).toBe(1);
    expect(result.records).toEqual({});
    expect(result.issues[0].code).toBe("formula_or_error");
  });

  it("explica la ausencia o ambigüedad de encabezados en lugar de simular una importación correcta", () => {
    expect(() => readCrmWorkbook(makeWorkbook([["Datos", [["Nombre", "Cantidad"], ["Ejemplo", 1]]]]))).toThrow("No se encontró una tabla CRM");
    expect(() => readCrmWorkbook(makeWorkbook([["CRM", [["Cedula", "Cédula", "Estatus CRM"], ["10001", "10002", "Pendiente"]]]]))).toThrow("encabezados CRM duplicados");
  });
});
