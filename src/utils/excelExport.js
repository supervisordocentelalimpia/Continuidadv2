import { CRM_STATUSES } from "./crm.js";

export const CEVAZ_EXCEL_THEME = Object.freeze({
  // User-supplied American Spaces guide colors. Derived pale backgrounds
  // and a slightly darker light-blue header keep text readable on screen.
  blueDark: "FF273591",
  blue: "FF557DBF",
  blueHeader: "FF4C6FB6",
  redDark: "FFCB1334",
  red: "FFD11947",
  pastel: "FFF3F6FB",
  paper: "FFF7F7F3",
  ink: "FF25324A",
  white: "FFFFFFFF",
  blueLight: "FFEBF1FA",
  redLight: "FFFCECEF",
  border: "FFD6DEE9",
  muted: "FF59667A",
});

const C = CEVAZ_EXCEL_THEME;
const INTEGER_FORMAT = "#,##0";
const DECIMAL_FORMAT = "#,##0.0";
const PERCENT_FORMAT = "0.0%";
const TABLE_HEADER_ROW = 2;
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
  const text = textValue(value);
  // A genuinely empty cell stays blank in Excel and Google Sheets, rather
  // than becoming a zero-length entry in the shared-string table.
  cell.value = text === "" ? null : text;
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

// Solid, progressively shaded cells retain their colors when opened in Sheets.
// Unlike an in-cell gradient, these fills do not require a gradient-capable viewer.
const headerColor = (tone, index, count) => {
  const start = tone === "red" ? C.redDark : C.blueDark;
  const end = tone === "red" ? C.red : C.blueHeader;
  const fraction = count > 1 ? index / (count - 1) : 0;
  return "FF" + [2, 4, 6].map((position) => {
    const from = parseInt(start.slice(position, position + 2), 16);
    const to = parseInt(end.slice(position, position + 2), 16);
    return Math.round(from + (to - from) * fraction).toString(16).padStart(2, "0");
  }).join("").toUpperCase();
};

const mergedRowHeight = (value, widths, minimum, fontSize = 10) => {
  const capacity = Math.max(12, widths.reduce((sum, width) => sum + width, 0) - 4) * 10 / fontSize;
  const lines = String(value ?? "").split(/\r?\n/)
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / capacity)), 0);
  return Math.min(409, Math.max(minimum, lines * fontSize * 1.4 + 10));
};

const setRowHeight = (row, widths, minimum = 27.75, startColumn = 1) => {
  let lines = 1;
  let fontSize = 10;
  widths.forEach((width, index) => {
    const cell = row.getCell(startColumn + index);
    const text = String(cell.value ?? "");
    const size = cell.font?.size || 10;
    fontSize = Math.max(fontSize, size);
    const available = Math.max(4, width - 3) * 10 / size;
    const estimated = text.split(/\r?\n/).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / available)), 0);
    lines = Math.max(lines, estimated);
  });
  row.height = Math.min(409, Math.max(minimum, lines * fontSize * 1.35 + 10.5));
};

const band = (sheet, rowNumber, label, columnCount, startColumn = 1) => {
  if (columnCount > 1) sheet.mergeCells(rowNumber, startColumn, rowNumber, startColumn + columnCount - 1);
  const row = sheet.getRow(rowNumber);
  row.height = 24.75;
  for (let column = startColumn; column < startColumn + columnCount; column += 1) {
    const cell = row.getCell(column);
    cell.fill = fill(C.blueLight);
    cell.font = { name: "Aptos", size: 14, bold: true, color: { argb: C.blueDark } };
    cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  }
  writeText(row.getCell(startColumn), label);
};

const contextDescription = (context) => [
  context.siteName,
  context.evaluatedPeriod,
  context.frequency ? `Frecuencia: ${context.frequency}` : "",
]
  .map((value) => String(value ?? "").trim())
  .filter(Boolean)
  .join(" · ");

const workbookTitle = (generatedAt, context) => {
  const fileTitle = String(context.fileName || "").trim().replace(/\.xlsx$/i, "");
  if (fileTitle) {
    const match = fileTitle.match(/^Continuidad_(\d{4}-\d{2}-\d{2})_(.+)$/i);
    return match
      ? `Continuidad · ${match[1]} · ${match[2].replace(/_/g, " ")}`
      : fileTitle.replace(/_/g, " ");
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(generatedAt);
  const part = (type) => parts.find((value) => value.type === type)?.value;
  return `Continuidad · ${part("year")}-${part("month")}-${part("day")} · ${context.frequency || "Análisis general"}`;
};

const initializeSheet = (workbook, { name, title = "", widths, description, tone = "blue", gutter = 0, titleHeight = 30 }) => {
  const accent = tone === "red" ? C.redDark : C.blueDark;
  const startColumn = gutter ? 2 : 1;
  const lastColumn = startColumn + widths.length - 1;
  const sheet = workbook.addWorksheet(name, {
    properties: { defaultRowHeight: 27.75, tabColor: { argb: accent } },
    pageSetup: {
      paperSize: 9,
      orientation: widths.reduce((sum, width) => sum + width, 0) > 110 ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.15, footer: 0.15 },
    },
    headerFooter: {
      // Keep filter/import context available for printing without restoring
      // the extra title rows removed in the user's compact reference.
      oddHeader: description ? `&L${String(description).replace(/&/g, "&&").slice(0, 240)}` : "",
      oddFooter: "&LContinuidad académica&RPágina &P de &N",
    },
  });
  sheet.columns = [...(gutter ? [gutter] : []), ...widths].map((width) => ({ width }));
  if (widths.length > 1) sheet.mergeCells(1, startColumn, 1, lastColumn);
  const titleCell = sheet.getCell(1, startColumn);
  writeText(titleCell, title);
  titleCell.font = { name: "Aptos", size: 13, bold: true, color: { argb: accent } };
  titleCell.alignment = { vertical: "middle", wrapText: true };
  if (title) titleCell.fill = fill(C.paper);
  sheet.getRow(1).height = title ? mergedRowHeight(title, widths, titleHeight, 13) : 9.75;
  return sheet;
};

const generatedTimestamp = (generatedAt) => {
  const timestamp = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(generatedAt);
  return `Generado: ${timestamp} · Hora de Caracas`;
};

const tableHeader = (sheet, rowNumber, headers, widths, tone = "blue", startColumn = 1) => {
  const row = sheet.getRow(rowNumber);
  headers.forEach((header, index) => {
    const cell = row.getCell(startColumn + index);
    writeText(cell, header);
    cell.fill = fill(headerColor(tone, index, headers.length));
    cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: C.white } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: tone === "red" ? C.red : C.blue } } };
  });
  setRowHeight(row, widths, 33.75, startColumn);
};

const styleDataRow = (row, widths, index, tone = "blue", startColumn = 1, minimum = 27.75) => {
  widths.forEach((_, column) => {
    const cell = row.getCell(startColumn + column);
    cell.font = { name: "Aptos", size: 10, color: { argb: C.ink } };
    cell.fill = fill(index % 2 ? (tone === "red" ? C.redLight : C.pastel) : C.white);
    cell.border = { bottom: { style: "hair", color: { argb: C.border } } };
    cell.alignment = { vertical: "middle", wrapText: true, ...(cell.alignment || {}) };
  });
  setRowHeight(row, widths, minimum, startColumn);
};

const finalizeTable = (sheet, headerRow, columnCount, dataCount, startColumn = 1) => {
  const lastRow = headerRow + dataCount;
  const lastColumn = startColumn + columnCount - 1;
  sheet.autoFilter = { from: { row: headerRow, column: startColumn }, to: { row: Math.max(headerRow, lastRow), column: lastColumn } };
  sheet.views = [{ state: "frozen", ySplit: headerRow, xSplit: 0, showGridLines: false }];
  sheet.pageSetup.printTitlesRow = `1:${headerRow}`;
  sheet.pageSetup.printArea = `A1:${sheet.getColumn(lastColumn).letter}${lastRow}`;
};

const addIndicators = (workbook, rows, options) => {
  const widths = [58, 19.86, 76];
  const startColumn = 2;
  const sheet = initializeSheet(workbook, {
    ...options, name: "Indicadores", title: "Indicadores de continuidad", widths, gutter: 2.29,
  });
  for (let row = 2; row <= 9; row += 1) {
    for (let column = 2; column <= 4; column += 1) sheet.getCell(row, column).fill = fill(C.paper);
  }
  for (const [rowNumber, value] of [
    [2, contextDescription(options.context)],
    [3, generatedTimestamp(options.generatedAt)],
  ]) {
    sheet.mergeCells(rowNumber, 2, rowNumber, 4);
    const cell = sheet.getCell(rowNumber, 2);
    writeText(cell, value);
    cell.font = { name: "Aptos", size: 10, color: { argb: C.muted } };
    cell.alignment = { vertical: "middle", wrapText: true };
    sheet.getRow(rowNumber).height = value ? mergedRowHeight(value, widths, 22.5) : 10;
  }
  const summaryCards = [
    { source: "Total período anterior", label: "Estudiantes inscritos período anterior" },
    { source: "Total período nuevo", label: "Estudiantes inscritos período nuevo" },
    { source: "Total reinscritos", label: "Estudiantes reinscritos" },
    { source: "Total pérdida", label: "Estudiantes perdidos", loss: true },
  ];
  band(sheet, 4, "RESUMEN DE MATRÍCULA Y CONTINUIDAD", widths.length, startColumn);
  summaryCards.forEach((card, index) => {
    const entry = rows.find((row) => [card.source, card.label].some((label) => normalizeLabel(row[0]) === normalizeLabel(label)));
    const labelRow = index < 2 ? 5 : 7;
    const firstColumn = index % 2 ? 4 : 2;
    const label = sheet.getCell(labelRow, firstColumn);
    writeText(label, card.label);
    label.fill = fill(card.loss ? C.redDark : C.blueDark);
    label.font = { name: "Aptos", size: 11, bold: true, color: { argb: C.white } };
    label.alignment = { vertical: "middle", wrapText: true, horizontal: "left", indent: 1 };
    const value = sheet.getCell(labelRow + 1, firstColumn);
    if (entry) writeNumber(value, entry[1]);
    else writeText(value, "Sin dato");
    value.fill = fill(card.loss ? C.redLight : C.blueLight);
    value.font = { name: "Aptos", size: 23, bold: true, color: { argb: card.loss ? C.redDark : C.blueDark } };
    value.alignment = { vertical: "middle", horizontal: "right", indent: 1 };
  });
  sheet.getRow(5).height = 27.75;
  sheet.getRow(6).height = 37.5;
  sheet.getRow(7).height = 27.75;
  sheet.getRow(8).height = 37.5;
  sheet.getRow(9).height = 12;
  const headerRow = 10;
  tableHeader(sheet, headerRow, ["Indicador", "Valor", "Detalle"], widths, "blue", startColumn);
  rows.forEach((values, index) => {
    const row = sheet.getRow(headerRow + index + 1);
    const isLoss = /fuga|perdid[ao]|desercion/.test(normalizeLabel(values[0]));
    writeText(row.getCell(2), values[0]);
    writeNumber(row.getCell(3), values[1], /densidad/.test(normalizeLabel(values[0])) ? DECIMAL_FORMAT : INTEGER_FORMAT);
    if (typeof values[2] === "string" && /^[+-]?\d+(?:\.\d+)?\s*%$/.test(values[2].trim())) {
      writePercentage(row.getCell(4), values[2]);
    } else writeText(row.getCell(4), values[2]);
    styleDataRow(row, widths, index, isLoss ? "red" : "blue", startColumn);
    row.getCell(2).font = { ...row.getCell(2).font, bold: true };
    row.getCell(3).font = { ...row.getCell(3).font, bold: true };
    if (isLoss) {
      row.getCell(3).font = { ...row.getCell(3).font, color: { argb: C.redDark } };
    }
  });
  finalizeTable(sheet, headerRow, widths.length, rows.length, startColumn);
};

const addDataSheet = (workbook, { name, title, headers, rows, widths, numeric = [], percent = [], lossColumns = [], tone = "blue", gutter = 0, minimumRowHeight = 27.75, ...options }) => {
  const startColumn = gutter ? 2 : 1;
  const sheet = initializeSheet(workbook, { name, title, widths, tone, gutter, ...options });
  const headerRow = TABLE_HEADER_ROW;
  tableHeader(sheet, headerRow, headers, widths, tone, startColumn);
  rows.forEach((values, index) => {
    const row = sheet.getRow(headerRow + index + 1);
    headers.forEach((_, column) => {
      const cell = row.getCell(startColumn + column);
      if (percent.includes(column)) writePercentage(cell, values[column]);
      else if (numeric.includes(column)) writeNumber(cell, values[column]);
      else writeText(cell, values[column]);
    });
    styleDataRow(row, widths, index, tone, startColumn, minimumRowHeight);
    lossColumns.forEach((column) => {
      row.getCell(startColumn + column).font = { name: "Aptos", size: 10, bold: true, color: { argb: C.redDark } };
    });
    if (name === "Fuga por nivel") {
      row.getCell(startColumn).font = { name: "Aptos", size: 12, bold: true, color: { argb: C.ink } };
      row.getCell(startColumn + 1).font = { name: "Aptos", size: 13, bold: true, color: { argb: C.redDark } };
      row.getCell(startColumn + 1).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      setRowHeight(row, widths, minimumRowHeight, startColumn);
    }
  });
  finalizeTable(sheet, headerRow, headers.length, rows.length, startColumn);
  return sheet;
};

const listColumnWidth = (header) => {
  const label = normalizeLabel(header);
  if (/notas|observaciones/.test(label)) return 62;
  if (/motivo/.test(label)) return 36;
  if (/estudiante|nombre/.test(label)) return 34;
  if (/email|correo/.test(label)) return 33;
  if (/frecuencia|cambio/.test(label)) return 29;
  if (/horario/.test(label)) return 19.14;
  if (/estatus|estado/.test(label)) return 18;
  if (/categoria/.test(label)) return 12.71;
  if (/nivel/.test(label)) return 8.57;
  if (/cedula|telefono/.test(label)) return 19;
  return Math.max(16, Math.min(30, String(header).length + 4));
};

const addCrmValidation = (workbook, sheet, statusColumn, rowCount) => {
  const catalog = workbook.addWorksheet("Opciones CRM", { state: "hidden" });
  catalog.getColumn(1).width = 32;
  writeText(catalog.getCell("A1"), "Estados de seguimiento");
  CRM_STATUSES.forEach((status, index) => writeText(catalog.getCell(index + 2, 1), status));
  // A range preserves commas inside a status as part of the option. An inline
  // comma-separated formula would silently split that label into two states.
  workbook.definedNames.add(`'Opciones CRM'!$A$2:$A$${CRM_STATUSES.length + 1}`, "ESTADOS_CRM");
  for (let index = 0; index < rowCount; index += 1) {
    sheet.getCell(index + TABLE_HEADER_ROW + 1, statusColumn + 1).dataValidation = {
      type: "list", allowBlank: true,
      formulae: ["ESTADOS_CRM"],
      errorStyle: "stop", showErrorMessage: true,
      errorTitle: "Estado CRM", error: "Selecciona uno de los estados de la lista.",
    };
  }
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
  workbook.title = workbookTitle(date, context);
  workbook.subject = contextDescription(context);
  workbook.created = date;
  workbook.modified = date;
  const options = { generatedAt: date, context };

  if (scope !== "list") {
    addIndicators(workbook, indicatorRows, options);
    addDataSheet(workbook, {
      ...options, name: "Fuga por nivel", headers: ["Nivel", "Pérdidas"],
      rows: dropoutLevelRows, widths: [8.57, 30], gutter: 3.43, numeric: [1], tone: "red", lossColumns: [1],
    });
    addDataSheet(workbook, {
      ...options, name: "Fuga por horario",
      headers: ["Horario", "Debían continuar", "Pérdidas", "Reinscritos", "Tasa de fuga"],
      rows: dropoutScheduleRows, widths: [32, 24, 18, 20, 21], gutter: 2.57, numeric: [1, 2, 3], percent: [4], tone: "red", lossColumns: [2, 4],
    });
    addDataSheet(workbook, {
      ...options, name: "Fuga por frecuencia",
      headers: ["Frecuencia", "Debían continuar", "Pérdidas", "Reinscritos", "Tasa de fuga"],
      rows: dropoutFrequencyRows, widths: [32, 24, 18, 20, 21], gutter: 0.86, numeric: [1, 2, 3], percent: [4], tone: "red", lossColumns: [2, 4], minimumRowHeight: 37.5,
    });
    addDataSheet(workbook, {
      ...options, name: "Calidad de datos",
      headers: ["Nº", "Control de calidad"], rows: qualityRows, widths: [6, 100], numeric: [0],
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
      widths: headers.map(listColumnWidth), description, minimumRowHeight: 37.5,
    });
    if (statusColumn >= 0) addCrmValidation(workbook, sheet, statusColumn, rows.length);
  }
  return workbook;
}

/** Same eligible/lost cohorts and one-decimal rate used by the engine's
 * schedule statistics; frequency changes are not counted as dropouts. */
export { buildDropoutFrequencyRows } from "./continuityExportData.js";
