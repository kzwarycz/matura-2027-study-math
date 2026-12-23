import { describe, expect, test } from "bun:test";
import { DEFAULT_PARAMS, Fsrs, projectReviewLoad, type Grade } from "../src/fsrs.ts";
import { close, fixture } from "./fixtures.ts";

const golden = fixture("fsrs");
const fsrs = new Fsrs();

describe("FSRS-5 constants", () => {
  test("the default parameter vector matches the fixture", () => {
    expect(DEFAULT_PARAMS.length).toBe(19);
    expect([...DEFAULT_PARAMS]).toEqual(golden.defaultParams);
  });

  test("DECAY = -0.5 and FACTOR = 0.9 ^ (1 / DECAY) - 1", () => {
    expect(close(fsrs.decay, -0.5)).toBe(true);
    expect(close(fsrs.factor, Math.pow(0.9, 1 / fsrs.decay) - 1)).toBe(true);
    expect(close(fsrs.decay, golden.decay)).toBe(true);
    expect(close(fsrs.factor, golden.factor)).toBe(true);
  });

  test("rejects a malformed parameter vector", () => {
    expect(() => new Fsrs([1, 2, 3])).toThrow(/19 parameters/);
    expect(() => new Fsrs(DEFAULT_PARAMS.map(() => NaN))).toThrow(/finite/);
  });
});

describe("forgetting curve", () => {
  for (const c of golden.retrievability) {
    test(`R(${c.elapsedDays}) with S=${c.stability}`, () => {
      expect(close(fsrs.retrievability(c.stability, c.elapsedDays), c.expected)).toBe(true);
    });
  }

  test("R(S) = 0.9 by construction", () => {
    for (const s of [1, 7, 40, 500]) {
      expect(close(fsrs.retrievability(s, s), 0.9, 1e-12)).toBe(true);
    }
  });

  test("is monotone decreasing and starts at 1", () => {
    expect(fsrs.retrievability(10, 0)).toBe(1);
    let previous = 1;
    for (let t = 1; t < 200; t += 7) {
      const r = fsrs.retrievability(10, t);
      expect(r).toBeLessThan(previous);
      previous = r;
    }
  });

  test("negative elapsed days clamp to zero", () => {
    expect(fsrs.retrievability(10, -5)).toBe(1);
  });
});

describe("interval", () => {
  for (const c of golden.intervals) {
    test(`S=${c.stability} at R=${c.desiredRetention} -> ${c.expected} days`, () => {
      expect(fsrs.interval(c.stability, c.desiredRetention)).toBe(c.expected);
    });
  }

  test("a tighter retention target shortens the interval", () => {
    expect(fsrs.interval(100, 0.95)).toBeLessThan(fsrs.interval(100, 0.9));
  });

  test("rejects an impossible retention target", () => {
    expect(() => fsrs.interval(10, 0)).toThrow(/\(0, 1\)/);
    expect(() => fsrs.interval(10, 1)).toThrow(/\(0, 1\)/);
  });
});

describe("state updates", () => {
  for (const c of golden.initialState) {
    test(`initial state for grade ${c.grade}`, () => {
      const state = fsrs.initialState(c.grade as Grade);
      expect(close(state.stability, c.expected.stability)).toBe(true);
      expect(close(state.difficulty, c.expected.difficulty)).toBe(true);
    });
  }

  for (const [i, c] of golden.review.entries()) {
    test(`review ${i}: grade ${c.grade} after ${c.elapsedDays} days`, () => {
      const out = fsrs.review(
        { stability: c.stability, difficulty: c.difficulty },
        c.grade as Grade,
        c.elapsedDays,
      );
      expect(close(out.retrievability, c.expected.retrievability)).toBe(true);
      expect(close(out.state.stability, c.expected.stability)).toBe(true);
      expect(close(out.state.difficulty, c.expected.difficulty)).toBe(true);
      expect(out.interval).toBe(c.expected.interval);
    });
  }

  test("a lapse never raises stability, a success never lowers it", () => {
    const state = { stability: 10, difficulty: 5 };
    expect(fsrs.review(state, 1, 10).state.stability).toBeLessThan(state.stability);
    expect(fsrs.review(state, 3, 10).state.stability).toBeGreaterThan(state.stability);
  });

  test("difficulty stays in 1..10", () => {
    let d = 5;
    for (let i = 0; i < 50; i++) d = fsrs.nextDifficulty(d, 1);
    expect(d).toBeLessThanOrEqual(10);
    expect(d).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 50; i++) d = fsrs.nextDifficulty(d, 4);
    expect(d).toBeGreaterThanOrEqual(1);
  });
});

describe("projectReviewLoad", () => {
  for (const c of golden.projections) {
    test(`${c.name} matches the fixture`, () => {
      const p = projectReviewLoad(c);
      expect(p.firstOverloadDay).toBe(c.expected.firstOverloadDay);
      expect(p.finalBacklog).toBe(c.expected.finalBacklog);
      expect(p.newCardsNotIntroduced).toBe(c.expected.newCardsNotIntroduced);
      expect(p.days).toEqual(c.expected.days);
    });
  }

  test("never serves more than the ceiling", () => {
    const p = projectReviewLoad({
      horizonDays: 40,
      dailyCeiling: 10,
      newPerDay: 50,
      newCardPool: 1000,
    });
    for (const day of p.days) expect(day.reviewed).toBeLessThanOrEqual(10);
    expect(p.newCardsNotIntroduced).toBeGreaterThan(0);
  });

  test("a zero ceiling makes every due card unservable on day one", () => {
    const p = projectReviewLoad({
      horizonDays: 5,
      dailyCeiling: 0,
      deck: [{ stability: 5, difficulty: 5, dueDay: 1 }],
    });
    expect(p.firstOverloadDay).toBe(1);
    expect(p.finalBacklog).toBe(1);
  });

  test("rejects a nonsense horizon or ceiling", () => {
    expect(() => projectReviewLoad({ horizonDays: 0, dailyCeiling: 10 })).toThrow(/horizonDays/);
    expect(() => projectReviewLoad({ horizonDays: 5, dailyCeiling: -1 })).toThrow(/dailyCeiling/);
  });
});
