// The whole flow as pure functions on a serialisable state, so the UI holds no logic.
import { type Eq, showEq } from "./ast";
import { ParseError, parseEq, unknownOf } from "./parse";
import { NonLinear, solve, showSol } from "./linear";
import { checkWork, leading, type Diagnosis } from "./diagnose";
import { FAMILIES, chooseProbe, hypsFor, predict, rng, top, update, weighted, type Posterior } from "./probe";
import { MAL } from "./rules";
import { answerOf, solvePath } from "./solvepath";
import { CONCEPTS, chain, type Concept } from "./concepts";
import { Q } from "./q";

export type LineIssue = { line: number; kind: "parse"; message: string; pos: number } | { line: number; kind: "nonlinear"; message: string };

export interface Analysis {
  unknown: string;
  lines: string[];
  issues: LineIssue[];
  /** Index of the first line whose answer differs from the line above; -1 if every line keeps the answer. */
  firstWrong: number;
  /** What the problem's answer actually is. */
  answer: string | null;
  /** The ordinary next line after the last correct one (shown only after the student asks). */
  ordinaryNext: string | null;
  diagnosis: Diagnosis | null;
  finished: boolean; // last line is "x = number"
}

const display = (e: Eq, u: string) => showEq(e).replace(/x/g, u);

export function analyze(raw: string[]): Analysis {
  const lines = raw.map((l) => l.trim()).filter(Boolean);
  const issues: LineIssue[] = [];
  let unknown = "x";
  try {
    unknown = unknownOf(lines.join(" "));
  } catch (e) {
    issues.push({ line: 0, kind: "parse", message: (e as Error).message, pos: 0 });
  }
  const eqs: Eq[] = [];
  lines.forEach((l, i) => {
    try {
      const e = parseEq(l, unknown);
      solve(e); // throws on non-linear
      eqs.push(e);
    } catch (err) {
      if (err instanceof ParseError) issues.push({ line: i, kind: "parse", message: err.message, pos: err.pos });
      else if (err instanceof NonLinear) issues.push({ line: i, kind: "nonlinear", message: "This line is not a linear equation, which this tool does not check yet." });
      else issues.push({ line: i, kind: "parse", message: (err as Error).message, pos: 0 });
    }
  });
  if (issues.length || eqs.length === 0) {
    return { unknown, lines, issues, firstWrong: -1, answer: null, ordinaryNext: null, diagnosis: null, finished: false };
  }
  const w = checkWork(eqs);
  const first = eqs[0]!;
  const last = eqs[eqs.length - 1]!;
  const before = w.firstWrong > 0 ? eqs[w.firstWrong - 1]! : null;
  const path = before ? solvePath(before) : [];
  return {
    unknown,
    lines,
    issues,
    firstWrong: w.firstWrong,
    answer: showSol(solve(first)).replace(/x/g, unknown),
    ordinaryNext: path[1] ? display(path[1], unknown) : null,
    diagnosis: w.diagnosis,
    finished: last.l.k === "x" && last.r.k === "num",
  };
}

// ---------- probing ----------

export interface ProbeState {
  hyps: string[]; // rule ids, plus "none"
  posterior: [string, number][];
  asked: { problem: string; answer: string }[];
  seed: number;
}

export function startProbing(d: Diagnosis, seed = Date.now() % 100000): ProbeState {
  const exact = d.matches.filter((m) => m.strength === "exact");
  const pool = exact.length ? exact : d.matches;
  const ids = pool.map((m) => m.rule.id);
  const hyps = hypsFor(ids, true);
  const post = weighted(hyps, { ...Object.fromEntries(pool.map((m) => [m.rule.id, m.weight])), none: d.slip ? 0.5 : 0.02 });
  return { hyps: hyps.map((h) => h.id), posterior: [...post.entries()], asked: [], seed };
}

const hypsOf = (s: ProbeState) => hypsFor(s.hyps.filter((h) => h !== "none"), s.hyps.includes("none"));

export interface ProbeQuestion {
  problem: string;
  gain: number;
}

export const CONFIDENT = 0.85;
export const MAX_PROBES = 3;

export function needsProbe(s: ProbeState): boolean {
  const [, p] = top(new Map(s.posterior));
  return s.hyps.length > 1 && p < CONFIDENT && s.asked.length < MAX_PROBES;
}

export function nextProbe(s: ProbeState): ProbeQuestion | null {
  const p = chooseProbe(new Map(s.posterior), hypsOf(s), s.seed + s.asked.length * 7919, 240);
  if (!p || p.gain < 0.05) return null;
  return { problem: showEq(p.problem), gain: p.gain };
}

export function answerProbe(s: ProbeState, problem: string, answerText: string): ProbeState {
  const eq = parseEq(problem);
  const v = Q.parse(answerText.replace(/^\s*[a-z]\s*=\s*/i, ""));
  const answer = v ? v.toString() : answerText.trim();
  const post: Posterior = update(new Map(s.posterior), hypsOf(s), eq, answer);
  return { ...s, posterior: [...post.entries()], asked: [...s.asked, { problem, answer }] };
}

// ---------- result ----------

export interface Result {
  ruleId: string | null; // null = no stable mis-rule (a slip)
  confidence: number;
  concept: Concept | null;
  rests_on: Concept[];
  practice: { problem: string; answer: string; trap: string }[];
}

export function result(s: ProbeState, seed = 11): Result {
  const [id, p] = top(new Map(s.posterior));
  if (id === "none") return { ruleId: null, confidence: p, concept: null, rests_on: [], practice: [] };
  const rule = MAL.find((m) => m.id === id)!;
  const ch = rule.concept ? chain(rule.concept) : [];
  return { ruleId: id, confidence: p, concept: ch[0] ?? null, rests_on: ch.slice(1), practice: practiceFor(id, 2, seed) };
}

/** Problems where this mis-rule would give a different answer from the correct one. */
export function practiceFor(ruleId: string, n: number, seed: number): { problem: string; answer: string; trap: string }[] {
  const rule = MAL.find((m) => m.id === ruleId)!;
  const r = rng(seed);
  const out: { problem: string; answer: string; trap: string }[] = [];
  const names = Object.keys(FAMILIES);
  for (let i = 0; i < 400 && out.length < n; i++) {
    const e = FAMILIES[names[Math.floor(r() * names.length)]!]!(r)!;
    const correct = answerOf(e);
    const trap = predict(rule, e);
    if (!correct || trap.includes(correct.toString()) || trap.length !== 1) continue;
    const problem = showEq(e);
    if (out.some((o) => o.problem === problem)) continue;
    out.push({ problem, answer: correct.toString(), trap: trap[0]! });
  }
  return out;
}

export { leading, CONCEPTS, predict };
