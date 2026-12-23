import { describe, expect, test } from "bun:test";
import { compositeIndex, marginalRoi, normaliseWeights } from "../src/recruitment.ts";
import { close, fixture } from "./fixtures.ts";

const golden = fixture("recruitment");

describe("compositeIndex", () => {
  for (const c of golden.compositeIndex) {
    test(`${c.profile} = ${c.expected}`, () => {
      expect(close(compositeIndex(golden.scores, golden.profiles[c.profile]), c.expected)).toBe(
        true,
      );
    });
  }

  test("is scale invariant", () => {
    const a = compositeIndex(golden.scores, golden.profiles["stem-politechnika"]);
    const b = compositeIndex(golden.scores, golden.profiles["stem-politechnika-x100"]);
    expect(close(a, b)).toBe(true);
  });

  test("stays on the 0-100 scale", () => {
    const weights = golden.profiles["stem-politechnika"];
    const all100 = Object.fromEntries(Object.keys(weights).map((k) => [k, 100]));
    const all0 = Object.fromEntries(Object.keys(weights).map((k) => [k, 0]));
    expect(close(compositeIndex(all100, weights), 100)).toBe(true);
    expect(compositeIndex(all0, weights)).toBe(0);
  });

  test("weights an extended subject above a basic one", () => {
    const weights = { "matematyka-rozszerzona": 0.7, "polski-podstawowy": 0.3 };
    const strongMath = compositeIndex(
      { "matematyka-rozszerzona": 90, "polski-podstawowy": 50 },
      weights,
    );
    const strongPolish = compositeIndex(
      { "matematyka-rozszerzona": 50, "polski-podstawowy": 90 },
      weights,
    );
    expect(strongMath).toBeGreaterThan(strongPolish);
  });

  test("rejects bad weights and scores", () => {
    expect(() => compositeIndex({ a: 50 }, { a: -1 })).toThrow(/>= 0/);
    expect(() => compositeIndex({ a: 50 }, { a: 0, b: 0 })).toThrow(/positive/);
    expect(() => compositeIndex({ a: 101 }, { a: 1 })).toThrow(/0-100/);
    expect(() => compositeIndex({ b: 50 }, { a: 1 })).toThrow(/no score/);
  });
});

describe("normaliseWeights", () => {
  for (const c of golden.normaliseWeights) {
    test(`${c.profile} sums to 1`, () => {
      const shares = normaliseWeights(golden.profiles[c.profile]);
      for (const [subject, share] of Object.entries(c.expected as Record<string, number>)) {
        expect(close(shares[subject]!, share)).toBe(true);
      }
      expect(close(Object.values(shares).reduce((a, b) => a + b, 0), 1)).toBe(true);
    });
  }
});

describe("marginalRoi", () => {
  for (const [i, c] of golden.marginalRoi.entries()) {
    test(`case ${i} (${c.profile}) matches the fixture`, () => {
      const rows = marginalRoi(golden.profiles[c.profile], c.hoursPerPoint);
      expect(rows.map((r) => r.subject)).toEqual(
        (c.expected as any[]).map((r) => r.subject),
      );
      rows.forEach((row, j) => {
        const want = (c.expected as any[])[j];
        expect(close(row.pointsPerPercent, want.pointsPerPercent)).toBe(true);
        if (want.pointsPerHour !== undefined) {
          expect(close(row.pointsPerHour!, want.pointsPerHour)).toBe(true);
        } else {
          expect(row.pointsPerHour).toBeUndefined();
        }
      });
    });
  }

  test("the derivative is the normalised weight", () => {
    const weights = golden.profiles["med-biol-chem"];
    const shares = normaliseWeights(weights);
    const base = compositeIndex(golden.scores, weights);
    for (const row of marginalRoi(weights)) {
      expect(close(row.pointsPerPercent, shares[row.subject]!)).toBe(true);
      // A +1 point gain in one subject moves the index by exactly that share.
      const bumped = { ...golden.scores, [row.subject]: golden.scores[row.subject] + 1 };
      expect(close(compositeIndex(bumped, weights) - base, row.pointsPerPercent)).toBe(true);
    }
  });

  test("ranks by points per hour once every subject has a cost", () => {
    const rows = marginalRoi({ a: 1, b: 1 }, { a: 4, b: 1 });
    expect(rows.map((r) => r.subject)).toEqual(["b", "a"]);
  });

  test("rejects a non-positive hour cost", () => {
    expect(() => marginalRoi({ a: 1 }, { a: 0 })).toThrow(/> 0/);
  });
});
