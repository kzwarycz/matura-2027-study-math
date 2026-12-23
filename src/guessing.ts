/**
 * Expected value of guessing on a multiple-choice item with negative marking.
 *
 * An item has `K` options, one of them correct. A correct answer scores +1, a
 * wrong answer scores `-penalty`, and abstaining scores 0. With `p` the
 * probability of answering correctly:
 *
 *     EV(guess)   = p - (1 - p) * penalty
 *     EV(abstain) = 0
 *
 * so guessing beats abstaining exactly when
 *
 *     p > penalty / (1 + penalty)
 *
 * The classic "fair" penalty is `1 / (K - 1)`, which makes blind guessing
 * break even: substituting it gives a break-even probability of `1 / K`, i.e.
 * guessing has positive expected value when `p > 1 / K`.
 */

/** The penalty that makes blind guessing break even on a K-option item. */
export function fairPenalty(options: number): number {
  assertOptions(options);
  if (options < 2) throw new RangeError("a fair penalty needs at least 2 options");
  return 1 / (options - 1);
}

/** Expected score of answering with probability `p` of being correct. */
export function expectedValueOfGuessing(p: number, penalty: number): number {
  if (!Number.isFinite(p) || p < 0 || p > 1) {
    throw new RangeError(`p must be a probability 0-1, got ${p}`);
  }
  if (!Number.isFinite(penalty) || penalty < 0) {
    throw new RangeError(`penalty must be finite and >= 0, got ${penalty}`);
  }
  return p - (1 - p) * penalty;
}

/** Expected score of leaving the item blank. Always 0; here for symmetry. */
export function expectedValueOfAbstaining(): number {
  return 0;
}

/**
 * The probability at which guessing and abstaining have equal expected value.
 * 0 when there is no penalty, so any guess is then weakly better than a blank.
 */
export function breakEvenProbability(penalty: number): number {
  if (!Number.isFinite(penalty) || penalty < 0) {
    throw new RangeError(`penalty must be finite and >= 0, got ${penalty}`);
  }
  return penalty / (1 + penalty);
}

/**
 * Options still in play after eliminating `eliminated` distractors. Eliminating
 * distractors raises the blind-guess success rate from 1/K to 1/effectiveK.
 */
export function effectiveOptions(options: number, eliminated = 0): number {
  assertOptions(options);
  if (!Number.isInteger(eliminated) || eliminated < 0) {
    throw new RangeError(`eliminated must be a non-negative integer, got ${eliminated}`);
  }
  if (eliminated > options - 1) {
    throw new RangeError(
      `cannot eliminate ${eliminated} of ${options} options: the correct one stays`,
    );
  }
  return options - eliminated;
}

export interface GuessDecision {
  /** Options still in play. */
  effectiveOptions: number;
  /** Success rate of a blind guess among those, 1 / effectiveOptions. */
  blindProbability: number;
  /** Probability at which guessing stops losing, penalty / (1 + penalty). */
  breakEvenProbability: number;
  expectedValueOfGuessing: number;
  /** True when guessing has strictly higher expected value than a blank. */
  shouldGuess: boolean;
}

/**
 * Whether to guess a K-option item after eliminating `eliminated` distractors.
 *
 * `penalty` defaults to the fair penalty for the *original* K, which is what an
 * exam publishes; elimination changes the odds, not the marking scheme. With
 * `p` omitted the blind-guess rate 1/effectiveOptions is used.
 */
export function guessDecision(
  options: number,
  { eliminated = 0, penalty, p }: { eliminated?: number; penalty?: number; p?: number } = {},
): GuessDecision {
  const k = effectiveOptions(options, eliminated);
  const pen = penalty ?? fairPenalty(options);
  const blind = 1 / k;
  const prob = p ?? blind;
  const ev = expectedValueOfGuessing(prob, pen);
  return {
    effectiveOptions: k,
    blindProbability: blind,
    breakEvenProbability: breakEvenProbability(pen),
    expectedValueOfGuessing: ev,
    shouldGuess: ev > expectedValueOfAbstaining(),
  };
}

function assertOptions(options: number): void {
  if (!Number.isInteger(options) || options < 1) {
    throw new RangeError(`options must be an integer >= 1, got ${options}`);
  }
}
