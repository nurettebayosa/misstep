import { describe, expect, it } from "vitest";
import { analyze, startProbing, needsProbe, nextProbe, answerProbe, result, practiceFor } from "../src/session";
import { predict } from "../src/probe";
import { MAL } from "../src/rules";
import { parseEq } from "../src/parse";
import { CONCEPTS } from "../src/concepts";

describe("session end to end", () => {
  it("flags line 3, names the rule, and needs no probe when it is clear", () => {
    const a = analyze(["5n + 3 = 2n + 12", "3n + 3 = 12", "3n = 12 + 3", "n = 5"]);
    expect(a.unknown).toBe("n");
    expect(a.firstWrong).toBe(2);
    expect(a.answer).toBe("n = 3");
    const s = startProbing(a.diagnosis!);
    expect(s.posterior[0]![0]).toBe("M-move-sign");
    const r = result(s);
    expect(r.ruleId).toBe("M-move-sign");
    expect(r.concept?.id).toBe("balance");
    expect(r.practice.length).toBe(2);
  });

  it("ambiguous line: probe, consistent answer, converge", () => {
    const a = analyze(["3(x + 2) = 15", "3x = 13"]);
    let s = startProbing(a.diagnosis!, 5);
    expect(s.hyps).toEqual(expect.arrayContaining(["M-subtract-inside", "M-distribute-first"]));
    expect(needsProbe(s)).toBe(true);
    const truth = MAL.find((m) => m.id === "M-distribute-first")!;
    while (needsProbe(s)) {
      const q = nextProbe(s)!;
      expect(q).not.toBeNull();
      s = answerProbe(s, q.problem, "x = " + predict(truth, parseEq(q.problem))[0]);
    }
    expect(result(s).ruleId).toBe("M-distribute-first");
  });

  it("reports parse problems per line", () => {
    const a = analyze(["2x + 3 = 7", "2x = 4 =", "x = 2"]);
    expect(a.issues[0]).toMatchObject({ line: 1, kind: "parse" });
  });

  it("reports non-linear lines honestly", () => {
    expect(analyze(["x(x + 1) = 6"]).issues[0]?.kind).toBe("nonlinear");
  });

  it("correct work has no wrong line", () => {
    const a = analyze(["2(x - 1) = 8", "2x - 2 = 8", "2x = 10", "x = 5"]);
    expect(a.firstWrong).toBe(-1);
    expect(a.finished).toBe(true);
  });

  it("practice problems really trap the rule", () => {
    for (const m of MAL) {
      const ps = practiceFor(m.id, 2, 3);
      expect(ps.length, m.id).toBeGreaterThan(0);
      for (const p of ps) expect(p.trap).not.toBe(p.answer);
    }
  });

  it("every rule points at a known concept", () => {
    for (const m of MAL) expect(CONCEPTS[m.concept!], m.id).toBeDefined();
  });
});
