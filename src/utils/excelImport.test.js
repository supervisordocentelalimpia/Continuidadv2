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
    expect(result.records["12345678"]).toEqual({ status: "En seguimiento", observations: "Horarios\n\nNota sintética", updatedAt });
  });

  it("admite el formato legacy y no borra campos existentes por celdas vacías", () => {
    const existingRecords = { "12345678": { status: "En Gestión", motive: "Trabajo", notes: "Nota anterior", updatedAt: "anterior" } };
    const buffer = makeWorkbook([["CRM", [
      ["Cedula", "Estatus CRM", "Motivo", "Notas"],
      [12345678, "", "", "Seguimiento actualizado"],
    ]]]);
    const result = readCrmWorkbook(buffer, { existingRecords, updatedAt });
    expect(result.records["12345678"]).toEqual({ status: "En seguimiento", observations: "Trabajo\n\nNota anterior\n\nSeguimiento actualizado", updatedAt });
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
    expect(result.records["10001"]).toEqual({ status: "Ya se inscribió", observations: "Conservar" });
    expect(result.records["10002"]).toBeUndefined();
    expect(result.records["10003"]).toEqual({ status: "No se va a inscribir", observations: "Trabajo\n\nÚltima actualización", updatedAt });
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

  it("acepta Estado CRM y Observaciones, reemplaza el texto explícito y conserva datos ante celdas vacías", () => {
    const existingRecords = {
      "10001": { status: "En Gestión", motive: "Trabajo", notes: "Dato antiguo", updatedAt: "anterior" },
      "10002": { status: "Rescatado", observations: "Conservar completo", updatedAt: "anterior" },
      "10003": { status: "Pendiente", observations: "Conservar al actualizar estado", updatedAt: "anterior" },
    };
    const buffer = makeWorkbook([["Lista actual", [
      ["Nombre completo", "Cédula", "Estado CRM", "Observaciones"],
      ["Persona sintética A", "10001", "confirmo reinscripcion", "Observación corregida\nSegundo párrafo"],
      ["Persona sintética B", "10002", "", ""],
      ["Persona sintética C", "10003", "Contactado, sin respuesta", ""],
      ["Persona sintética D", "10004", "Reinscrito", '=Texto literal, no fórmula'],
    ]]]);
    const result = readCrmWorkbook(buffer, { existingRecords, updatedAt });
    expect(result.counts).toEqual({ read: 4, imported: 3, unchanged: 0, skipped: 1, invalid: 0, duplicates: 0 });
    expect(result.records["10001"]).toEqual({ status: "Ya se va a inscribir", observations: "Observación corregida\nSegundo párrafo", updatedAt });
    expect(result.records["10002"]).toEqual({ status: "Ya se inscribió", observations: "Conservar completo", updatedAt: "anterior" });
    expect(result.records["10003"]).toEqual({ status: "No contestó", observations: "Conservar al actualizar estado", updatedAt });
    expect(result.records["10004"]).toEqual({ status: "Ya se inscribió", observations: '=Texto literal, no fórmula', updatedAt });
    expect(result.records["10001"]).not.toHaveProperty("motive");
    expect(result.records["10001"]).not.toHaveProperty("notes");
    expect(existingRecords["10001"].notes).toBe("Dato antiguo");
    const second = readCrmWorkbook(buffer, { existingRecords: result.records, updatedAt: "otra fecha" });
    expect(second.counts.unchanged).toBe(3);
    expect(second.counts.imported).toBe(0);
    expect(second.records).toEqual(result.records);
  });

  it("da prioridad a Observaciones no vacía si un archivo también contiene las columnas antiguas", () => {
    const buffer = makeWorkbook([["CRM", [
      ["Cédula", "Estado CRM", "Observaciones", "Motivo", "Notas"],
      ["10001", "En seguimiento", "Texto unificado revisado", "Motivo anterior", "Nota anterior"],
    ]]]);
    const result = readCrmWorkbook(buffer, { updatedAt });
    expect(result.records["10001"]).toEqual({ status: "En seguimiento", observations: "Texto unificado revisado", updatedAt });
  });

  it("rechaza estados retirados del archivo y conserva las etiquetas y observaciones ya almacenadas para revisión", () => {
    const existingRecords = {
      "10001": { status: "Interesado", motive: "Texto anterior", notes: "Conservar", updatedAt: "anterior" },
      "10002": { status: "Niveles superiores", observations: "Dato pendiente de revisión", updatedAt: "anterior" },
      "10003": { status: "Próximo proceso de inscripción", observations: "Conservar íntegro", updatedAt: "anterior" },
    };
    const buffer = makeWorkbook([["CRM", [
      ["Cédula", "Estado CRM", "Observaciones"],
      ["10001", "Interesado", "No aplicar"],
      ["10002", "Niveles superiores", "No aplicar"],
      ["10003", "Próximo proceso de inscripción", "No aplicar"],
      ["10004", "Interesado", "Registro nuevo no válido"],
    ]]]);
    const result = readCrmWorkbook(buffer, { existingRecords, updatedAt });
    expect(result.counts).toMatchObject({ read: 4, imported: 0, invalid: 4 });
    expect(result.records["10001"]).toEqual({ status: "Interesado", observations: "Texto anterior\n\nConservar", updatedAt: "anterior" });
    expect(result.records["10002"]).toEqual(existingRecords["10002"]);
    expect(result.records["10003"]).toEqual(existingRecords["10003"]);
    expect(result.records["10004"]).toBeUndefined();
    expect(result.issues.every((issue) => issue.code === "invalid_status")).toBe(true);
  });

  it("explica la ausencia o ambigüedad de encabezados en lugar de simular una importación correcta", () => {
    expect(() => readCrmWorkbook(makeWorkbook([["Datos", [["Nombre", "Cantidad"], ["Ejemplo", 1]]]]))).toThrow("No se encontró una tabla CRM");
    expect(() => readCrmWorkbook(makeWorkbook([["CRM", [["Cedula", "Cédula", "Estatus CRM"], ["10001", "10002", "Pendiente"]]]]))).toThrow("encabezados CRM duplicados");
  });
});
