import { describe, expect, it } from "vitest";
import { parseEq } from "../src/parse";
import { showEq } from "../src/ast";
import { solvePath } from "../src/solvepath";
import { predict, chooseProbe, hypsFor, uniform, update, top, infoGain, FAMILIES, rng } from "../src/probe";
import { MAL } from "../src/rules";
import { answerOf } from "../src/solvepath";

const rule = (id: string) => MAL.find((m) => m.id === id)!;

describe("solvePath", () => {
  it.each([
    ["3(x + 2) = 2x - 5", "x = -11"],
    ["x/3 + 2 = 5", "x = 9"],
    ["10 - (x - 4) = 3", "x = 11"],
    ["5x + 3 = 2x + 12", "x = 3"],
    ["-2x = 8", "x = -4"],
  ])("%s ends at %s", (s, end) => {
    const p = solvePath(parseEq(s));
    expect(showEq(p[p.length - 1]!)).toBe(end);
  });
  it("every line keeps the answer", () => {
    const r = rng(7);
    for (const [, gen] of Object.entries(FAMILIES)) for (let i = 0; i < 30; i++) {
      const e = gen(r)!;
      const want = answerOf(e)!.toString();
      for (const line of solvePath(e)) expect(answerOf(line)!.toString()).toBe(want);
    }
  });
});

describe("predict", () => {
  it("each rule's prediction on its own example family", () => {
    expect(predict(rule("M-sub-coef"), parseEq("3x = 12"))).toEqual(["9"]);
    expect(predict(rule("M-distribute-first"), parseEq("3(x + 2) = 15"))).toEqual(["13/3"]);
    expect(predict(null, parseEq("3(x + 2) = 15"))).toEqual(["3"]);
    expect(predict(rule("M-fraction-divide"), parseEq("x/3 + 2 = 5"))).toEqual(["9"]); // never applies here
  });
});

describe("probe chooses a separating question and the update converges", () => {
  it("separates sub-coef from add-coef from none", () => {
    const hyps = hypsFor(["M-sub-coef", "M-add-coef", "M-flip-divide"]);
    let post = uniform(hyps);
    const probe = chooseProbe(post, hyps, 3)!;
    const preds = Object.values(probe.predictions).map((p) => p.join("|"));
    expect(new Set(preds).size).toBe(4); // four different predicted answers
    expect(probe.gain).toBeGreaterThan(1.5);
    // student truly holds add-coef and answers consistently
    post = update(post, hyps, probe.problem, probe.predictions["M-add-coef"]![0]!);
    expect(top(post)[0]).toBe("M-add-coef");
    expect(top(post)[1]).toBeGreaterThan(0.8);
  });
  it("a question that cannot separate has ~zero gain", () => {
    const hyps = hypsFor(["M-fraction-divide", "M-fraction-subtract"]);
    expect(infoGain(uniform(hyps), hyps, parseEq("2x + 3 = 11"))).toBeLessThan(0.01);
  });
});
