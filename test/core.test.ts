import { describe, expect, it } from "vitest";
import { parseEq, parseExpr, ParseError } from "../src/parse";
import { show, showEq } from "../src/ast";
import { solve, showSol, sameSides } from "../src/linear";
import { Q } from "../src/q";
import { checkWork } from "../src/diagnose";

describe("Q", () => {
  it("reduces and parses", () => {
    expect(Q.of(6, -4).toString()).toBe("-3/2");
    expect(Q.parse("2.5")!.toString()).toBe("5/2");
    expect(Q.parse("-7/4")!.toString()).toBe("-7/4");
    expect(Q.parse("abc")).toBeNull();
  });
});

describe("parse + show round trip", () => {
  const cases: [string, string][] = [
    ["3(x+2) = 2x - 5", "3(x + 2) = 2x - 5"],
    ["-(x-4) + 7 = 3", "-(x - 4) + 7 = 3"],
    ["x/3 + 2 = 5", "x/3 + 2 = 5"],
    ["2x/3 = 4", "2x/3 = 4"],
    ["-2x = 8", "-2x = 8"],
    ["5 - 3x = -x + 1", "5 - 3x = -x + 1"],
    ["−4(x − 1) = 12", "-4(x - 1) = 12"],
    ["x = 12/3", "x = 12/3"],
    ["1x = 4", "x = 4"],
  ];
  for (const [src, out] of cases) it(src, () => expect(showEq(parseEq(src))).toBe(out));
  it("re-parses its own output identically", () => {
    for (const [src] of cases) {
      const once = showEq(parseEq(src));
      expect(showEq(parseEq(once))).toBe(once);
    }
  });
});

describe("parse errors", () => {
  it.each(["3x + 2", "3x = 2 = 1", "3y = 2x", "3(x+1 = 2", "x = 4/0", "= 4"])("%s", (s) => {
    expect(() => parseEq(s)).toThrow(ParseError);
  });
});

describe("other letters", () => {
  it("reads n, t and fraction coefficients", () => {
    expect(showSol(solve(parseEq("13n + 196 = 391")))).toBe("x = 15");
    expect(showSol(solve(parseEq("7 - 1/2n = 18")))).toBe("x = -22");
    expect(showSol(solve(parseEq("t - 24 = 23t")))).toBe("x = -12/11");
  });
});

describe("solve", () => {
  it.each([
    ["3(x+2) = 2x - 5", "x = -11"],
    ["x/3 + 2 = 5", "x = 9"],
    ["2x + 1 = 2x + 1", "every number"],
    ["2x + 1 = 2x + 3", "no solution"],
    ["-(x-4) + 7 = 3", "x = 8"],
    ["2x/3 = 4", "x = 6"],
  ])("%s", (s, want) => expect(showSol(solve(parseEq(s)))).toBe(want));
  it("rejects x times x", () => expect(() => solve(parseEq("x(x+1) = 2"))).toThrow());
});

describe("sameSides", () => {
  it("matches after simplifying each side or swapping", () => {
    expect(sameSides(parseEq("3x + 6 = 11"), parseEq("6 + 3x = 11"))).toBe(true);
    expect(sameSides(parseEq("3x + 6 = 11"), parseEq("11 = 3x + 6"))).toBe(true);
    expect(sameSides(parseEq("3x + 6 = 11"), parseEq("3x = 5"))).toBe(false);
  });
  it("show handles negatives", () => expect(show(parseExpr("-x + -3"))).toBe("-x - 3"));
});

describe("input a student can paste by accident", () => {
  it("refuses a line too long to check instead of freezing the page", () => {
    expect(() => parseEq("x = " + "1+".repeat(5000) + "1")).toThrow(/too long/);
  });
  it("checks the longest line it accepts within a second", () => {
    const long = "x = " + "1+".repeat(57) + "1";
    const t = performance.now();
    checkWork([parseEq("x + 1 = 60"), parseEq(long)]);
    checkWork([parseEq(long), parseEq("x = 9")]);
    expect(performance.now() - t).toBeLessThan(1000);
  });
  it("says what is wrong with a lone dot", () => {
    expect(() => parseEq("x = .")).toThrow(/dot needs a number/);
  });
});
