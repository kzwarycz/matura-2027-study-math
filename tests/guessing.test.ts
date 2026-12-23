import { describe, expect, test } from "bun:test";
import {
  breakEvenProbability,
  effectiveOptions,
  expectedValueOfGuessing,
  fairPenalty,
  guessDecision,
} from "../src/guessing.ts";
import { close, fixture } from "./fixtures.ts";

const golden = fixture("guessing");

describe("p > 1/K threshold", () => {
  for (const c of golden.thresholds) {
    test(`K=${c.options}: fair penalty ${c.fairPenalty}, break-even ${c.breakEvenProbability}`, () => {
      expect(close(fairPenalty(c.options), c.fairPenalty)).toBe(true);
      expect(close(breakEvenProbability(c.fairPenalty), c.breakEvenProbability)).toBe(true);
      // The whole point: with a fair penalty the break-even probability is 1/K.
      expect(close(c.breakEvenProbability, 1 / c.options)).toBe(true);
    });
  }

  test("blind guessing breaks even exactly", () => {
    for (const k of [2, 3, 4, 5]) {
      expect(close(expectedValueOfGuessing(1 / k, fairPenalty(k)), 0)).toBe(true);
    }
  });

  test("a hair above 1/K is already positive", () => {
    expect(expectedValueOfGuessing(0.26, fairPenalty(4))).toBeGreaterThan(0);
    expect(expectedValueOfGuessing(0.24, fairPenalty(4))).toBeLessThan(0);
  });
});

describe("guessDecision", () => {
  for (const [i, c] of golden.decisions.entries()) {
    test(`case ${i}: K=${c.options}, eliminated=${c.eliminated}`, () => {
      const got = guessDecision(c.options, c) as unknown as Record<string, number | boolean>;
      for (const [key, want] of Object.entries(c.expected as Record<string, any>)) {
        if (typeof want === "boolean") expect(got[key]).toBe(want);
        else expect(close(got[key] as number, want)).toBe(true);
      }
    });
  }

  test("eliminating distractors flips a break-even item to worth guessing", () => {
    expect(guessDecision(4).shouldGuess).toBe(false);
    expect(guessDecision(4, { eliminated: 1 }).shouldGuess).toBe(true);
  });

  test("no penalty means always guess", () => {
    expect(guessDecision(5, { penalty: 0 }).shouldGuess).toBe(true);
    expect(breakEvenProbability(0)).toBe(0);
  });
});

describe("effectiveOptions", () => {
  test("cannot eliminate the correct answer", () => {
    expect(effectiveOptions(4, 3)).toBe(1);
    expect(() => effectiveOptions(4, 4)).toThrow(/correct one stays/);
  });

  test("rejects nonsense input", () => {
    expect(() => effectiveOptions(0)).toThrow(/>= 1/);
    expect(() => effectiveOptions(4, -1)).toThrow(/non-negative/);
    expect(() => fairPenalty(1)).toThrow(/at least 2/);
    expect(() => expectedValueOfGuessing(1.2, 0.5)).toThrow(/0-1/);
    expect(() => expectedValueOfGuessing(0.5, -1)).toThrow(/>= 0/);
  });
});
