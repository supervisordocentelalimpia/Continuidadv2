import { buildFrequencyReportHtml } from "./reportGenerator.js";

import {
  PATTERN_BLUE_DATA_URL,
  PATTERN_PASTEL_DATA_URL,
  getReportSite,
} from "./reportAssets.js";

import {
  REPORT_CATEGORY_COLORS,
} from "./reportData.js";

import { getReportFrequencyTheme } from "./reportFrequencyPalette.js";

const BLUE = "#09458A";
const BLUE2 = "#155EA8";
const PASTEL = "#FCF8F5";
const PASTEL_DARK = "#F4EFEB";
const RED = "#E61C29";
const RED_DARK = "#B41620";
const INK = "#17324D";
const MUTED = "#64748B";

const asText = (value) => String(value ?? "");

const formatEvaluatedPeriod = (value = "") => {
  const clean = String(value || "")
    .trim()
    .replace(/^PER[IÍ]ODO\s*/i, "")
    .trim();
  return clean ? `Período ${clean}` : "Período actual";
};

const studentRows = (students = [], extra = null) =>
  students.map((student) => [
    asText(student?.name || "N/A"),
    asText(student?.id || student?.idOriginal || "N/A"),
    asText(student?.category || "N/A"),
    asText(student?.levelNorm || student?.level || "N/A"),
    asText(student?.scheduleBlock || student?.schedule || "N/A"),
    ...(extra ? extra(student) : []),
  ]);

const sectionTitle = (text) => ({
  text,
  fontSize: 16,
  bold: true,
  color: BLUE,
  margin: [0, 8, 0, 8],
});

const smallTable = (headers, rows, widths = undefined) => ({
  table: {
    headerRows: 1,
    widths: widths || headers.map(() => "*"),
    body: [
      headers.map((header) => ({ text: header, bold: true, color: INK, fillColor: "#E9EFF6", fontSize: 7 })),
      ...(rows.length ? rows.map((row) => row.map((cell) => ({ text: asText(cell), fontSize: 6.5, color: INK }))) : [[{ text: "Sin casos", colSpan: headers.length, alignment: "center", color: MUTED, fontSize: 8 }, ...Array(headers.length - 1).fill({})]]),
    ],
  },
  layout: {
    hLineColor: () => "#D9E2EC",
    vLineColor: () => "#E5ECF2",
    paddingLeft: () => 4,
    paddingRight: () => 4,
    paddingTop: () => 3,
    paddingBottom: () => 3,
  },
  margin: [0, 0, 0, 10],
});

const kpi = (label, value, detail, color = BLUE) => ({
  stack: [
    { text: label.toUpperCase(), fontSize: 7, bold: true, color: MUTED, characterSpacing: 0.5 },
    { text: asText(value), fontSize: 24, bold: true, color, margin: [0, 3, 0, 2] },
    { text: detail, fontSize: 7.5, color: MUTED, lineHeight: 1.2 },
  ],
  margin: [8, 8, 8, 8],
});

const buildStaticChartCanvas = (data = []) => {
  const plotX = 25;
  const plotY = 12;
  const plotW = 470;
  const plotH = 150;
  const gap = 4;
  const barSlot = plotW / Math.max(1, data.length);
  const barW = Math.max(4, barSlot - gap);
  const max = Math.max(1, ...data.map((row) => row.total || 0));
  const canvas = [];

  for (let step = 0; step <= 4; step += 1) {
    const value = Math.round((max / 4) * step);
    const y = plotY + plotH - (value / max) * plotH;
    canvas.push({ type: "line", x1: plotX, y1: y, x2: plotX + plotW, y2: y, lineColor: "#DCE6EF", lineWidth: 0.5 });
  }

  data.forEach((row, index) => {
    const x = plotX + index * barSlot + gap / 2;
    let used = 0;
    ["Adultos", "Niños", "Jóvenes"].forEach((category) => {
      const value = row[category] || 0;
      if (!value) return;
      const h = (value / max) * plotH;
      canvas.push({
        type: "rect",
        x,
        y: plotY + plotH - used - h,
        w: barW,
        h,
        color: REPORT_CATEGORY_COLORS[category],
        lineColor: REPORT_CATEGORY_COLORS[category],
        r: 1,
      });
      used += h;
    });
  });

  return canvas;
};

export function buildFrequencyReportPdfDefinition(report, actionPlans = []) {
  const { accent, dark } = getReportFrequencyTheme(report.frequency);
  const previousPeriod = report.metadata?.previousPeriods?.join(" · ") || "Período anterior";
  const evaluatedPeriod = formatEvaluatedPeriod(report.metadata?.evaluatedPeriod);
  const site = getReportSite(report.metadata?.siteId);
  const topSchedule = report.analytics?.topScheduleByVolume || {};
  const sectionRows = report.analytics?.sectionRows || [];
  const relevantPlans = (actionPlans || []).filter((plan) => !plan.frequency || plan.frequency === report.frequency);

  const content = [
    {
      stack: [
        { image: site.logoDataUrl, width: 105, margin: [0, 20, 0, 90] },
        { canvas: [{ type: "rect", x: 0, y: 0, w: 70, h: 5, color: accent, lineColor: accent }], margin: [0, 0, 0, 18] },
        { text: "INTERIM / STATUS", fontSize: 30, bold: true, color: "#FFFFFF" },
        { text: "REPORT", fontSize: 44, bold: true, color: "#FFFFFF", margin: [0, -2, 0, 28] },
        {
          columns: [
            { width: "28%", stack: [{ text: "FRECUENCIA", fontSize: 7, color: "#DDEAF7", characterSpacing: 1.2 }, { text: report.frequency, fontSize: 12, bold: true, color: "#FFFFFF", margin: [0, 5, 0, 0] }] },
            { width: "27%", stack: [{ text: "PERÍODO EVALUADO", fontSize: 7, color: "#DDEAF7", characterSpacing: 1.2 }, { text: evaluatedPeriod, fontSize: 11, bold: true, color: "#FFFFFF", margin: [0, 5, 0, 0] }] },
            { width: "45%", stack: [{ text: "SEDE", fontSize: 7, color: "#DDEAF7", characterSpacing: 1.2 }, { text: site.label, fontSize: 11, bold: true, color: "#FFFFFF", margin: [0, 5, 0, 0] }, { text: site.address, fontSize: 6.5, color: "#DDEAF7", margin: [0, 3, 0, 0] }] },
          ],
          columnGap: 10,
        },
      ],
      pageBreak: "after",
    },

    sectionTitle("RESUMEN GENERAL"),
    {
      text: [
        `Para calcular la continuidad y la deserción estudiantil se compara la matrícula del período anterior con las listas SGA suministradas para ${evaluatedPeriod}. Los estudiantes de `,
        { text: "Level 18 en Niños y Jóvenes", bold: true },
        " y los estudiantes de ",
        { text: "Level 20 en Adultos", bold: true },
        " se clasifican como egresados. Se reportan como graduandos y no se contabilizan como pérdida o deserción.",
      ],
      fontSize: 9,
      lineHeight: 1.35,
      color: INK,
      fillColor: "#FFFFFF",
      margin: [0, 0, 0, 10],
    },
    {
      table: {
        widths: ["*", "*"],
        body: [
          [
            kpi("Continuidad estudiantil", `${report.rates.continuity}%`, `${report.totals.reenrolled} estudiantes continuaron de ${report.totals.regularForContinuity} regulares para ${evaluatedPeriod}.`, "#15803D"),
            kpi("Total pérdida", report.totals.lost, `${report.rates.attrition}% de la base regular para continuidad.`, RED_DARK),
          ],
          [
            kpi("Fuga: nuevos vs regulares", `${report.segmentation.level1Lost} / ${report.segmentation.regularLost}`, `Level 01: ${report.rates.newStudentAttrition}% · Regulares: ${report.rates.regularAttrition}%`, "#B45309"),
            kpi("Horario con más fugas", topSchedule.schedule || "N/A", `${topSchedule.lost || 0} fugas en este bloque.`, BLUE),
          ],
          [
            kpi("Alumnos por sección", report.totals.avgDensityRounded, `${report.totals.activeSections} secciones activas.`, "#0369A1"),
            kpi("Graduandos", report.totals.graduates, "Egresados terminales excluidos de la pérdida.", "#4338CA"),
          ],
        ],
      },
      layout: "noBorders",
    },
    { text: `Fuente operativa: listas SGA suministradas · Sede: ${site.label} · Comparación: ${previousPeriod} → ${evaluatedPeriod}`, fontSize: 7, color: MUTED, margin: [0, 8, 0, 0] },
    { text: "", pageBreak: "after" },

    sectionTitle("DESERCIÓN POR NIVEL Y CATEGORÍA"),
    { text: "El gráfico incluye todos los niveles. Los graduandos Level 18 de Niños/Jóvenes y Level 20 de Adultos están excluidos de la deserción.", fontSize: 8.5, color: MUTED, margin: [0, 0, 0, 8] },
    { canvas: buildStaticChartCanvas(report.analytics?.dropoutByCategoryLevel || []), margin: [0, 5, 0, 4] },
    { columns: [
      { text: "● Adultos", color: REPORT_CATEGORY_COLORS.Adultos, fontSize: 8 },
      { text: "● Niños", color: REPORT_CATEGORY_COLORS.Niños, fontSize: 8 },
      { text: "● Jóvenes", color: REPORT_CATEGORY_COLORS.Jóvenes, fontSize: 8 },
    ], margin: [20, 0, 0, 14] },
    { text: "Horario con más fugas", fontSize: 9, bold: true, color: MUTED },
    { text: topSchedule.schedule || "N/A", fontSize: 20, bold: true, color: BLUE, margin: [0, 3, 0, 2] },
    { text: `${topSchedule.lost || 0} estudiantes no continuaron de ${topSchedule.previous || topSchedule.eligible || 0} que debían continuar en ese horario.`, fontSize: 8.5, color: MUTED },
    { text: "", pageBreak: "after" },

    sectionTitle("MOVIMIENTOS Y TRANSICIONES"),
    {
      columns: [
        kpi("Niños → Jóvenes", report.transitions.ninosJovenes, "Transiciones detectadas.", "#15803D"),
        kpi("Niños → Adultos", report.transitions.ninosAdultos, "Transiciones directas.", "#0369A1"),
        kpi("Jóvenes → Adultos", report.transitions.jovenesAdultos, "Transiciones detectadas.", BLUE),
        kpi("Cambios de frecuencia", report.totals.frequencyChanges, "Continuaron en otra frecuencia.", "#B45309"),
      ],
      columnGap: 6,
    },
    sectionTitle("Ingresos Level 01"),
    smallTable(["Estudiante", "ID", "Categoría", "Nivel", "Horario"], studentRows(report.lists.newLevel1), ["*", 62, 55, 35, 80]),
    sectionTitle("Estudiantes no presentes en el período anterior · Level 02+"),
    smallTable(["Estudiante", "ID", "Categoría", "Nivel", "Horario"], studentRows(report.lists.externalLevel2Plus), ["*", 62, 55, 35, 80]),
    { text: "", pageBreak: "after" },

    sectionTitle("ALUMNOS POR SECCIÓN"),
    { columns: [kpi("Promedio por sección", report.totals.avgDensityRounded, "Estudiantes por salón/sección.", BLUE), kpi("Secciones activas", report.totals.activeSections, `Secciones detectadas en las listas de ${evaluatedPeriod}.`, dark)], columnGap: 10, margin: [0, 0, 0, 8] },
    smallTable(
      ["Curso", "Categoría", "Nivel", "Horario", "Teacher", "Salón", "Alumnos"],
      sectionRows.map((row) => [row.courseId, row.category, row.level, row.schedule, row.teacher, row.room, row.students]),
      [45, 55, 32, "*", 58, 36, 38]
    ),
    { text: "", pageBreak: "after" },

    sectionTitle("DESERCIONES / FUGAS"),
    smallTable(["Estudiante", "ID", "Categoría", "Nivel", "Horario"], studentRows(report.lists.lost), ["*", 65, 55, 35, 85]),
    sectionTitle("GRADUANDOS"),
    smallTable(["Estudiante", "ID", "Categoría", "Nivel", "Horario"], studentRows(report.lists.graduates), ["*", 65, 55, 35, 85]),
    { text: "", pageBreak: "after" },

    sectionTitle("ACCIONES DE SUPERVISIÓN DOCENTE"),
    relevantPlans.length
      ? smallTable(
          ["Fecha", "Hallazgo", "Acción", "Responsable", "Seguimiento", "Estado"],
          relevantPlans.map((plan) => [plan.date, plan.finding, plan.action, plan.owner, plan.followUpDate, plan.status]),
          [45, "*", "*", 65, 55, 55]
        )
      : {
          stack: [
            { text: "Hallazgo / prioridad", bold: true, fontSize: 9, color: BLUE, margin: [0, 0, 0, 8] },
            { text: "\n\n\n", fillColor: "#FFFFFF", margin: [0, 0, 0, 10] },
            { text: "Acción", bold: true, fontSize: 9, color: BLUE, margin: [0, 0, 0, 8] },
            { text: "\n\n\n", fillColor: "#FFFFFF", margin: [0, 0, 0, 10] },
            { text: "Responsable / seguimiento", bold: true, fontSize: 9, color: BLUE, margin: [0, 0, 0, 8] },
            { text: "\n\n", fillColor: "#FFFFFF" },
          ],
        },
  ];

  return {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [36, 62, 36, 42],
    defaultStyle: { font: "Roboto", color: INK },
    background: (currentPage, pageSize) => {
      if (currentPage === 1) {
        return [
          { canvas: [{ type: "rect", x: 0, y: 0, w: pageSize.width, h: pageSize.height, color: BLUE2, lineColor: BLUE2 }] },
          { image: PATTERN_BLUE_DATA_URL, width: pageSize.width, height: pageSize.height - 48, opacity: 0.48 },
          { canvas: [{ type: "rect", x: 0, y: pageSize.height - 48, w: pageSize.width, h: 48, color: PASTEL_DARK, lineColor: PASTEL_DARK }] },
        ];
      }
      return [
        { canvas: [{ type: "rect", x: 0, y: 0, w: pageSize.width, h: pageSize.height, color: PASTEL, lineColor: PASTEL }] },
        { image: PATTERN_PASTEL_DATA_URL, width: pageSize.width, height: pageSize.height - 85, opacity: 0.8, margin: [0, 55, 0, 0] },
      ];
    },
    header: (currentPage, pageCount, pageSize) => {
      if (currentPage === 1) return null;
      return {
        margin: [0, 0, 0, 0],
        stack: [
          { canvas: [{ type: "rect", x: 0, y: 0, w: pageSize.width, h: 46, color: BLUE, lineColor: BLUE }] },
          {
            columns: [
              { text: "INTERIM / STATUS REPORT", color: "#FFFFFF", bold: true, fontSize: 9, margin: [36, -35, 0, 0] },
              { text: `${report.frequency} · ${site.label}`, color: "#FFFFFF", bold: true, fontSize: 8, alignment: "right", margin: [0, -35, 36, 0] },
            ],
          },
        ],
      };
    },
    footer: (currentPage, pageCount, pageSize) => {
      if (currentPage === 1) return null;
      return {
        margin: [0, 0, 0, 0],
        stack: [
          { canvas: [
            { type: "rect", x: 0, y: 0, w: pageSize.width, h: 13, color: RED_DARK, lineColor: RED_DARK },
            { type: "rect", x: 0, y: 13, w: pageSize.width, h: 13, color: RED, lineColor: RED },
          ] },
          { text: String(currentPage), color: "#FFFFFF", bold: true, fontSize: 8, alignment: "right", margin: [0, -19, 36, 0] },
        ],
      };
    },
    content,
    info: {
      title: `Interim Status Report - ${report.frequency}`,
      subject: "Continuidad estudiantil",
      author: site.name,
    },
  };
}


const SVG_NS = "http://www.w3.org/2000/svg";
const XHTML_NS = "http://www.w3.org/1999/xhtml";
const A4_WIDTH_PX = Math.round(210 * 96 / 25.4);
const A4_HEIGHT_PX = Math.round(297 * 96 / 25.4);
const RENDER_TIMEOUT_MS = 10000;

const abortError = () => Object.assign(new Error("La generación del reporte fue cancelada."), { name: "AbortError" });

const throwIfAborted = (signal) => {
  if (signal?.aborted) throw abortError();
};

const waitForFrameLoad = (iframe, { signal, timeoutMs = RENDER_TIMEOUT_MS } = {}) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(abortError());

  const finish = (error) => {
    clearTimeout(timeout);
    iframe.removeEventListener("load", onLoad);
    iframe.removeEventListener("error", onError);
    signal?.removeEventListener("abort", onAbort);
    if (error) reject(error);
    else resolve();
  };
  const onLoad = () => {
    // Ignora el load inicial de about:blank antes de que srcdoc esté listo.
    if (iframe.contentDocument?.querySelector(".report-page")) finish();
  };
  const onError = () => finish(new Error("No se pudo cargar el HTML del reporte."));
  const onAbort = () => finish(abortError());
  const timeout = setTimeout(() => finish(new Error("El reporte tardó demasiado en renderizarse.")), timeoutMs);
  iframe.addEventListener("load", onLoad);
  iframe.addEventListener("error", onError);
  signal?.addEventListener("abort", onAbort, { once: true });
});

const waitForImage = (image, { signal, timeoutMs = RENDER_TIMEOUT_MS } = {}) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(abortError());
  if (image.complete) {
    if (image.naturalWidth > 0) return resolve();
    return reject(new Error("No se pudo cargar una imagen del reporte."));
  }

  const finish = (error) => {
    clearTimeout(timeout);
    image.removeEventListener("load", onLoad);
    image.removeEventListener("error", onError);
    signal?.removeEventListener("abort", onAbort);
    if (error) reject(error);
    else resolve();
  };
  const onLoad = () => finish(image.naturalWidth > 0 ? undefined : new Error("La imagen del reporte no contiene datos."));
  const onError = () => finish(new Error("No se pudo cargar una imagen del reporte."));
  const onAbort = () => finish(abortError());
  const timeout = setTimeout(() => finish(new Error("Una imagen del reporte tardó demasiado en cargarse.")), timeoutMs);
  image.addEventListener("load", onLoad);
  image.addEventListener("error", onError);
  signal?.addEventListener("abort", onAbort, { once: true });
});

export const waitForDocumentImages = async (doc, options = {}) => {
  throwIfAborted(options.signal);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener("abort", onAbort, { once: true });
  try {
    await Promise.all(Array.from(doc.images || []).map((image) => waitForImage(image, {
      ...options,
      signal: controller.signal,
    })));
  } finally {
    controller.abort();
    options.signal?.removeEventListener("abort", onAbort);
  }
};

const assertPageFitsA4 = (pageElement) => {
  const rect = pageElement.getBoundingClientRect();
  const height = Math.max(rect.height, pageElement.scrollHeight);
  const width = Math.max(rect.width, pageElement.scrollWidth);
  if (height > A4_HEIGHT_PX + 2 || width > A4_WIDTH_PX + 2) {
    throw new Error("El contenido del reporte requiere más espacio que una página A4. Usa la impresión del navegador para conservarlo completo.");
  }
};

/**
 * Serializa un árbol XML real. outerHTML produce etiquetas HTML como <img>
 * o <br> que no son XML válido dentro de foreignObject.
 */
export const serializeReportPageSvg = (pageElement, styleText) => {
  assertPageFitsA4(pageElement);
  const sourceDoc = pageElement.ownerDocument;
  const xml = sourceDoc.implementation.createDocument(SVG_NS, "svg", null);
  const svg = xml.documentElement;
  svg.setAttribute("width", String(A4_WIDTH_PX));
  svg.setAttribute("height", String(A4_HEIGHT_PX));
  svg.setAttribute("viewBox", `0 0 ${A4_WIDTH_PX} ${A4_HEIGHT_PX}`);

  const foreignObject = xml.createElementNS(SVG_NS, "foreignObject");
  foreignObject.setAttribute("width", String(A4_WIDTH_PX));
  foreignObject.setAttribute("height", String(A4_HEIGHT_PX));
  const wrapper = xml.createElementNS(XHTML_NS, "div");
  wrapper.setAttribute("style", `width:${A4_WIDTH_PX}px;height:${A4_HEIGHT_PX}px;margin:0;padding:0;background:#fff;color:#17324D;font-family:Inter,Arial,Helvetica,sans-serif;`);

  const style = xml.createElementNS(XHTML_NS, "style");
  style.textContent = `${styleText}\n.report-page{margin:0!important;box-shadow:none!important;width:210mm!important;height:297mm!important;min-height:297mm!important;}`;
  const clone = xml.importNode(pageElement, true);
  clone.style.margin = "0";
  clone.style.boxShadow = "none";
  wrapper.append(style, clone);
  foreignObject.append(wrapper);
  svg.append(foreignObject);

  const Serializer = sourceDoc.defaultView?.XMLSerializer || globalThis.XMLSerializer;
  return new Serializer().serializeToString(xml);
};

const renderHtmlPageToPng = async (pageElement, styleText, { signal, scale = 1.5 } = {}) => {
  throwIfAborted(signal);
  const svg = serializeReportPageSvg(pageElement, styleText);
  // Chromium considera contaminado un canvas al dibujar este foreignObject
  // desde blob:. Un SVG autónomo como data: conserva la captura exportable.
  const imageSource = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const image = new Image();
  let canvas;

  try {
    image.src = imageSource;
    await waitForImage(image, { signal });
    throwIfAborted(signal);

    canvas = document.createElement("canvas");
    canvas.width = Math.round(A4_WIDTH_PX * scale);
    canvas.height = Math.round(A4_HEIGHT_PX * scale);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("No se pudo crear el lienzo para el PDF.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.drawImage(image, 0, 0, A4_WIDTH_PX, A4_HEIGHT_PX);
    return canvas.toDataURL("image/png");
  } finally {
    image.removeAttribute("src");
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
};

/**
 * Captura el diseño HTML a tamaño A4. Si el contenido excede una página,
 * rechaza la captura para que la impresión del navegador pueda paginarlo
 * completo, en lugar de recortar estudiantes o planes de acción.
 */
export async function buildExactFrequencyReportPdfDefinition(report, actionPlans = [], { signal } = {}) {
  throwIfAborted(signal);
  if (typeof document === "undefined" || typeof window === "undefined") {
    return buildFrequencyReportPdfDefinition(report, actionPlans);
  }

  const site = getReportSite(report.metadata?.siteId);
  const html = buildFrequencyReportHtml(report, actionPlans);
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.left = "-20000px";
  iframe.style.top = "0";
  iframe.style.width = "1200px";
  iframe.style.height = "1123px";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";

  try {
    const loaded = waitForFrameLoad(iframe, { signal });
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    await loaded;

    const doc = iframe.contentDocument;
    if (!doc) throw new Error("No se pudo preparar el HTML para el PDF.");
    doc.body.dataset.reportCapture = "true";
    await waitForDocumentImages(doc, { signal });
    const chartRoot = doc.getElementById("dropoutChart");
    if (chartRoot && !chartRoot.querySelector("svg")) {
      throw new Error("No se pudo dibujar el gráfico del reporte.");
    }

    const pages = Array.from(doc.querySelectorAll(".report-page"));
    if (!pages.length) throw new Error("No se encontraron páginas para exportar.");
    pages.forEach(assertPageFitsA4);

    const styleText = Array.from(doc.querySelectorAll("style"))
      .map((style) => style.textContent || "")
      .join("\n");

    const images = [];
    for (const page of pages) {
      images.push(await renderHtmlPageToPng(page, styleText, { signal }));
    }

    const a4Width = 595.28;
    const a4Height = 841.89;

    return {
      pageSize: "A4",
      pageOrientation: "portrait",
      pageMargins: [0, 0, 0, 0],
      content: images.map((image, index) => ({
        image,
        width: a4Width,
        height: a4Height,
        margin: [0, 0, 0, 0],
        pageBreak: index < images.length - 1 ? "after" : undefined,
      })),
      info: {
        title: `Interim Status Report - ${report.frequency}`,
        subject: "Continuidad estudiantil",
        author: `${site.name} · Supervisión Docente`,
      },
    };
  } finally {
    iframe.remove();
  }
}
