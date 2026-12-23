/**
 * Composite recruitment index and marginal study ROI.
 *
 * Polish universities score a candidate as a weighted sum of their Matura
 * percentage results:
 *
 *     S = sum_i (w_i * x_i)
 *
 * where `x_i` is the percentage result in subject `i` and `w_i` the faculty
 * weight for that subject. Extended-level ("rozszerzony") subjects usually
 * carry a higher weight than basic level, which is expressed here by giving the
 * extended entry a larger weight in the profile.
 *
 * Faculties publish weights on different scales (some sum to 1, some to 100,
 * some to nothing in particular), so the index is normalised by the weight sum:
 *
 *     S_norm = sum_i (w_i * x_i) / sum_i w_i
 *
 * which keeps the result on the same 0-100 scale as the inputs and makes two
 * profiles comparable.
 */

/** Weight per subject key. Scale is free; only the ratios matter. */
export type WeightProfile = Readonly<Record<string, number>>;

/** Percentage result (0-100) per subject key. */
export type Scores = Readonly<Record<string, number>>;

function weightSum(weights: WeightProfile): number {
  let sum = 0;
  for (const [subject, w] of Object.entries(weights)) {
    if (!Number.isFinite(w) || w < 0) {
      throw new RangeError(`weight for ${subject} must be finite and >= 0, got ${w}`);
    }
    sum += w;
  }
  if (sum <= 0) throw new RangeError("at least one weight must be positive");
  return sum;
}

/** Weights rescaled to sum to 1. Each value is the subject's share of the index. */
export function normaliseWeights(weights: WeightProfile): Record<string, number> {
  const sum = weightSum(weights);
  const out: Record<string, number> = {};
  for (const [subject, w] of Object.entries(weights)) out[subject] = w / sum;
  return out;
}

/**
 * Normalised composite index on a 0-100 scale.
 *
 * Every weighted subject must have a score; a missing one is an error rather
 * than a silent zero, because a silent zero looks like a bad result instead of
 * a bad call.
 */
export function compositeIndex(scores: Scores, weights: WeightProfile): number {
  const shares = normaliseWeights(weights);
  let index = 0;
  for (const [subject, share] of Object.entries(shares)) {
    const x = scores[subject];
    if (x === undefined) throw new RangeError(`no score for weighted subject ${subject}`);
    if (!Number.isFinite(x) || x < 0 || x > 100) {
      throw new RangeError(`score for ${subject} must be a percentage 0-100, got ${x}`);
    }
    index += share * x;
  }
  return index;
}

export interface RoiRow {
  subject: string;
  /** dS/dx: index points gained per +1 percentage point in this subject. */
  pointsPerPercent: number;
  /** Caller's estimate of study hours needed to gain one percentage point. */
  hoursPerPoint?: number;
  /** Index points per study hour, i.e. pointsPerPercent / hoursPerPoint. */
  pointsPerHour?: number;
}

/**
 * Marginal ROI table, best first.
 *
 * The index is linear in every score, so the partial derivative dS/dx_m is just
 * the normalised weight of subject m - there is nothing more to it. The useful
 * output is therefore the ranking, not the derivative: optionally divided by a
 * caller-supplied hours-per-point cost, it answers "which subject returns the
 * most recruitment points per hour of study".
 *
 * Ties are broken by subject name so the order is stable across languages.
 */
export function marginalRoi(
  weights: WeightProfile,
  hoursPerPoint: Readonly<Record<string, number>> = {},
): RoiRow[] {
  const shares = normaliseWeights(weights);
  const rows: RoiRow[] = Object.entries(shares).map(([subject, share]) => {
    const row: RoiRow = { subject, pointsPerPercent: share };
    const hours = hoursPerPoint[subject];
    if (hours !== undefined) {
      if (!Number.isFinite(hours) || hours <= 0) {
        throw new RangeError(`hoursPerPoint for ${subject} must be > 0, got ${hours}`);
      }
      row.hoursPerPoint = hours;
      row.pointsPerHour = share / hours;
    }
    return row;
  });
  // Rank by points per hour where every row has a cost, otherwise by raw weight.
  const byHour = rows.every((r) => r.pointsPerHour !== undefined);
  rows.sort((a, b) => {
    const d = byHour
      ? (b.pointsPerHour as number) - (a.pointsPerHour as number)
      : b.pointsPerPercent - a.pointsPerPercent;
    if (d !== 0) return d;
    // Codepoint order, not locale order: Python's sort must agree with this.
    return a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0;
  });
  return rows;
}
