import { FREQUENCIES, normalizeFrequency } from "./frecuencia.js";

// Orden institucional: acento original, de tono más claro a más oscuro.
const swatches = (...colors) => Object.freeze(colors);

export const REPORT_FREQUENCY_PALETTES = Object.freeze({
  [FREQUENCIES.MIERCOLES_VIERNES]: swatches("#FF9900", "#FCE5CD", "#F9CB9C", "#F6B26B", "#E69138", "#B45F06", "#783F04"),
  [FREQUENCIES.SEMI_INTENSIVO]: swatches("#00B5B5", "#E6F4F4", "#B3E1E1", "#80CECE", "#4DBBBB", "#069494", "#057676"),
  [FREQUENCIES.LUNES]: swatches("#29D589", "#B4E3CF", "#8CCFAC", "#76B59A", "#5DA68A", "#388A66", "#0F6B4F"),
  [FREQUENCIES.OTHER_COURSES]: swatches("#FFFF00", "#FFF2CC", "#FFE599", "#FFD966", "#F1C232", "#BF9000", "#7F6000"),
  [FREQUENCIES.SABATINO]: swatches("#4A86E8", "#C9DAF8", "#A4C2F4", "#6D9EEB", "#3C78D8", "#1155CC", "#1C4587"),
  [FREQUENCIES.MARTES_JUEVES]: swatches("#9900FF", "#D9D2E9", "#B4A7D6", "#8E7CC3", "#674EA7", "#351C75", "#20124D"),
  [FREQUENCIES.INTENSIVO]: swatches("#FF00FF", "#EAD1DC", "#D5A6BD", "#C27BA0", "#A64D79", "#741B47", "#4C1130"),
});

const FALLBACK = swatches("#09458A", "#E9EFF6", "#D9E2EC", "#A9BCCF", "#64748B", "#334155", "#17324D");

export function getReportFrequencyTheme(value) {
  const key = normalizeFrequency(value);
  const palette = REPORT_FREQUENCY_PALETTES[key] || FALLBACK;
  const [accent, light, , , , , dark] = palette;

  return { accent, light, dark };
}
