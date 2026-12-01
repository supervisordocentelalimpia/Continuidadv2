// @vitest-environment jsdom
import { expect, it } from "vitest";
import { buildReportPageImage } from "./reportPdf.js";

it("serializa como SVG válido la página HTML del PDF directo", () => {
  const page = document.createElement("article");
  page.className = "report-page";
  page.innerHTML = '<img src="data:image/png;base64,AA==" alt="Sede &amp; equipo"><br><p>Jos&eacute; &amp; Ana</p><svg viewBox="0 0 20 20"><rect width="10" height="10"></rect></svg>';
  const { url, width, height } = buildReportPageImage(page, ".report-page{color:#FF00FF}");
  const prefix = "data:image/svg+xml;charset=utf-8,";
  expect(url.startsWith(prefix)).toBe(true);
  const xml = decodeURIComponent(url.slice(prefix.length));
  const parsed = new DOMParser().parseFromString(xml, "image/svg+xml");
  expect(parsed.querySelector("parsererror")).toBeNull();
  expect(parsed.documentElement.namespaceURI).toBe("http://www.w3.org/2000/svg");
  expect(parsed.documentElement.getAttribute("viewBox")).toBe(`0 0 ${width} ${height}`);
  expect(parsed.querySelector("foreignObject img").getAttribute("alt")).toBe("Sede & equipo");
  expect(parsed.querySelector("foreignObject br").namespaceURI).toBe("http://www.w3.org/1999/xhtml");
  expect(parsed.querySelector("foreignObject p").textContent).toBe("José & Ana");
  expect(parsed.querySelector("foreignObject rect").namespaceURI).toBe("http://www.w3.org/2000/svg");
  expect(parsed.querySelector("foreignObject style").textContent).toContain("#FF00FF");
  expect(page.style.height).toBe("");
});
