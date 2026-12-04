import * as XLSX from "xlsx";
import { normalizeStudentId } from "./continuidad.js";
import {
  CRM_STATUSES, getCrmObservations, mergeCrmObservations, migrateCrmRecords, normalizeCrmStatus,
} from "./crm.js";

const normalizedHeader = (value) => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");

const COLUMN_ALIASES = Object.freeze({
  id: new Set(["cedula", "identificacion", "id", "numerodecedula", "numerocedula"]),
  status: new Set(["estatuscrm", "estadocrm", "statuscrm", "estatus", "estado", "status"]),
  observations: new Set(["observaciones", "observacionescrm", "observacion", "observacioncrm"]),
  motive: new Set(["motivocrm", "motivo"]),
  notes: new Set(["notascrm", "notas"]),
});

const nonemptyText = (value) => String(value ?? "").trim();

const findHeader = (rows) => {
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const columns = {};
    const duplicateFields = [];
    rows[rowIndex].forEach((value, column) => {
      const key = normalizedHeader(value);
      for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
        if (!aliases.has(key)) continue;
        if (columns[field] !== undefined) duplicateFields.push(field);
        else columns[field] = column;
      }
    });
    if (columns.id !== undefined && ["status", "observations", "motive", "notes"].some((field) => columns[field] !== undefined)) {
      if (duplicateFields.length) {
        throw new Error(`La fila ${rowIndex + 1} contiene encabezados CRM duplicados. Conserva una sola columna por campo.`);
      }
      return { rowIndex, columns };
    }
  }
  return null;
};

const selectCrmSheet = (workbook) => {
  const names = [...workbook.SheetNames].sort((a, b) =>
    Number(normalizedHeader(b) === "listaactual") - Number(normalizedHeader(a) === "listaactual"));
  for (const name of names) {
    const worksheet = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: true, defval: "", blankrows: true });
    const header = findHeader(rows);
    if (header) return { name, worksheet, rows, ...header };
  }
  throw new Error("No se encontró una tabla CRM. Se necesita Cédula y al menos una columna Estado CRM u Observaciones. También se aceptan los encabezados antiguos Motivo CRM y Notas CRM.");
};

/**
 * Reads both the styled export and legacy spreadsheets. `records` is a new,
 * merged, migrated CRM map; blank cells never erase existing fields. A filled
 * Observaciones cell replaces the unified text; legacy Motivo/Notas cells add
 * distinct content conservatively. `imported` counts
 * changed rows, `unchanged` valid rows with no change, and `duplicates` repeated
 * IDs among valid rows. Formula/error cells are rejected, not evaluated.
 */
export function readCrmWorkbook(arrayBuffer, { existingRecords = {}, updatedAt = new Date().toISOString() } = {}) {
  if (!(arrayBuffer instanceof ArrayBuffer) && !ArrayBuffer.isView(arrayBuffer)) {
    throw new Error("No se recibió un archivo Excel válido para importar.");
  }
  const workbook = XLSX.read(arrayBuffer, { type: "array", cellFormula: true });
  const selected = selectCrmSheet(workbook);
  const { worksheet, rows, rowIndex: headerIndex, columns } = selected;
  const records = migrateCrmRecords(existingRecords);
  const counts = { read: 0, imported: 0, unchanged: 0, skipped: 0, invalid: 0, duplicates: 0 };
  const issues = [];
  const seenIds = new Set();
  const reject = (row, code, message) => {
    counts.invalid += 1;
    issues.push({ row, code, message });
  };

  for (let rowIndex = headerIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const values = rows[rowIndex];
    if (!values.some((value) => nonemptyText(value))) continue;
    counts.read += 1;
    const rowNumber = rowIndex + 1;
    const hasUnsafeCell = Object.values(columns).some((column) => {
      const cell = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: column })];
      return Boolean(cell?.f) || cell?.t === "e";
    });
    if (hasUnsafeCell) {
      reject(rowNumber, "formula_or_error", "La fila contiene una fórmula o un error en un campo CRM; conviértelo a un valor antes de importar.");
      continue;
    }
    const rawId = values[columns.id];
    const id = normalizeStudentId(rawId);
    if (!id || (typeof rawId === "number" && !Number.isSafeInteger(rawId))) {
      reject(rowNumber, "invalid_id", "La fila no tiene una identificación utilizable.");
      continue;
    }
    const previous = Object.prototype.hasOwnProperty.call(records, id) ? records[id] : undefined;
    const incoming = Object.fromEntries(["status", "observations", "motive", "notes"].map((field) => [
      field, columns[field] === undefined ? "" : nonemptyText(values[columns[field]]),
    ]));
    if (!incoming.status && !incoming.observations && !incoming.motive && !incoming.notes) {
      counts.skipped += 1;
      continue;
    }
    let status;
    if (incoming.status) {
      status = normalizeCrmStatus(incoming.status);
      if (!status) {
        reject(rowNumber, "invalid_status", `El estado CRM no es válido: usa ${CRM_STATUSES.join("; ")}.`);
        continue;
      }
    } else if (!previous) {
      reject(rowNumber, "missing_status", "Un registro CRM nuevo necesita un estado. Los campos vacíos sólo conservan registros existentes.");
      continue;
    }
    if (seenIds.has(id)) {
      counts.duplicates += 1;
      issues.push({ row: rowNumber, code: "duplicate_id", message: "Identificación repetida: se combinaron las celdas no vacías en el orden de las filas." });
    }
    seenIds.add(id);
    const next = previous ? { ...previous } : { status, observations: "" };
    if (status) next.status = status;
    if (incoming.observations) next.observations = incoming.observations;
    else if (incoming.motive || incoming.notes) {
      next.observations = mergeCrmObservations(getCrmObservations(previous), incoming.motive, incoming.notes);
    }
    const changed = !previous || ["status", "observations"].some((field) => next[field] !== previous[field]);
    if (!changed) {
      counts.unchanged += 1;
      continue;
    }
    records[id] = { ...next, updatedAt };
    counts.imported += 1;
  }
  return { records, counts, sheetName: selected.name, headerRow: headerIndex + 1, issues };
}
