/**
 * FSRS-5 scheduling maths and a daily review-load projection.
 *
 * A card is described by its stability `S` (days at which retention has fallen
 * to 90%) and its difficulty `D` (1-10). Retrievability after `t` days is the
 * FSRS-5 forgetting curve
 *
 *     R(t) = (1 + FACTOR * t / S) ^ DECAY
 *
 * with `DECAY = -0.5` and `FACTOR = 0.9 ^ (1 / DECAY) - 1` (19/81), so that
 * `R(S) = 0.9` by construction.
 *
 * Upstream reference: open-spaced-repetition/py-fsrs tag v5.0.0, commit
 * 4daa566f7512c198cfeb8d9f8d6bac9aa6ed560d, file fsrs/fsrs.py.
 *
 * This is a review-load projector, not a learner simulator: it forecasts how
 * many cards fall due per day under one fixed grade, not what anyone remembers.
 *
 * This module implements the long-term scheduler only: initial stability and
 * difficulty, the recall and forget stability updates, difficulty with linear
 * damping and mean reversion, and the interval for a desired retention.
 *
 * shortcut: no learning/relearning steps, no same-day (short-term) stability
 * and no interval fuzz - a load projection over months does not need them.
 * Upgrade if you start projecting the first day of a card's life.
 */

/**
 * FSRS-5 default parameter set (19 weights; the decay is fixed, not a weight).
 *
 * Equal to `DEFAULT_PARAMETERS` in py-fsrs v5.0.0 (commit 4daa566f7512), i.e. the
 * population average fitted by the open-spaced-repetition project - they are not tuned for any one
 * learner. Callers who have their own review history should optimise their own
 * parameters and pass them instead of relying on this vector.
 */
export const DEFAULT_PARAMS: readonly number[] = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
];

/** 1 = again (lapse), 2 = hard, 3 = good, 4 = easy. */
export type Grade = 1 | 2 | 3 | 4;

/** Fixed in FSRS-5; it only became a trainable weight in FSRS-6. */
const DECAY = -0.5;

const INITIAL_STABILITY_MIN = 0.1;
/** Local guard; upstream v5.0.0 has no floor after a review. */
const STABILITY_MIN = 0.001;
const DIFFICULTY_MIN = 1;
const DIFFICULTY_MAX = 10;

export interface CardState {
  stability: number;
  difficulty: number;
}

export class Fsrs {
  readonly params: readonly number[];
  readonly decay = DECAY;
  readonly factor = Math.pow(0.9, 1 / DECAY) - 1;

  constructor(params: readonly number[] = DEFAULT_PARAMS) {
    if (params.length !== 19) {
      throw new RangeError(`FSRS-5 takes 19 parameters, got ${params.length}`);
    }
    if (!params.every((w) => Number.isFinite(w))) {
      throw new RangeError("all FSRS parameters must be finite");
    }
    this.params = params;
  }

  /** Probability of recall `elapsedDays` after the last review. */
  retrievability(stability: number, elapsedDays: number): number {
    if (stability <= 0) throw new RangeError(`stability must be > 0, got ${stability}`);
    const t = Math.max(0, elapsedDays);
    return Math.pow(1 + (this.factor * t) / stability, this.decay);
  }

  /** Whole-day interval that lands on `desiredRetention`, at least 1 day. */
  interval(stability: number, desiredRetention = 0.9): number {
    if (desiredRetention <= 0 || desiredRetention >= 1) {
      throw new RangeError(`desiredRetention must be in (0, 1), got ${desiredRetention}`);
    }
    const days =
      (stability / this.factor) * (Math.pow(desiredRetention, 1 / this.decay) - 1);
    return Math.max(1, Math.round(days));
  }

  /** Stability and difficulty of a card seen for the first time. */
  initialState(grade: Grade): CardState {
    return {
      stability: clamp(this.params[grade - 1]!, INITIAL_STABILITY_MIN, Infinity),
      difficulty: this.initialDifficulty(grade),
    };
  }

  private initialDifficulty(grade: Grade): number {
    const raw = this.params[4]! - Math.exp(this.params[5]! * (grade - 1)) + 1;
    return clamp(raw, DIFFICULTY_MIN, DIFFICULTY_MAX);
  }

  /** Difficulty after a review: linear damping, then mean reversion towards easy. */
  nextDifficulty(difficulty: number, grade: Grade): number {
    const delta = -(this.params[6]! * (grade - 3));
    const damped = difficulty + ((10 - difficulty) * delta) / 9;
    const reverted =
      this.params[7]! * this.initialDifficulty(4) + (1 - this.params[7]!) * damped;
    return clamp(reverted, DIFFICULTY_MIN, DIFFICULTY_MAX);
  }

  /** Stability after a review at retrievability `r`. */
  nextStability(state: CardState, grade: Grade, r: number): number {
    const { stability: s, difficulty: d } = state;
    const next =
      grade === 1
        ? this.forgetStability(d, s, r)
        : this.recallStability(d, s, r, grade);
    return clamp(next, STABILITY_MIN, Infinity);
  }

  private recallStability(d: number, s: number, r: number, grade: Grade): number {
    const hardPenalty = grade === 2 ? this.params[15]! : 1;
    const easyBonus = grade === 4 ? this.params[16]! : 1;
    return (
      s *
      (1 +
        Math.exp(this.params[8]!) *
          (11 - d) *
          Math.pow(s, -this.params[9]!) *
          (Math.exp((1 - r) * this.params[10]!) - 1) *
          hardPenalty *
          easyBonus)
    );
  }

  private forgetStability(d: number, s: number, r: number): number {
    const longTerm =
      this.params[11]! *
      Math.pow(d, -this.params[12]!) *
      (Math.pow(s + 1, this.params[13]!) - 1) *
      Math.exp((1 - r) * this.params[14]!);
    const shortTerm = s / Math.exp(this.params[17]! * this.params[18]!);
    return Math.min(longTerm, shortTerm);
  }

  /** One long-term review: new state plus the interval it earns. */
  review(state: CardState, grade: Grade, elapsedDays: number, desiredRetention = 0.9) {
    const r = this.retrievability(state.stability, elapsedDays);
    const next: CardState = {
      stability: this.nextStability(state, grade, r),
      difficulty: this.nextDifficulty(state.difficulty, grade),
    };
    return { retrievability: r, state: next, interval: this.interval(next.stability, desiredRetention) };
  }
}

export interface ProjectionOptions {
  /** Days to project, inclusive of day 1. */
  horizonDays: number;
  /** Cards already in the deck, with their due day offset from day 0. */
  deck?: readonly (CardState & { dueDay: number })[];
  /** New cards introduced per day, subject to the ceiling. */
  newPerDay?: number;
  /** Cards still to introduce; the projection stops introducing when it runs out. */
  newCardPool?: number;
  /** Maximum reviews (new cards included) the learner can serve per day. */
  dailyCeiling: number;
  /** Grade assumed for every review. Deterministic by design: no sampling. */
  grade?: Grade;
  desiredRetention?: number;
  scheduler?: Fsrs;
}

export interface ProjectionDay {
  day: number;
  /** Cards whose due day has arrived, plus whatever was carried over. */
  pending: number;
  introduced: number;
  reviewed: number;
  /** Pending cards left unserved at the end of the day. */
  backlog: number;
}

export interface Projection {
  days: ProjectionDay[];
  /** First day on which demand exceeded the ceiling, or null if it never did. */
  firstOverloadDay: number | null;
  /** Unserved cards left on the final day. */
  finalBacklog: number;
  /** New cards never introduced because the ceiling was already full. */
  newCardsNotIntroduced: number;
}

/**
 * Project daily review demand against a fixed daily ceiling.
 *
 * Reviews are served oldest-due first; anything above the ceiling carries to
 * the next day as backlog. New cards are introduced only after due reviews have
 * been served, which is what makes the backlog visible: the day on which
 * `firstOverloadDay` falls is the day the schedule stops being servable, and
 * everything after it compounds.
 */
export function projectReviewLoad(options: ProjectionOptions): Projection {
  const {
    horizonDays,
    deck = [],
    newPerDay = 0,
    newCardPool = 0,
    dailyCeiling,
    grade = 3,
    desiredRetention = 0.9,
    scheduler = new Fsrs(),
  } = options;

  if (!Number.isInteger(horizonDays) || horizonDays < 1) {
    throw new RangeError(`horizonDays must be an integer >= 1, got ${horizonDays}`);
  }
  if (!Number.isInteger(dailyCeiling) || dailyCeiling < 0) {
    throw new RangeError(`dailyCeiling must be an integer >= 0, got ${dailyCeiling}`);
  }
  if (newPerDay < 0 || newCardPool < 0) {
    throw new RangeError("newPerDay and newCardPool must be >= 0");
  }

  type Queued = CardState & { dueDay: number; lastReviewDay: number };
  const queue: Queued[] = deck.map((c) => ({ ...c, lastReviewDay: c.dueDay }));
  let remainingNew = newCardPool;
  const days: ProjectionDay[] = [];
  let firstOverloadDay: number | null = null;

  for (let day = 1; day <= horizonDays; day++) {
    const due = queue.filter((c) => c.dueDay <= day).sort((a, b) => a.dueDay - b.dueDay);
    const pending = due.length;
    const served = due.slice(0, dailyCeiling);

    for (const card of served) {
      const elapsed = day - card.lastReviewDay;
      const { state, interval } = scheduler.review(card, grade, elapsed, desiredRetention);
      card.stability = state.stability;
      card.difficulty = state.difficulty;
      card.lastReviewDay = day;
      card.dueDay = day + interval;
    }

    const room = Math.max(0, dailyCeiling - served.length);
    const introduced = Math.min(room, newPerDay, remainingNew);
    remainingNew -= introduced;
    for (let i = 0; i < introduced; i++) {
      const state = scheduler.initialState(grade);
      queue.push({
        ...state,
        lastReviewDay: day,
        dueDay: day + scheduler.interval(state.stability, desiredRetention),
      });
    }

    const backlog = pending - served.length;
    if (backlog > 0 && firstOverloadDay === null) firstOverloadDay = day;
    days.push({ day, pending, introduced, reviewed: served.length + introduced, backlog });
  }

  return {
    days,
    firstOverloadDay,
    finalBacklog: days[days.length - 1]!.backlog,
    newCardsNotIntroduced: remainingNew,
  };
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(Math.max(value, lo), hi);
}
