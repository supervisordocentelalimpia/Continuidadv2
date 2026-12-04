// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { buildFrequencyReportData } from "./reportData.js";
import { buildFrequencyReportHtml } from "./reportGenerator.js";
import { serializeReportPageSvg, waitForDocumentImages } from "./reportPdf.js";

const report = () => buildFrequencyReportData({ oldStudents: [], newStudents: [] }, "MARTES Y JUEVES");
const reportDocument = (plans = []) => new DOMParser().parseFromString(buildFrequencyReportHtml(report(), plans), "text/html");

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("captura del reporte como SVG", () => {
  it("conserva imágenes, saltos de línea y CSS como XML válido", () => {
    const doc = reportDocument();
    const page = doc.querySelector(".cover-page");
    const paragraph = doc.createElement("p");
    paragraph.innerHTML = "Antes<br>Después &amp; <strong>énfasis</strong>";
    page.append(paragraph);
    const css = `${doc.querySelector("style").textContent}\n.probe::before{content:"<>&";}`;

    const xml = new DOMParser().parseFromString(serializeReportPageSvg(page, css), "image/svg+xml");

    expect(xml.querySelector("parsererror")).toBeNull();
    expect(xml.querySelector("img").namespaceURI).toBe("http://www.w3.org/1999/xhtml");
    expect(xml.querySelector("img").getAttribute("src")).toMatch(/^data:image\//);
    expect(xml.querySelector("br")).not.toBeNull();
    expect(xml.querySelector("p").textContent).toBe("AntesDespués & énfasis");
    expect(xml.querySelector("style").textContent).toContain('.probe::before{content:"<>&";}');
    expect(xml.documentElement.getAttribute("viewBox")).toBe("0 0 794 1123");
  });

  it("rechaza una página de acciones extensa en vez de recortarla", () => {
    const notes = Array.from({ length: 60 }, (_, index) => `<p>Seguimiento ${index + 1}</p>`).join("");
    const doc = reportDocument([{ frequency: "MARTES Y JUEVES", finding: "Hallazgo", action: "Acción", notes }]);
    const page = doc.querySelector(".actions-page").closest(".report-page");
    // jsdom no calcula el diseño: representamos una altura medida por el navegador.
    Object.defineProperty(page, "scrollHeight", { value: 1800 });

    expect(page.textContent).toContain("Seguimiento 60");
    expect(() => serializeReportPageSvg(page, doc.querySelector("style").textContent)).toThrow(/impresión del navegador/);
    expect(page.textContent).toContain("Seguimiento 60");
  });

  it("separa el diseño móvil de impresión y permite paginar contenido largo", () => {
    const css = reportDocument().querySelector("style").textContent;
    expect(css).toContain("@media screen and (max-width:900px)");
    expect(css).toContain("body:not([data-report-capture]) .kpi-grid");
    const printStyles = css.slice(css.indexOf("@media print"), css.indexOf("@media screen"));
    expect(printStyles).toContain("height:auto;overflow:visible");
    expect(printStyles).not.toContain("grid-template-columns:1fr");
  });
});

describe("espera de imágenes del reporte", () => {
  const pendingImage = () => {
    const image = document.createElement("img");
    image.src = "data:image/png;base64,pendiente";
    Object.defineProperty(image, "complete", { value: false, configurable: true });
    document.body.append(image);
    return image;
  };

  it("rechaza una imagen que ya terminó con error", async () => {
    const image = pendingImage();
    Object.defineProperty(image, "complete", { value: true });
    await expect(waitForDocumentImages(document)).rejects.toThrow(/cargar una imagen/);
  });

  it("termina al vencer el plazo y limpia todos los temporizadores", async () => {
    vi.useFakeTimers();
    pendingImage();
    pendingImage();
    const result = expect(waitForDocumentImages(document, { timeoutMs: 25 })).rejects.toThrow(/tardó demasiado/);
    await vi.advanceTimersByTimeAsync(25);
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("permite cancelar sin dejar esperas activas", async () => {
    vi.useFakeTimers();
    pendingImage();
    const controller = new AbortController();
    const result = expect(waitForDocumentImages(document, { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });
});
