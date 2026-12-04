import { normalizeStudentId } from "./continuidad.js";

export const CRM_STATUS = Object.freeze({
  PENDING: "Pendiente de contacto",
  NO_REPLY: "No contestó",
  INTERESTED: "Interesado",
  INTENDS_TO_ENROLL: "Va a realizar el proceso de inscripción",
  NEXT_ENROLLMENT: "Próximo proceso de inscripción",
  FOLLOW_UP: "En seguimiento",
  REENROLLED: "Reinscrito",
  NOT_CONTINUING: "No se va a inscribir",
  NOT_INTERESTED: "No está interesado",
  HIGHER_LEVELS: "Niveles superiores",
});

export const CRM_STATUSES = Object.freeze(Object.values(CRM_STATUS));

export const DEFAULT_CRM_STATUS = CRM_STATUS.PENDING;

const normalizedText = (value) => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");

const STATUS_ALIASES = new Map([
  ...CRM_STATUSES.map((status) => [normalizedText(status), status]),
  ["pendiente", CRM_STATUS.PENDING],
  ["engestion", CRM_STATUS.FOLLOW_UP],
  ["rescatado", CRM_STATUS.REENROLLED],
  ["perdidadefinitiva", CRM_STATUS.NOT_CONTINUING],
  ["contactadosinrespuesta", CRM_STATUS.NO_REPLY],
  ["confirmoreinscripcion", CRM_STATUS.INTENDS_TO_ENROLL],
  ["nocontinuara", CRM_STATUS.NOT_CONTINUING],
  ["nosevaninscribir", CRM_STATUS.NOT_CONTINUING],
  ["elproximoprocesodeinscripcion", CRM_STATUS.NEXT_ENROLLMENT],
  ["nodemostrointereres", CRM_STATUS.NOT_INTERESTED],
  ["nodemostrointeres", CRM_STATUS.NOT_INTERESTED],
]);

const asRecord = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const statusValue = (value) => value && typeof value === "object" ? value.status : value;

/** Strict validation for imports; unknown values are never silently accepted. */
export const normalizeCrmStatus = (value) => STATUS_ALIASES.get(normalizedText(value)) || null;

/** Missing status defaults to pending; an unknown stored label stays visible. */
export const getCrmStatus = (record) => {
  const rawStatus = String(statusValue(record) ?? "").trim();
  return normalizeCrmStatus(rawStatus) || rawStatus || DEFAULT_CRM_STATUS;
};

/**
 * Append distinct observation blocks without losing existing text. Used for
 * legacy Motivo/Notas columns, whose blank cells are not deletion requests.
 */
export const mergeCrmObservations = (...values) => {
  let combined = "";
  for (const value of values) {
    const text = String(value ?? "").replace(/\r\n?/g, "\n").trim();
    if (!text || `\n\n${combined}\n\n`.includes(`\n\n${text}\n\n`)) continue;
    combined = combined ? `${combined}\n\n${text}` : text;
  }
  return combined;
};

/**
 * Presence of observations is authoritative, including an explicit empty
 * string. Clearing it in the UI must not resurrect old motive/notes fields.
 */
export const getCrmObservations = (record) => {
  const source = asRecord(record);
  if (Object.prototype.hasOwnProperty.call(source, "observations")) {
    return String(source.observations ?? "");
  }
  return mergeCrmObservations(source.motive, source.notes);
};

/** Canonical immutable copy; migration preserves metadata and its timestamp. */
export const migrateCrmRecord = (record) => {
  const source = asRecord(record);
  const { motive: _motive, notes: _notes, ...rest } = source;
  // Preserve unknown stored values for review; the importer rejects new ones.
  const status = getCrmStatus(source);
  return { ...rest, status, observations: getCrmObservations(source) };
};

export const migrateCrmRecords = (records) => Object.fromEntries(
  Object.entries(asRecord(records)).map(([id, record]) => [id, migrateCrmRecord(record)]),
);

export const isCrmContacted = (record) => {
  const status = normalizeCrmStatus(statusValue(record));
  return status !== null && status !== DEFAULT_CRM_STATUS && status !== CRM_STATUS.HIGHER_LEVELS;
};
export const isCrmIntendsToEnroll = (record) => normalizeCrmStatus(statusValue(record)) === CRM_STATUS.INTENDS_TO_ENROLL;
export const isCrmReenrolled = (record) => normalizeCrmStatus(statusValue(record)) === CRM_STATUS.REENROLLED;

/**
 * Follow-up metrics only. An intention is not an enrollment and changing a
 * CRM status does not alter academic continuity calculated from the PDFs.
 * Contacted means a contact attempt/progress was recorded, even without reply.
 * Higher levels is context, so it does not demonstrate a contact attempt.
 */
export const getCrmMetrics = (students = [], records = {}) => {
  const source = asRecord(records);
  const byStatus = Object.fromEntries(CRM_STATUSES.map((status) => [status, 0]));
  let contactedCount = 0;
  let intentionCount = 0;
  let reenrolledCount = 0;
  let unknownCount = 0;
  for (const student of students) {
    const id = normalizeStudentId(student?.idNorm || student?.id);
    const record = Object.prototype.hasOwnProperty.call(source, id) ? source[id] : undefined;
    const rawStatus = String(record?.status ?? "").trim();
    const status = normalizeCrmStatus(rawStatus);
    if (rawStatus && !status) {
      unknownCount += 1;
      continue;
    }
    byStatus[status || DEFAULT_CRM_STATUS] += 1;
    if (isCrmContacted(record)) contactedCount += 1;
    if (isCrmIntendsToEnroll(record)) intentionCount += 1;
    if (isCrmReenrolled(record)) reenrolledCount += 1;
  }
  return {
    byStatus, contactedCount, intentionCount, reenrolledCount, unknownCount,
    winBackRate: contactedCount > 0 ? Math.round((reenrolledCount / contactedCount) * 100) : null,
  };
};
