import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { CRM_STATUSES, CRM_STATUS, normalizeCrmStatus } from "../src/utils/crm.js";
import { oldPdf, textPdf, uploadAnalysis } from "./fixtures.js";

const downloaded = async (page, button, artifactName) => {
  const pending = page.waitForEvent("download", { timeout: 45_000 });
  await button.click();
  const download = await pending;
  expect(await download.failure()).toBeNull();
  await download.saveAs(test.info().outputPath(artifactName || download.suggestedFilename()));
  return { download, buffer: await readFile(await download.path()) };
};

const rowsOf = (workbook, sheet) => {
  const worksheet = workbook.Sheets[sheet];
  const range = XLSX.utils.decode_range(worksheet["!ref"] || "A1");
  // Keep physical column positions even when a blank gutter is outside !ref.
  range.s = { r: 0, c: 0 };
  return XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "", range });
};

test("PDFs reales, métricas, listas, Excel con estilos y retorno del CRM", async ({ page }) => {
  const errors = [];
  const externalRequests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== "127.0.0.1") {
      externalRequests.push(request.url());
    }
  });
  await page.goto("./");
  await uploadAnalysis(page);
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("tbody")).toContainText("BETA FICTICIO");
  await expect(page.locator("tbody")).toContainText("DELTA FICTICIO");

  const { buffer, download } = await downloaded(page, page.getByRole("button", { name: "Excel", exact: true }));
  expect(download.suggestedFilename()).toMatch(/^Continuidad_\d{4}-\d{2}-\d{2}_Varias_frecuencias\.xlsx$/);
  const book = XLSX.read(buffer);
  expect(book.Workbook.Sheets.filter((sheet) => !sheet.Hidden).map((sheet) => sheet.name)).toEqual([
    "Indicadores", "Fuga por nivel", "Fuga por horario", "Fuga por frecuencia", "Calidad de datos", "Lista actual",
  ]);
  const indicators = rowsOf(book, "Indicadores").map((row) => row.slice(1));
  for (const [label, expected] of [
    ["Estudiantes inscritos período anterior", 5], ["Estudiantes inscritos período nuevo", 4],
    ["Estudiantes del período anterior que debían continuar", 4],
    ["Estudiantes reinscritos", 2], ["Estudiantes perdidos", 2], ["Graduandos", 1],
    ["Ingresos Nivel 01", 1], ["Estudiantes no presentes en el período anterior L02+", 1],
    ["Cambios de Frecuencia", 1],
  ]) {
    expect(indicators.find((row) => row[0] === label && typeof row[1] === "number")?.[1], label).toBe(expected);
  }
  const frequencyRows = rowsOf(book, "Fuga por frecuencia").map((row) => row.slice(1));
  const tuesdayThursday = frequencyRows.find((row) => row[0] === "MARTES Y JUEVES");
  expect(tuesdayThursday.slice(1, 4)).toEqual([3, 1, 2]);
  expect(tuesdayThursday[4]).toBeCloseTo(0.333);
  expect(frequencyRows.find((row) => row[0] === "SABATINO").slice(1)).toEqual([1, 1, 0, 1]);

  const styled = new ExcelJS.Workbook();
  await styled.xlsx.load(buffer);
  expect(styled.getWorksheet("Indicadores").getCell("B1").font.color.argb).toBe("FF273591");
  expect(styled.getWorksheet("Lista actual").views[0].state).toBe("frozen");
  expect(styled.getWorksheet("Lista actual").autoFilter).toBeTruthy();
  const expectedHeaders = ["Nombre completo", "Cédula", "Categoría", "Nivel", "Frecuencia", "Horario", "Email", "Teléfono", "Estado CRM", "Observaciones"];
  expect(styled.getWorksheet("Lista actual").getRow(2).values.slice(1)).toEqual(expectedHeaders);
  expect(await page.locator("thead th").allTextContents()).toEqual(expectedHeaders);
  expect(styled.getWorksheet("Indicadores").getRow(10).values.slice(2)).toEqual(["Indicador", "Valor", "Detalle"]);
  expect(styled.getWorksheet("Indicadores").columnCount).toBe(4);
  expect(styled.getWorksheet("Lista actual").columns.map((column) => column.width)).toEqual([34, 19, 12.71, 8.57, 29, 19.14, 33, 19, 18, 62]);
  for (const cell of ["I3", "I4"]) {
    expect(styled.getWorksheet("Lista actual").getCell(cell).dataValidation.formulae).toEqual(["ESTADOS_CRM"]);
  }
  expect(styled.getWorksheet("Opciones CRM").state).toBe("hidden");
  expect(styled.definedNames.getRanges("ESTADOS_CRM").ranges).toEqual([`'Opciones CRM'!$A$2:$A$${CRM_STATUSES.length + 1}`]);
  expect(CRM_STATUSES.map((_, index) => styled.getWorksheet("Opciones CRM").getCell(index + 2, 1).value)).toEqual(CRM_STATUSES);
  expect(await page.getByLabel("Estado CRM de BETA FICTICIO").locator("option").allTextContents()).toEqual(CRM_STATUSES);
  expect(CRM_STATUSES).toEqual([
    "Pendiente de contacto", "No contestó", "En seguimiento", "Ya se va a inscribir",
    "Ya se inscribió", "No se va a inscribir", "No está interesado",
  ]);

  for (const [value, name] of [
    ["nuevosL01", "INGRESO FICTICIO"], ["noPresentesL02", "EXTERNO FICTICIO"], ["graduados", "EGRESO FICTICIO"],
  ]) {
    await page.getByLabel("Lista de estudiantes").selectOption(value);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toContainText(name);
  }
  await page.getByLabel("Contenido de la exportación").selectOption("list");
  const listOnly = await downloaded(page, page.getByRole("button", { name: "Excel", exact: true }));
  expect(XLSX.read(listOnly.buffer).SheetNames).toEqual(["Lista actual"]);
  expect(listOnly.download.suggestedFilename()).toMatch(/_MARTES_Y_JUEVES\.xlsx$/);
  expect(rowsOf(XLSX.read(listOnly.buffer), "Lista actual").flat()).toContain("EGRESO FICTICIO");
  await page.getByLabel("Contenido de la exportación").selectOption("indicators");
  const indicatorsOnly = await downloaded(page, page.getByRole("button", { name: "Excel", exact: true }));
  expect(XLSX.read(indicatorsOnly.buffer).SheetNames).toHaveLength(5);

  // Edita el archivo descargado y vuelve a cargarlo por la interfaz real.
  const list = styled.getWorksheet("Lista actual");
  let header;
  list.eachRow((row) => { if (row.values.includes("Cédula")) header = row; });
  const idColumn = header.values.indexOf("Cédula");
  const statusColumn = header.values.indexOf("Estado CRM");
  const notesColumn = header.values.indexOf("Observaciones");
  let target;
  list.eachRow((row) => { if (row.getCell(idColumn).value === "TEST002") target = row; });
  target.getCell(statusColumn).value = CRM_STATUS.FOLLOW_UP;
  target.getCell(notesColumn).value = "Seguimiento de prueba sin datos personales";
  const edited = Buffer.from(await styled.xlsx.writeBuffer());
  await page.getByLabel("Lista de estudiantes").selectOption("desercion");
  // Mantiene la lectura pendiente para comprobar que una edición concurrente
  // no pueda quedar reemplazada por la importación que empezó antes.
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      File.prototype.arrayBuffer = original;
      return new Promise((resolve) => {
        window.finishCrmRead = async () => resolve(await original.call(this));
      });
    };
  });
  await page.getByLabel("Importar archivo CRM").setInputFiles({ name: "crm-editado.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: edited });
  await expect(page.getByLabel("Estado CRM de BETA FICTICIO")).toBeDisabled();
  await expect(page.getByLabel("Editar observaciones de BETA FICTICIO")).toBeDisabled();
  await expect.poll(() => page.evaluate(() => typeof window.finishCrmRead)).toBe("function");
  await page.evaluate(() => window.finishCrmRead());
  await expect(page.getByRole("status")).toContainText("CRM: 2 fila(s) actualizada(s)");
  await expect(page.getByLabel("Estado CRM de BETA FICTICIO")).toHaveValue(CRM_STATUS.FOLLOW_UP);
  await page.reload();
  await uploadAnalysis(page);
  await expect(page.getByLabel("Estado CRM de BETA FICTICIO")).toHaveValue(CRM_STATUS.FOLLOW_UP);
  await expect(page.locator("tbody tr").filter({ hasText: "BETA FICTICIO" })).toContainText("Seguimiento de prueba sin datos personales");
  await page.getByLabel("Estado CRM de BETA FICTICIO").selectOption(CRM_STATUS.NO_REPLY);
  await page.getByLabel("Editar observaciones de BETA FICTICIO").click();
  await expect(page.getByRole("dialog").getByLabel("Estado CRM")).toHaveValue(CRM_STATUS.NO_REPLY);
  await page.getByRole("dialog").getByLabel("Observaciones").fill("Observación ficticia editada desde la página");
  await page.getByRole("button", { name: "Guardar seguimiento" }).click();
  await page.reload();
  await uploadAnalysis(page);
  await expect(page.getByLabel("Estado CRM de BETA FICTICIO")).toHaveValue(CRM_STATUS.NO_REPLY);
  await expect(page.locator("tbody tr").filter({ hasText: "BETA FICTICIO" })).toContainText("Observación ficticia editada desde la página");
  const withCrm = await downloaded(page, page.getByRole("button", { name: "Excel", exact: true }), "Continuidad_completa_con_CRM_ficticio.xlsx");
  const withCrmBook = XLSX.read(withCrm.buffer);
  expect(withCrmBook.SheetNames).toContain("Lista actual");
  expect(rowsOf(withCrmBook, "Lista actual").find((row) => row[1] === "TEST002")?.slice(8)).toEqual([
    CRM_STATUS.NO_REPLY, "Observación ficticia editada desde la página",
  ]);
  expect(errors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test("migra motivo y notas antiguos, conserva estados desconocidos y permite borrar observaciones", async ({ page }) => {
  await page.goto("./");
  await uploadAnalysis(page);
  await page.getByLabel("Estado CRM de BETA FICTICIO").selectOption(CRM_STATUS.FOLLOW_UP);
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((key) => key.startsWith("continuidad_crm_"));
    if (!key) throw new Error("El seguimiento no creó su almacenamiento local");
    localStorage.setItem(key, JSON.stringify({
      TEST002: { status: "En Gestión", motive: "Horario incompatible", notes: "Nota ficticia heredada", updatedAt: "2026-01-01T12:00:00Z" },
      TEST004: { status: "Estado anterior sin equivalencia", notes: "Segunda nota ficticia" },
    }));
  });
  await page.reload();
  await uploadAnalysis(page);
  await expect(page.getByLabel("Estado CRM de BETA FICTICIO")).toHaveValue(normalizeCrmStatus("En Gestión"));
  const beta = page.locator("tbody tr").filter({ hasText: "BETA FICTICIO" });
  await expect(beta).toContainText("Horario incompatible");
  await expect(beta).toContainText("Nota ficticia heredada");
  await expect(page.getByLabel("Estado CRM de DELTA FICTICIO")).toHaveValue("Estado anterior sin equivalencia");
  await expect(page.getByText("1 estado(s) antiguo(s) requieren revisión antes de contar la gestión.")).toBeVisible();
  await page.getByLabel("Editar observaciones de BETA FICTICIO").click();
  await expect(page.getByRole("dialog").getByLabel("Observaciones")).toHaveValue("Horario incompatible\n\nNota ficticia heredada");
  await page.getByRole("dialog").getByLabel("Observaciones").fill("");
  await page.getByRole("button", { name: "Guardar seguimiento" }).click();
  await page.reload();
  await uploadAnalysis(page);
  await expect(beta).toContainText("Sin observaciones");
  await expect(beta).not.toContainText("Nota ficticia heredada");
  await expect(page.getByLabel("Estado CRM de DELTA FICTICIO")).toHaveValue("Estado anterior sin equivalencia");
  await expect(page.locator("tbody tr").filter({ hasText: "DELTA FICTICIO" })).toContainText("Segunda nota ficticia");
});

test("descargas Word, PDF general, HTML y PDF por frecuencia", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  await uploadAnalysis(page);
  const word = await downloaded(page, page.getByRole("button", { name: "Word", exact: true }));
  expect(word.download.suggestedFilename()).toMatch(/\.docx$/);
  expect(word.buffer.subarray(0, 2).toString()).toBe("PK");
  expect(word.buffer.includes(Buffer.from("word/document.xml"))).toBe(true);
  const generalPdf = await downloaded(page, page.getByRole("button", { name: "PDF", exact: true }));
  expect(generalPdf.buffer.subarray(0, 5).toString()).toBe("%PDF-");
  expect(generalPdf.buffer.length).toBeGreaterThan(5000);

  await page.getByRole("button", { name: "Reportes por frecuencia" }).click();
  await expect(page.getByRole("heading", { name: "Interim / Status Reports" })).toBeVisible();
  const article = page.locator("article").filter({ has: page.getByRole("heading", { name: "MARTES Y JUEVES", exact: true }) });
  await article.getByLabel("Período a evaluar").fill("PRUEBA");
  const html = await downloaded(page, article.getByRole("button", { name: "HTML", exact: true }));
  expect(html.buffer.toString()).toContain("PRUEBA");
  expect(html.buffer.toString()).toContain("data:image/");
  const frequencyPdf = await downloaded(page, article.getByRole("button", { name: "PDF", exact: true }));
  expect(frequencyPdf.buffer.subarray(0, 5).toString()).toBe("%PDF-");
  expect(frequencyPdf.buffer.length).toBeGreaterThan(5000);
  const popupPending = page.waitForEvent("popup");
  await article.getByRole("button", { name: "Ver reporte" }).click();
  const popup = await popupPending;
  await popup.waitForLoadState();
  await expect(popup.locator(".report-page").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("un PDF sin texto muestra un error controlado", async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("PDFs del período anterior").setInputFiles(oldPdf);
  await page.getByLabel("PDFs del período nuevo").setInputFiles({
    name: "vacio-ficticio.pdf", mimeType: "application/pdf", buffer: textPdf([]),
  });
  await page.getByRole("button", { name: /Procesar|Analizar/ }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dashboard de Continuidad" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Procesar|Analizar/ })).toBeEnabled();
});

test("pantalla de carga y planes locales en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Dashboard de Continuidad" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Planes de acción" }).click();
  await expect(page.getByRole("heading", { name: /Planes de acción/i })).toBeVisible();
  await expect(page.locator('[contenteditable="true"]').first()).toBeVisible();
  await page.locator('[contenteditable="true"]').first().fill("Hallazgo ficticio para verificar guardado local");
  await page.locator('[contenteditable="true"]').nth(1).fill("Acción ficticia de seguimiento");
  await page.getByRole("button", { name: "Agregar acción" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.reload();
  await page.getByRole("button", { name: "Planes de acción" }).click();
  await expect(page.locator('article [contenteditable="true"]').first()).toContainText("Hallazgo ficticio para verificar guardado local");
});

test("avisa si el navegador no puede guardar el CRM importado", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("continuidad_crm_")) throw new DOMException("Cuota de prueba", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.goto("./");
  await uploadAnalysis(page);
  const { buffer } = await downloaded(page, page.getByRole("button", { name: "Excel", exact: true }));
  await page.getByLabel("Importar archivo CRM").setInputFiles({
    name: "crm-ficticio.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer,
  });
  await expect(page.getByRole("alert")).toContainText("el navegador no pudo guardarlo");
  await expect(page.getByRole("status")).toContainText("CRM: 2 fila(s) actualizada(s)");
});

test("un plan largo conserva el contenido mediante la impresión de respaldo", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("continuidad_supervision_action_plans_v1", JSON.stringify([{
      id: "plan-ficticio-largo", frequency: "MARTES Y JUEVES", finding: "Hallazgo ficticio",
      action: "Acción ficticia", status: "Pendiente",
      notes: Array.from({ length: 80 }, (_, index) => `<p>Seguimiento ficticio ${index + 1}</p>`).join(""),
    }]));
    window.print = () => {};
  });
  await page.goto("./");
  await uploadAnalysis(page);
  await page.getByRole("button", { name: "Reportes por frecuencia" }).click();
  const article = page.locator("article").filter({ has: page.getByRole("heading", { name: "MARTES Y JUEVES", exact: true }) });
  const pending = page.waitForEvent("popup");
  await article.getByRole("button", { name: "PDF", exact: true }).click();
  const popup = await pending;
  await popup.waitForLoadState();
  await popup.emulateMedia({ media: "print" });
  await expect(popup.getByText("Seguimiento ficticio 80", { exact: true })).toBeVisible();
  const lastPage = popup.locator("article.report-page").filter({ has: popup.locator(".actions-page") });
  await expect(lastPage).toHaveCSS("overflow", "visible");
  expect((await popup.pdf({ format: "A4", printBackground: true })).subarray(0, 5).toString()).toBe("%PDF-");
});
