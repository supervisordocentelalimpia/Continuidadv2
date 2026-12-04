import { FREQUENCY_ORDER, FREQUENCIES } from "./frecuencia.js";
import { normalizeFrequencyFamily } from "./continuidad.js";

/** Uses the engine's eligible/lost cohorts and its one-decimal percentage
 * convention. A frequency change does not turn a retained student into a loss.
 * This module has no spreadsheet or document-library dependency. */
export function buildDropoutFrequencyRows(analysisData) {
  const groups = new Map();
  const groupFor = (student) => {
    const frequency = normalizeFrequencyFamily(
      student?.frequencyBase || student?.frequencyNorm || student?.frequency || ""
    ) || FREQUENCIES.NA;
    if (!groups.has(frequency)) groups.set(frequency, { frequency, eligible: 0, lost: 0 });
    return groups.get(frequency);
  };
  for (const student of analysisData?.lists?.eligible || []) groupFor(student).eligible += 1;
  for (const student of analysisData?.lists?.lost || []) groupFor(student).lost += 1;
  const order = new Map(FREQUENCY_ORDER.map((frequency, index) => [frequency, index]));
  return Array.from(groups.values())
    .sort((left, right) => (order.get(left.frequency) ?? Infinity) - (order.get(right.frequency) ?? Infinity)
      || left.frequency.localeCompare(right.frequency, "es"))
    .map(({ frequency, eligible, lost }) => [
      frequency, eligible, lost, Math.max(eligible - lost, 0),
      eligible > 0 ? Math.round((lost / eligible) * 1000) / 10 : 0,
    ]);
}
