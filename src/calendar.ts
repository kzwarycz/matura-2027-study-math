/**
 * CKE 2027 Matura session calendar and countdown arithmetic.
 *
 * All functions take the reference date as an argument; none of them reads the
 * system clock, so results are reproducible.
 */

/** ISO calendar date, `YYYY-MM-DD`. */
export type IsoDate = string;

/**
 * Official 2027 session dates (CKE communiqué of 2026-08-20).
 *
 * Written: 4-24 May 2027. Oral: 6-31 May 2027. Results: 9 July 2027.
 */
export const SESSION_2027 = {
  writtenStart: "2027-05-04",
  writtenEnd: "2027-05-24",
  oralStart: "2027-05-06",
  oralEnd: "2027-05-31",
  results: "2027-07-09",
} as const;

export type Milestone = keyof typeof SESSION_2027;

/**
 * First-day subject slots of the written session that the CKE communiqué fixes
 * explicitly. Only these three are published as a stable per-subject mapping;
 * any other subject raises rather than guessing a date.
 */
export const SUBJECT_EXAM_DATE: Readonly<Record<string, IsoDate>> = {
  polski: "2027-05-04",
  matematyka: "2027-05-05",
  "jezyk-obcy": "2027-05-06",
};

const DAY_MS = 86_400_000;

/** Days since the Unix epoch for an ISO date, in UTC (no DST, no local offset). */
export function epochDay(date: IsoDate): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new RangeError(`expected YYYY-MM-DD, got ${JSON.stringify(date)}`);
  }
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new RangeError(`not a calendar date: ${date}`);
  return ms / DAY_MS;
}

/** Whole days from `reference` to `target`; negative once `target` has passed. */
export function daysBetween(reference: IsoDate, target: IsoDate): number {
  return epochDay(target) - epochDay(reference);
}

/** Whole days from `reference` to a named 2027 milestone. */
export function daysUntil(reference: IsoDate, milestone: Milestone): number {
  const target = SESSION_2027[milestone];
  if (target === undefined) throw new RangeError(`unknown milestone: ${milestone}`);
  return daysBetween(reference, target);
}

/**
 * Study days left in `(reference, target]` after removing a caller-supplied
 * blackout list (holidays, trips, anything not available for study).
 *
 * The reference day itself is excluded — it is assumed to be already underway —
 * and the target day is included. Blackout dates outside the window, and
 * duplicates, are ignored. Returns 0 once the target has passed.
 */
export function studyDaysRemaining(
  reference: IsoDate,
  target: IsoDate,
  blackout: readonly IsoDate[] = [],
): number {
  const from = epochDay(reference);
  const to = epochDay(target);
  if (to <= from) return 0;
  const blocked = new Set<number>();
  for (const day of blackout) {
    const d = epochDay(day);
    if (d > from && d <= to) blocked.add(d);
  }
  return to - from - blocked.size;
}

/** Published exam date for a subject, or a raise if the subject has no fixed slot. */
export function subjectExamDate(subject: string): IsoDate {
  const date = SUBJECT_EXAM_DATE[subject];
  if (date === undefined) {
    const known = Object.keys(SUBJECT_EXAM_DATE).join(", ");
    throw new RangeError(`no published exam date for ${subject}; known: ${known}`);
  }
  return date;
}
