import { describe, expect, it } from "vitest";
import { parseEq } from "../src/parse";
import { diagnose, checkWork } from "../src/diagnose";
import { MAL } from "../src/rules";
import { showEq } from "../src/ast";

const d = (a: string, b: string) => diagnose(parseEq(a), parseEq(b));
const ids = (a: string, b: string) => d(a, b).matches.filter((m) => m.strength === "exact").map((m) => m.rule.id);

describe("every mis-rule recognises its own example", () => {
  for (const r of MAL) {
    it(`${r.id}: ${r.example![0]} -> ${r.example![1]}`, () => {
      expect(ids(r.example![0], r.example![1])).toContain(r.id);
    });
  }
});

describe("worked cases", () => {
  it("move without sign change, with tidy in the same line", () => {
    expect(ids("4x - 3 = 2x + 9", "2x = 9 - 3")).toContain("M-move-sign");
  });
  it("distribute-first followed by an ordinary move", () => {
    const r = d("3(x + 2) = 14", "3x = 12");
    const m = r.matches.find((m) => m.rule.id === "M-distribute-first");
    expect(m?.strength).toBe("exact");
    expect(m?.extraSteps).toBe(1);
  });
  it("collision: 3x = 12 -> x = 9 is only sub-coef", () => {
    expect(ids("3x = 12", "x = 9")).toEqual(["M-sub-coef"]);
  });
  it("collision: 2x = 4 -> x = 2? that is correct, so checkWork finds nothing", () => {
    const w = checkWork([parseEq("2x = 4"), parseEq("x = 2")]);
    expect(w.firstWrong).toBe(-1);
  });
  it("collision example: 2x + 2 = 6 -> 4x = 6 ... ", () => {
    // combine-unlike gives 4x = 6; nothing else should give 4x = 6 exactly
    expect(ids("2x + 2 = 6", "4x = 6")).toEqual(["M-combine-unlike"]);
  });
  it("arithmetic slip is told apart from a belief", () => {
    const r = d("2x + 7 = 15", "2x = 9");
    expect(r.slip).not.toBeNull();
    expect(showEq(r.slip!.intended)).toMatch(/2x = 8|x = 4/);
  });
  it("checkWork finds the first wrong line", () => {
    const w = checkWork(["5x + 3 = 2x + 12", "3x + 3 = 12", "3x = 12 + 3", "x = 5"].map((s) => parseEq(s)));
    expect(w.firstWrong).toBe(2);
    expect(w.diagnosis!.matches[0]!.rule.id).toBe("M-move-sign");
  });
});
