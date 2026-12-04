// @vitest-environment jsdom

import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReportsPanel from "./ReportsPanel.jsx";
import { buildFrequencyReportData } from "../utils/reportData";

vi.mock("../utils/reportData", () => ({
  getAvailableReportFrequencies: vi.fn(() => ["MARTES Y JUEVES", "LUNES"]),
  buildFrequencyReportData: vi.fn((analysis, frequency) => ({
    frequency,
    metadata: { generatedAt: "2020-01-01T00:00:00.000Z", detectedEndDate: "" },
    rates: { continuity: analysis.continuity },
    totals: { lost: 1, graduates: 2 },
  })),
}));

let container;
let root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  window.localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe("modelos y metadatos de reportes", () => {
  it("reutiliza el cálculo al editar metadatos y fecha cada exportación", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-10T12:00:00Z"));
    const analysis = { continuity: 90 };
    const onDownloadPdf = vi.fn().mockResolvedValue(undefined);
    const render = (analysisData) => root.render(<ReportsPanel analysisData={analysisData} actionPlans={[]} onBack={() => {}} onDownloadPdf={onDownloadPdf} />);

    await act(async () => render(analysis));
    expect(buildFrequencyReportData).toHaveBeenCalledTimes(2);

    await act(async () => {
      const siteSelect = container.querySelector("select");
      siteSelect.value = "LM";
      siteSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(buildFrequencyReportData).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date("2026-01-10T12:05:00Z"));
    await act(async () => {
      const pdfButton = Array.from(container.querySelectorAll("button")).find((button) => button.textContent.trim() === "PDF");
      pdfButton.click();
    });
    expect(onDownloadPdf).toHaveBeenCalledWith(expect.objectContaining({
      rates: { continuity: 90 },
      metadata: expect.objectContaining({ siteId: "LM", generatedAt: "2026-01-10T12:05:00.000Z" }),
    }), []);
    expect(buildFrequencyReportData).toHaveBeenCalledTimes(2);

    await act(async () => render({ continuity: 85 }));
    expect(buildFrequencyReportData).toHaveBeenCalledTimes(4);
    expect(container.textContent).toContain("85%");
  });
});
