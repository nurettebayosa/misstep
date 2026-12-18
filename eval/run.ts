// Identifiability evaluation. Students are simulated from the same mis-rules the engine knows,
// so this measures whether the evidence can tell rules apart, not classroom accuracy.
import { writeFileSync, mkdirSync } from "node:fs";
import { Q } from "../src/q";
import { type Eq, eqKey, num } from "../src/ast";
import { lin, sameSol, solve } from "../src/linear";
import { MAL, correctSteps } from "../src/rules";
import { diagnose, leading } from "../src/diagnose";
import { FAMILIES, chooseProbe, hypsFor, predict, rng, top, weighted, update, type Hyp } from "../src/probe";
import { answerOf, solvePath } from "../src/solvepath";

const PER_RULE = Number(process.env.PER_RULE ?? 200);
const r = rng(20261218);
const pick = <T>(xs: T[]): T => xs[Math.floor(r() * xs.length)]!;

interface Case {
  rule: string;
  family: string;
  problem: Eq;
  prev: Eq;
  next: Eq;
  combined: boolean;
}

/** Simulate one student line: the rule fires at the first line where it can, sometimes merged with an ordinary step. */
function makeCase(ruleId: string): Case | null {
  const rule = MAL.find((m) => m.id === ruleId)!;
  const fams = Object.keys(FAMILIES);
  for (let attempt = 0; attempt < 60; attempt++) {
    const family = pick(fams);
    const problem = FAMILIES[family]!(r)!;
    for (const prev of solvePath(problem)) {
      const outs = rule.apply(prev).filter((o) => {
        try {
          return !sameSol(solve(o), solve(prev));
        } catch {
          return false;
        }
      });
      if (!outs.length) continue;
      let next = pick(outs);
      let combined = false;
      if (r() < 0.5) {
        const more = correctSteps(next).filter((s) => eqKey(s) !== eqKey(next));
        if (more.length) {
          next = pick(more);
          combined = true;
        }
      }
      return { rule: ruleId, family, problem, prev, next, combined };
    }
  }
  return null;
}

/** Change one number in the ordinary next line: an arithmetic slip. */
function makeSlip(): { prev: Eq; next: Eq } | null {
  const fams = Object.keys(FAMILIES);
  const problem = FAMILIES[pick(fams)]!(r)!;
  const path = solvePath(problem);
  if (path.length < 2) return null;
  const i = 1 + Math.floor(r() * (path.length - 1));
  const prev = path[i - 1]!;
  const good = path[i]!;
  // replace the right side's number by an off-by-one or off-by-two value
  try {
    const v = lin(good.r);
    if (!v.a.isZero()) return null;
    const delta = pick([-2, -1, 1, 2]);
    return { prev, next: { l: good.l, r: num(v.b.add(Q.of(delta))) } };
  } catch {
    return null;
  }
}

const allIds = MAL.map((m) => m.id);
const perRule: Record<string, { n: number; recovered: number; top1: number; ambStep: number[]; ambAnswer: number[]; combined: number }> = {};
const caseLog: Case[] = [];

for (const id of allIds) {
  const s = { n: 0, recovered: 0, top1: 0, ambStep: [] as number[], ambAnswer: [] as number[], combined: 0 };
  for (let k = 0; k < PER_RULE; k++) {
    const c = makeCase(id);
    if (!c) continue;
    s.n++;
    if (c.combined) s.combined++;
    caseLog.push(c);
    const d = diagnose(c.prev, c.next);
    const exact = d.matches.filter((m) => m.strength === "exact");
    const pool = exact.length ? exact : d.matches;
    const ids = pool.map((m) => m.rule.id);
    if (ids.includes(id)) s.recovered++;
    const best = leading(d).map((m) => m.rule.id);
    if (best.includes(id)) s.top1 += 1 / best.length;
    s.ambStep.push(Math.max(1, best.length));
    // answer-only: which rules predict the same final answer on the same problem?
    const studentAnswer = answerOf(c.next)?.toString();
    const sameAnswer = allIds.filter((o) => studentAnswer && predict(MAL.find((m) => m.id === o)!, c.problem).includes(studentAnswer));
    s.ambAnswer.push(Math.max(1, sameAnswer.length));
  }
  perRule[id] = s;
}

// slips
let slipN = 0,
  slipCaught = 0,
  slipBlamed = 0;
for (let k = 0; k < PER_RULE * 3 && slipN < PER_RULE * 2; k++) {
  const s = makeSlip();
  if (!s) continue;
  slipN++;
  const d = diagnose(s.prev, s.next);
  if (d.slip) slipCaught++;
  if (d.matches.some((m) => m.strength === "exact")) slipBlamed++;
}

// probes: start from the step-level ambiguity set, simulate a student who holds the true rule
function probeRun(c: Case, eps: number, seed: number) {
  const d = diagnose(c.prev, c.next);
  const exact = d.matches.filter((m) => m.strength === "exact");
  const poolM = exact.length ? exact : d.matches;
  const pool = poolM.map((m) => m.rule.id);
  const hyps: Hyp[] = hypsFor(pool, true);
  // "none" (a slip) gets weight only when a slip explains the line
  let post = weighted(hyps, { ...Object.fromEntries(poolM.map((m) => [m.rule.id, m.weight])), none: d.slip ? 0.5 : 0.02 });
  const truth = MAL.find((m) => m.id === c.rule)!;
  const rr = rng(seed);
  let asked = 0;
  while (asked < 3 && top(post)[1] < 0.85 && hyps.length > 1) {
    const p = chooseProbe(post, hyps, seed + asked, 120);
    if (!p || p.gain < 0.05) break;
    asked++;
    const consistent = predict(truth, p.problem);
    const answer = rr() < eps ? String(Math.floor(rr() * 30) - 15) : consistent[Math.floor(rr() * consistent.length)]!;
    post = update(post, hyps, p.problem, answer);
  }
  const [best, conf] = top(post);
  return { needed: leading(d).length > 1, asked, correct: best === c.rule, conf };
}

const probeResults: Record<string, { ambiguousCases: number; accuracy: number; meanProbes: number; accuracyAll: number }> = {};
for (const eps of [0, 0.1, 0.2]) {
  const runs = caseLog.filter((_, i) => i % 4 === 0).map((c, i) => probeRun(c, eps, 1000 + i));
  const amb = runs.filter((x) => x.needed);
  probeResults[`slip ${eps}`] = {
    ambiguousCases: amb.length,
    accuracy: amb.length ? amb.filter((x) => x.correct).length / amb.length : 1,
    meanProbes: amb.length ? amb.reduce((s, x) => s + x.asked, 0) / amb.length : 0,
    accuracyAll: runs.filter((x) => x.correct).length / runs.length,
  };
}

const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);
const share1 = (xs: number[]) => xs.filter((v) => v === 1).length / Math.max(1, xs.length);
const rows = Object.entries(perRule).map(([id, s]) => ({
  rule: id,
  n: s.n,
  recovered: s.recovered / s.n,
  top1: s.top1 / s.n,
  uniqueFromSteps: share1(s.ambStep),
  uniqueFromAnswer: share1(s.ambAnswer),
  meanCandidatesSteps: mean(s.ambStep),
  meanCandidatesAnswer: mean(s.ambAnswer),
  combinedShare: s.combined / s.n,
}));
const total = rows.reduce((t, x) => t + x.n, 0);
const w = (f: (x: (typeof rows)[number]) => number) => rows.reduce((t, x) => t + f(x) * x.n, 0) / total;
const summary = {
  cases: total,
  recovered: w((x) => x.recovered),
  top1: w((x) => x.top1),
  uniqueFromSteps: w((x) => x.uniqueFromSteps),
  uniqueFromAnswer: w((x) => x.uniqueFromAnswer),
  meanCandidatesSteps: w((x) => x.meanCandidatesSteps),
  meanCandidatesAnswer: w((x) => x.meanCandidatesAnswer),
  slips: { n: slipN, recognisedAsSlip: slipCaught / slipN, wronglyBlamedOnRule: slipBlamed / slipN },
  probes: probeResults,
};

mkdirSync("eval/out", { recursive: true });
writeFileSync("eval/out/results.json", JSON.stringify({ summary, rows }, null, 2));
const pct = (v: number) => (100 * v).toFixed(1) + "%";
console.log(JSON.stringify(summary, null, 2));
console.log("\nrule".padEnd(24), "n".padStart(4), "recov".padStart(7), "top1".padStart(7), "uniqS".padStart(7), "uniqA".padStart(7), "candS".padStart(6), "candA".padStart(6));
for (const x of rows)
  console.log(
    x.rule.padEnd(23),
    String(x.n).padStart(4),
    pct(x.recovered).padStart(7),
    pct(x.top1).padStart(7),
    pct(x.uniqueFromSteps).padStart(7),
    pct(x.uniqueFromAnswer).padStart(7),
    x.meanCandidatesSteps.toFixed(2).padStart(6),
    x.meanCandidatesAnswer.toFixed(2).padStart(6),
  );
