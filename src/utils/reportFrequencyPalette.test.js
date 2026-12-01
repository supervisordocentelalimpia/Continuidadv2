import { describe, expect, it } from "vitest";

import { normalizeFrequencyFamily } from "./continuidad.js";
import { detectFrequency, FREQUENCIES } from "./frecuencia.js";
import { buildFrequencyReportData, getAvailableReportFrequencies } from "./reportData.js";
import { getReportFrequencyTheme, REPORT_FREQUENCY_PALETTES } from "./reportFrequencyPalette.js";
import { buildFrequencyReportHtml } from "./reportGenerator.js";
import { buildFrequencyReportPdfDefinition } from "./reportPdf.js";

const examples = [
  ["Miércoles Viernes", FREQUENCIES.MIERCOLES_VIERNES, "#FF9900"],
  ["Semi-Intensivo", FREQUENCIES.SEMI_INTENSIVO, "#00B5B5"],
  ["Lunes", FREQUENCIES.LUNES, "#29D589"],
  ["OTROS CURSOS", FREQUENCIES.OTHER_COURSES, "#FFFF00"],
  ["Sábado", FREQUENCIES.SABATINO, "#4A86E8"],
  ["Martes Jueves", FREQUENCIES.MARTES_JUEVES, "#9900FF"],
  ["Intensivo B", FREQUENCIES.INTENSIVO, "#FF00FF"],
];

const student = (frequencyNorm, number) => ({
  id: String(70100001 + number),
  category: "Adultos",
  level: "2",
  frequencyNorm,
});

describe("frecuencias del reporte", () => {
  it.each(examples)("reconoce %s y conserva el acento en HTML y PDF", (label, key, accent) => {
    expect(detectFrequency({ scheduleRaw: label }).frequency).toBe(key);
    expect(normalizeFrequencyFamily(label)).toBe(key);
    expect(REPORT_FREQUENCY_PALETTES[key]).toHaveLength(7);
    const theme = getReportFrequencyTheme(label);
    expect(theme.accent).toBe(accent);

    const data = { oldStudents: [student(label, 0)] };
    const report = buildFrequencyReportData(data, key);
    expect(report.frequency).toBe(key);
    expect(report.totals.previous).toBe(1);
    expect(buildFrequencyReportHtml(report)).toContain(`--accent:${theme.accent}; --frequency-light:${theme.light}; --frequency-dark:${theme.dark};`);
    expect(buildFrequencyReportPdfDefinition(report).content[0].stack[1].canvas[0].color).toBe(accent);
  });

  it("no fusiona Semi Intensivo con Intensivo ni convierte desconocidos en Other Courses", () => {
    const data = {
      oldStudents: examples.map(([label], index) => student(label, index)).concat(student("N/A", 99)),
      newStudents: [student("Intensivo A", 1), student("Intensivo A", 6)],
    };
    expect(new Set(getAvailableReportFrequencies(data))).toEqual(new Set(examples.map(([, key]) => key)));
    expect(getReportFrequencyTheme("Frecuencia sin identificar").accent).toBe("#09458A");
    expect(buildFrequencyReportData(data, FREQUENCIES.SEMI_INTENSIVO).totals.frequencyChanges).toBe(1);
    expect(buildFrequencyReportData(data, FREQUENCIES.INTENSIVO).totals.frequencyChanges).toBe(1);
    expect(normalizeFrequencyFamily("SEMI_INTENSIVO B")).toBe(FREQUENCIES.SEMI_INTENSIVO);
    expect(normalizeFrequencyFamily("Monday, Wednesday & Friday")).toBe(FREQUENCIES.SEMI_INTENSIVO);
  });
});
