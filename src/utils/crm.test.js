import { describe, expect, it } from "vitest";
import {
  CRM_STATUS, CRM_STATUSES, DEFAULT_CRM_STATUS, getCrmMetrics, getCrmObservations, getCrmStatus,
  isCrmIntendsToEnroll, isCrmReenrolled, migrateCrmRecord, migrateCrmRecords, normalizeCrmStatus,
} from "./crm.js";

describe("modelo CRM común", () => {
  it("normaliza los estados anteriores y las variantes históricas de los menús sin aceptar estados inventados", () => {
    expect(CRM_STATUSES).toHaveLength(10);
    expect(normalizeCrmStatus("Pendiente")).toBe(DEFAULT_CRM_STATUS);
    expect(normalizeCrmStatus("en gestion")).toBe("En seguimiento");
    expect(normalizeCrmStatus("Rescatado")).toBe("Reinscrito");
    expect(normalizeCrmStatus("PERDIDA DEFINITIVA")).toBe("No se va a inscribir");
    expect(normalizeCrmStatus("confirmo reinscripcion")).toBe("Va a realizar el proceso de inscripción");
    expect(normalizeCrmStatus("Contactado, sin respuesta")).toBe("No contestó");
    expect(normalizeCrmStatus("Va a realizar el proceso de inscripcion")).toBe("Va a realizar el proceso de inscripción");
    expect(normalizeCrmStatus("No se van inscribir")).toBe("No se va a inscribir");
    expect(normalizeCrmStatus("El proximo proceso de inscripcion")).toBe("Próximo proceso de inscripción");
    expect(normalizeCrmStatus("No esta interesado")).toBe("No está interesado");
    expect(normalizeCrmStatus("No demostro intereres")).toBe("No está interesado");
    expect(normalizeCrmStatus("No demostró interés")).toBe("No está interesado");
    expect(normalizeCrmStatus("No continuará")).toBe("No se va a inscribir");
    expect(normalizeCrmStatus("Niveles superiores")).toBe("Niveles superiores");
    expect(normalizeCrmStatus("Estado inventado")).toBeNull();
    expect(getCrmStatus(undefined)).toBe(DEFAULT_CRM_STATUS);
    expect(getCrmStatus({ status: "Por revisar" })).toBe("Por revisar");
  });

  it("migra Motivo y Notas sin perder texto ni metadatos y no duplica el contenido al repetir la migración", () => {
    const original = Object.freeze({
      status: "En Gestión", motive: "Horarios", notes: "Primera llamada\nPróximo paso: seguimiento",
      updatedAt: "fecha anterior", extra: "Conservar",
    });
    const migrated = migrateCrmRecord(original);
    expect(migrated).toEqual({
      status: "En seguimiento", observations: "Horarios\n\nPrimera llamada\nPróximo paso: seguimiento",
      updatedAt: "fecha anterior", extra: "Conservar",
    });
    expect(migrateCrmRecord(migrated)).toEqual(migrated);
    expect(original.motive).toBe("Horarios");
    expect(getCrmObservations({ motive: "Mismo texto", notes: "Mismo texto" })).toBe("Mismo texto");
    const records = migrateCrmRecords({ "10001": original });
    expect(records["10001"]).toEqual(migrated);
    expect(records["10001"]).not.toBe(original);
  });

  it("respeta Observaciones editada o vaciada y elimina campos antiguos para que no reaparezcan", () => {
    const legacy = { status: "Pendiente", motive: "Motivo antiguo", notes: "Nota antigua" };
    expect(getCrmObservations({ ...legacy, observations: "Texto corregido" })).toBe("Texto corregido");
    const cleared = migrateCrmRecord({ ...legacy, observations: "" });
    expect(cleared).toEqual({ status: DEFAULT_CRM_STATUS, observations: "" });
    expect(cleared).not.toHaveProperty("motive");
    expect(cleared).not.toHaveProperty("notes");
    expect(getCrmObservations(JSON.parse(JSON.stringify(cleared)))).toBe("");
  });

  it("separa intención, contexto y reinscripción al contar el seguimiento y conserva estados desconocidos para revisión", () => {
    const students = Array.from({ length: 13 }, (_, index) => ({ id: `V-${10001 + index}` }));
    const records = {
      "10002": { status: "Pendiente" },
      "10003": { status: "Contactado, sin respuesta" },
      "10004": { status: "En Gestión" },
      "10005": { status: "Confirmó reinscripción" },
      "10006": { status: "Reinscrito" },
      "10007": { status: "No continuará" },
      "10008": { status: "Rescatado" },
      "10009": { status: "Por revisar" },
      "10010": { status: "Niveles superiores" },
      "10011": { status: "Interesado" },
      "10012": { status: "El proximo proceso de inscripcion" },
      "10013": { status: "No demostro intereres" },
    };
    const metrics = getCrmMetrics(students, records);
    expect(metrics).toMatchObject({ contactedCount: 9, intentionCount: 1, reenrolledCount: 2, winBackRate: 22, unknownCount: 1 });
    expect(metrics.byStatus[DEFAULT_CRM_STATUS]).toBe(2);
    expect(metrics.byStatus.Reinscrito).toBe(2);
    expect(metrics.byStatus[CRM_STATUS.HIGHER_LEVELS]).toBe(1);
    expect(metrics.byStatus[CRM_STATUS.INTERESTED]).toBe(1);
    expect(metrics.byStatus[CRM_STATUS.NEXT_ENROLLMENT]).toBe(1);
    expect(metrics.byStatus[CRM_STATUS.NOT_INTERESTED]).toBe(1);
    expect(isCrmIntendsToEnroll(records["10005"])).toBe(true);
    expect(isCrmReenrolled(records["10005"])).toBe(false);
    expect(getCrmMetrics([{ idNorm: "10005" }], records)).toMatchObject({ contactedCount: 1, intentionCount: 1, reenrolledCount: 0, winBackRate: 0 });
    expect(getCrmMetrics([{ idNorm: "10010" }], records)).toMatchObject({ contactedCount: 0, intentionCount: 0, reenrolledCount: 0, winBackRate: null });
    expect(getCrmMetrics([], records).winBackRate).toBeNull();
    expect(migrateCrmRecord(records["10009"]).status).toBe("Por revisar");
  });
});
