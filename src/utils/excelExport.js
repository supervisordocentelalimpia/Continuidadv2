export const CEVAZ_EXCEL_THEME = Object.freeze({
  blueDark: "FF09458A",
  blue: "FF155EA8",
  redDark: "FFB41620",
  red: "FFE61C29",
  pastel: "FFFCF8F5",
  ink: "FF17324D",
  white: "FFFFFFFF",
  blueLight: "FFEAF0F7",
  border: "FFD8E1EA",
  muted: "FF61758A",
});

const C = CEVAZ_EXCEL_THEME;
const INTEGER_FORMAT = "#,##0";
const DECIMAL_FORMAT = "#,##0.0";
const PERCENT_FORMAT = "0.0%";
const VALID_SCOPES = new Set(["combined", "indicators", "list"]);

const normalizeLabel = (value) => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .trim()
  .toLowerCase();

const textValue = (value) => {
  const text = value == null ? "" : Array.isArray(value) ? value.join(", ") : String(value);
  if (text.length > 32767) {
    throw new Error("Una celda supera el límite de 32.767 caracteres de Excel. Reduce ese texto antes de exportar.");
  }
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
};

// Strings are written as XLSX text cells, never as formula objects. This also
// preserves IDs, leading zeroes, phone prefixes and literal '=...' notes.
const writeText = (cell, value) => {
  cell.value = textValue(value);
  cell.numFmt = "@";
};

const finiteNumber = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value ?? "").trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
};

const writeNumber = (cell, value, format = INTEGER_FORMAT) => {
  const number = finiteNumber(value);
  if (number === null) return writeText(cell, value);
  cell.value = number;
  cell.numFmt = format;
  cell.alignment = { vertical: "middle", horizontal: "right", wrapText: true };
};

// The existing engine/export rows express rates in percentage points (25 or
// '25%'). Store their Excel equivalent 0.25, with a percentage number format.
const writePercentage = (cell, value) => {
  const raw = typeof value === "string" ? value.trim().replace(/%$/, "").trim() : value;
  const number = finiteNumber(raw);
  if (number === null) return writeText(cell, value);
  cell.value = number / 100;
  cell.numFmt = PERCENT_FORMAT;
  cell.alignment = { vertical: "middle", horizontal: "right", wrapText: true };
};

const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

const setRowHeight = (row, widths, minimum = 28) => {
  let lines = 1;
  row.eachCell({ includeEmpty: true }, (cell, column) => {
    const text = String(cell.value ?? "");
    const available = Math.max(8, (widths[column - 1] || 20) - 3);
    const estimated = text.split(/\r?\n/).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / available)), 0);
    lines = Math.max(lines, estimated);
  });
  row.height = Math.min(409, Math.max(minimum, lines * 14 + 10));
};

const band = (sheet, rowNumber, label, columnCount, color = C.blueDark) => {
  if (columnCount > 1) sheet.mergeCells(rowNumber, 1, rowNumber, columnCount);
  const row = sheet.getRow(rowNumber);
  row.height = 25;
  for (let column = 1; column <= columnCount; column += 1) {
    const cell = row.getCell(column);
    cell.fill = fill(color);
    cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: C.white } };
    cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  }
  writeText(row.getCell(1), label);
};

const contextDescription = (context) => [context.siteName, context.evaluatedPeriod]
  .map((value) => String(value ?? "").trim())
  .filter(Boolean)
  .join(" · ");

const initializeSheet = (workbook, { name, title, widths, generatedAt, context, description }) => {
  const sheet = workbook.addWorksheet(name, {
    properties: { defaultRowHeight: 24, tabColor: { argb: name === "Lista actual" ? C.redDark : C.blueDark } },
    pageSetup: {
      paperSize: 9,
      orientation: widths.reduce((sum, width) => sum + width, 0) > 110 ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.15, footer: 0.15 },
    },
    headerFooter: { oddFooter: "&LCEVAZ · Continuidad académica&RPágina &P de &N" },
  });
  sheet.columns = widths.map((width) => ({ width }));
  band(sheet, 1, "CEVAZ · CONTINUIDAD ACADÉMICA", widths.length);
  sheet.mergeCells(2, 1, 2, widths.length);
  const titleCell = sheet.getCell(2, 1);
  writeText(titleCell, title);
  titleCell.font = { name: "Aptos", size: 17, bold: true, color: { argb: C.blueDark } };
  titleCell.alignment = { vertical: "middle", wrapText: true };
  sheet.getRow(2).height = 33;
  const timestamp = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(generatedAt);
  for (const [rowNumber, value] of [
    [3, contextDescription(context)],
    [4, `Generado: ${timestamp} · Hora de Caracas`],
    [5, description || ""],
  ]) {
    sheet.mergeCells(rowNumber, 1, rowNumber, widths.length);
    const cell = sheet.getCell(rowNumber, 1);
    writeText(cell, value);
    cell.font = { name: "Aptos", size: 10, color: { argb: C.muted } };
    cell.alignment = { vertical: "middle", wrapText: true };
    sheet.getRow(rowNumber).height = value ? (rowNumber === 5 ? 31 : 22) : 10;
  }
  return sheet;
};

const tableHeader = (sheet, rowNumber, headers) => {
  const row = sheet.getRow(rowNumber);
  headers.forEach((header, index) => {
    const cell = row.getCell(index + 1);
    writeText(cell, header);
    cell.fill = fill(C.blueDark);
    cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: C.white } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: C.red } } };
  });
  setRowHeight(row, sheet.columns.map((column) => column.width), 34);
};

const styleDataRow = (row, widths, index, sectionStart = false) => {
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: "Aptos", size: 10, color: { argb: C.ink } };
    cell.fill = fill(sectionStart ? C.blueLight : index % 2 ? C.pastel : C.white);
    cell.border = { bottom: { style: "hair", color: { argb: C.border } } };
    cell.alignment = { vertical: "middle", wrapText: true, ...(cell.alignment || {}) };
  });
  setRowHeight(row, widths);
};

const finalizeTable = (sheet, headerRow, columnCount, dataCount) => {
  const lastRow = headerRow + dataCount;
  sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: Math.max(headerRow, lastRow), column: columnCount } };
  sheet.views = [{ state: "frozen", ySplit: headerRow, xSplit: 0, showGridLines: false }];
  sheet.pageSetup.printTitlesRow = `1:${headerRow}`;
  sheet.pageSetup.printArea = `A1:${sheet.getColumn(columnCount).letter}${lastRow}`;
};

const indicatorGroup = (label) => {
  const key = normalizeLabel(label);
  if (/conciliacion|validacion|calidad/.test(key)) return "Control del análisis";
  if (/densidad|horario/.test(key)) return "Secciones y horarios";
  if (/fuga l01|fuga regulares|l01 del periodo|regulares l02/.test(key)) return "Permanencia por nivel";
  if (/graduand|egresad|ingres|no presentes|cambios|→/.test(key)) return "Movimientos del período";
  return "Matrícula y continuidad";
};

const addIndicators = (workbook, rows, options) => {
  const widths = [25, 52, 18, 66];
  const sheet = initializeSheet(workbook, {
    ...options, name: "Indicadores", title: "Indicadores de continuidad", widths,
    description: "Indicadores generales del análisis. La lista exportada conserva sus filtros propios.",
  });
  const summaryLabels = ["Total período anterior", "Total período nuevo", "Total reinscritos", "Total pérdida"];
  const summary = summaryLabels.map((label) => rows.find((row) => normalizeLabel(row[0]) === normalizeLabel(label)));
  band(sheet, 6, "RESUMEN DEL ANÁLISIS", widths.length, C.redDark);
  summary.forEach((entry, index) => {
    const label = sheet.getCell(7, index + 1);
    writeText(label, entry?.[0] || summaryLabels[index]);
    label.fill = fill(C.blueLight);
    label.font = { name: "Aptos", size: 10, bold: true, color: { argb: C.blueDark } };
    label.alignment = { vertical: "middle", wrapText: true, horizontal: "center" };
    const value = sheet.getCell(8, index + 1);
    if (entry) writeNumber(value, entry[1]);
    else writeText(value, "Sin dato");
    value.fill = fill(C.pastel);
    value.font = { name: "Aptos", size: 21, bold: true, color: { argb: index === 3 ? C.redDark : C.blueDark } };
    value.alignment = { vertical: "middle", horizontal: "center" };
  });
  sheet.getRow(7).height = 31;
  sheet.getRow(8).height = 37;
  sheet.getRow(9).height = 10;
  const headerRow = 10;
  tableHeader(sheet, headerRow, ["Área", "Indicador", "Valor", "Detalle"]);
  let previousGroup = "";
  rows.forEach((values, index) => {
    const row = sheet.getRow(headerRow + index + 1);
    const group = indicatorGroup(values[0]);
    writeText(row.getCell(1), group);
    writeText(row.getCell(2), values[0]);
    writeNumber(row.getCell(3), values[1], /densidad/.test(normalizeLabel(values[0])) ? DECIMAL_FORMAT : INTEGER_FORMAT);
    if (typeof values[2] === "string" && /^[+-]?\d+(?:\.\d+)?\s*%$/.test(values[2].trim())) {
      writePercentage(row.getCell(4), values[2]);
    } else writeText(row.getCell(4), values[2]);
    styleDataRow(row, widths, index, group !== previousGroup);
    row.getCell(1).font = { name: "Aptos", size: 10, bold: true, color: { argb: C.blueDark } };
    previousGroup = group;
  });
  finalizeTable(sheet, headerRow, widths.length, rows.length);
};

const addDataSheet = (workbook, { name, title, headers, rows, widths, numeric = [], percent = [], ...options }) => {
  const sheet = initializeSheet(workbook, { name, title, widths, ...options });
  const headerRow = 6;
  tableHeader(sheet, headerRow, headers);
  rows.forEach((values, index) => {
    const row = sheet.getRow(headerRow + index + 1);
    headers.forEach((_, column) => {
      const cell = row.getCell(column + 1);
      if (percent.includes(column)) writePercentage(cell, values[column]);
      else if (numeric.includes(column)) writeNumber(cell, values[column]);
      else writeText(cell, values[column]);
    });
    styleDataRow(row, widths, index);
  });
  finalizeTable(sheet, headerRow, headers.length, rows.length);
  return sheet;
};

const listColumnWidth = (header) => {
  const label = normalizeLabel(header);
  if (/notas/.test(label)) return 62;
  if (/motivo/.test(label)) return 36;
  if (/estudiante|nombre/.test(label)) return 34;
  if (/email|correo/.test(label)) return 33;
  if (/frecuencia|horario|cambio/.test(label)) return 29;
  if (/estatus|estado/.test(label)) return 23;
  if (/categoria/.test(label)) return 21;
  if (/cedula|telefono/.test(label)) return 19;
  return Math.max(16, Math.min(30, String(header).length + 4));
};

/**
 * Creates a styled, editable workbook. Downloading is deliberately left to
 * the caller (workbook.xlsx.writeBuffer() + saveAs). Business values are inputs.
 */
export async function buildContinuityWorkbook({
  indicatorRows = [], dropoutLevelRows = [], dropoutScheduleRows = [],
  dropoutFrequencyRows = [], qualityRows = [], list = {}, scope = "combined",
  generatedAt = new Date(), context = {},
} = {}) {
  if (!VALID_SCOPES.has(scope)) throw new Error("El alcance de exportación no es válido.");
  const date = generatedAt instanceof Date ? new Date(generatedAt) : new Date(generatedAt);
  if (!Number.isFinite(date.getTime())) throw new Error("La fecha de exportación no es válida.");
  const imported = await import("exceljs");
  const ExcelJS = imported.default || imported;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CEVAZ";
  workbook.title = "Continuidad académica";
  workbook.subject = contextDescription(context);
  workbook.created = date;
  workbook.modified = date;
  const options = { generatedAt: date, context };

  if (scope !== "list") {
    addIndicators(workbook, indicatorRows, options);
    addDataSheet(workbook, {
      ...options, name: "Fuga por nivel", title: "Fuga por nivel", headers: ["Nivel", "Pérdidas"],
      rows: dropoutLevelRows, widths: [26, 22], numeric: [1],
    });
    addDataSheet(workbook, {
      ...options, name: "Fuga por horario", title: "Fuga por horario",
      headers: ["Horario", "Debían continuar", "Pérdidas", "Reinscritos", "Tasa de fuga"],
      rows: dropoutScheduleRows, widths: [32, 24, 18, 20, 21], numeric: [1, 2, 3], percent: [4],
    });
    addDataSheet(workbook, {
      ...options, name: "Fuga por frecuencia", title: "Fuga por frecuencia",
      headers: ["Frecuencia", "Debían continuar", "Pérdidas", "Reinscritos", "Tasa de fuga"],
      rows: dropoutFrequencyRows, widths: [32, 24, 18, 20, 21], numeric: [1, 2, 3], percent: [4],
    });
    addDataSheet(workbook, {
      ...options, name: "Calidad de datos", title: "Control de calidad de los datos",
      headers: ["Nº", "Control de calidad"], rows: qualityRows, widths: [23, 100], numeric: [0],
    });
  }

  if (scope !== "indicators") {
    const headers = list.headers?.length ? list.headers : ["Información"];
    const rows = Array.isArray(list.rows) ? list.rows : [];
    const statusColumn = headers.findIndex((header) => /^(estatus|estado|status)( crm)?$/.test(normalizeLabel(header)));
    let description = [
      `Registros: ${rows.length}`,
      list.filterDescription || "Sin filtros adicionales",
    ].join(" · ");
    if (statusColumn >= 0) description += "\nAl importar, las celdas vacías conservan el seguimiento existente.";
    const sheet = addDataSheet(workbook, {
      ...options, name: "Lista actual", title: list.title || "Lista actual", headers, rows,
      widths: headers.map(listColumnWidth), description,
    });
    if (statusColumn >= 0) {
      for (let index = 0; index < rows.length; index += 1) {
        sheet.getCell(index + 7, statusColumn + 1).dataValidation = {
          type: "list", allowBlank: true,
          formulae: ['"Pendiente,En Gestión,Rescatado,Pérdida Definitiva"'],
          showErrorMessage: true, errorTitle: "Estado CRM", error: "Selecciona uno de los estados de la lista.",
        };
      }
    }
  }
  return workbook;
}

/** Same eligible/lost cohorts and one-decimal rate used by the engine's
 * schedule statistics; frequency changes are not counted as dropouts. */
export { buildDropoutFrequencyRows } from "./continuityExportData.js";
