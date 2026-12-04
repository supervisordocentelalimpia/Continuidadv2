import { describe, expect, it } from "vitest";
import { getExcelFileName, getExportDate } from "./exportClients.js";

describe("nombres y fechas de las exportaciones", () => {
  it("conserva la fecha de Caracas cuando UTC ya pasó a otro día", () => {
    const instant = new Date("2026-12-05T02:30:00Z");
    expect(getExportDate(instant)).toBe("2026-12-04");
    expect(getExcelFileName(["SABATINO"], instant)).toBe("Continuidad_2026-12-04_SABATINO.xlsx");
  });

  it("identifica todas las frecuencias del archivo sin atribuirlo a una sola", () => {
    const instant = new Date("2026-12-04T16:30:00Z");
    expect(getExcelFileName(["SABATINO", "LUNES"], instant)).toBe("Continuidad_2026-12-04_Varias_frecuencias.xlsx");
    expect(getExcelFileName(["SABATINO", "SABATINO"], instant)).toBe("Continuidad_2026-12-04_SABATINO.xlsx");
    expect(getExcelFileName(["Miércoles y viernes"], instant)).toBe("Continuidad_2026-12-04_Miercoles_y_viernes.xlsx");
    expect(getExcelFileName([], instant)).toBe("Continuidad_2026-12-04_Sin_frecuencia.xlsx");
  });
});
