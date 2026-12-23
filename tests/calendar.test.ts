import { describe, expect, test } from "bun:test";
import {
  SESSION_2027,
  SUBJECT_EXAM_DATE,
  daysBetween,
  daysUntil,
  epochDay,
  studyDaysRemaining,
  subjectExamDate,
} from "../src/calendar.ts";
import { fixture } from "./fixtures.ts";

const golden = fixture("calendar");

describe("2027 session dates", () => {
  test("match the official CKE communique", () => {
    expect(SESSION_2027.writtenStart).toBe("2027-05-04");
    expect(SESSION_2027.writtenEnd).toBe("2027-05-24");
    expect(SESSION_2027.oralStart).toBe("2027-05-06");
    expect(SESSION_2027.oralEnd).toBe("2027-05-31");
    expect(SESSION_2027.results).toBe("2027-07-09");
  });

  test("match the shared fixture", () => {
    expect(SESSION_2027).toEqual(golden.session);
    expect(SUBJECT_EXAM_DATE).toEqual(golden.subjectExamDate);
  });
});

describe("daysUntil", () => {
  for (const c of golden.daysUntil) {
    test(`${c.reference} -> ${c.milestone} = ${c.expected}`, () => {
      expect(daysUntil(c.reference, c.milestone)).toBe(c.expected);
    });
  }

  test("rejects an unknown milestone", () => {
    expect(() => daysUntil("2027-01-01", "wyniki" as never)).toThrow();
  });
});

describe("studyDaysRemaining", () => {
  for (const c of golden.studyDaysRemaining) {
    test(`${c.reference} -> ${c.target} minus ${c.blackout.length} = ${c.expected}`, () => {
      expect(studyDaysRemaining(c.reference, c.target, c.blackout)).toBe(c.expected);
    });
  }

  test("counts the target day and skips the reference day", () => {
    expect(studyDaysRemaining("2027-05-01", "2027-05-02")).toBe(1);
    expect(studyDaysRemaining("2027-05-01", "2027-05-01")).toBe(0);
  });
});

describe("subjectExamDate", () => {
  test("returns the published slots", () => {
    expect(subjectExamDate("polski")).toBe("2027-05-04");
    expect(subjectExamDate("matematyka")).toBe("2027-05-05");
  });

  test("raises instead of guessing an unpublished subject", () => {
    expect(() => subjectExamDate("filozofia")).toThrow(/no published exam date/);
  });
});

describe("date parsing", () => {
  test("rejects malformed input", () => {
    expect(() => epochDay("4 maja 2027")).toThrow();
    expect(() => epochDay("2027-13-01")).toThrow();
  });

  test("is DST-free", () => {
    // 2027-03-28 is the European clock change; the gap must still be one day.
    expect(daysBetween("2027-03-27", "2027-03-28")).toBe(1);
  });
});
