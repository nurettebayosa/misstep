import { Q } from "./q";
import { type Eq, X, add, div, mul, negate, num, neg } from "./ast";
import { MAL, type Rule } from "./rules";
import { answerOf, solvePath } from "./solvepath";

/** A hypothesis about the student: one mis-rule, or "no mis-rule" (they slipped, or simply got it right). */
export type Hyp = { id: string; rule: Rule | null };

export const NO_RULE: Hyp = { id: "none", rule: null };

/**
 * What answer a student holding `rule` would give: follow the ordinary path and apply the
 * mis-rule at the first line where it can apply. A rule that never applies predicts the correct answer.
 */
export function predict(rule: Rule | null, problem: Eq, path: Eq[] = solvePath(problem)): string[] {
  const correct = answerOf(path[path.length - 1] ?? problem);
  if (!rule) return correct ? [correct.toString()] : [];
  for (const line of path) {
    const outs = rule.apply(line);
    if (!outs.length) continue;
    const answers = new Set<string>();
    for (const o of outs) {
      const a = answerOf(o);
      if (a) answers.add(a.toString());
    }
    if (answers.size) return [...answers];
  }
  return correct ? [correct.toString()] : [];
}

// ---------- probe families (all with a whole-number correct answer) ----------

type Gen = (r: () => number) => Eq | null;

const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const nz = (r: () => number, lo: number, hi: number) => {
  let v = 0;
  while (v === 0) v = int(r, lo, hi);
  return v;
};
const N = (v: number) => num(Q.of(v));
const ax = (a: number) => (a === 1 ? X : a === -1 ? negate(X) : mul(N(a), X));

export const FAMILIES: Record<string, Gen> = {
  "ax = c": (r) => {
    const a = int(r, 2, 9);
    const x = nz(r, -9, 9);
    return { l: ax(a), r: N(a * x) };
  },
  "ax + b = c": (r) => {
    const a = int(r, 2, 9);
    const b = nz(r, -9, 9);
    const x = nz(r, -9, 9);
    return { l: add([ax(a), N(b)]), r: N(a * x + b) };
  },
  "-ax + b = c": (r) => {
    const a = int(r, 2, 9);
    const b = nz(r, -9, 9);
    const x = nz(r, -9, 9);
    return { l: add([ax(-a), N(b)]), r: N(-a * x + b) };
  },
  "a(x + b) = c": (r) => {
    const a = int(r, 2, 9);
    const b = nz(r, -9, 9);
    const x = nz(r, -9, 9);
    return { l: mul(N(a), add([X, N(b)])), r: N(a * (x + b)) };
  },
  "c - (x + b) = d": (r) => {
    const c = int(r, 2, 20);
    const b = nz(r, -9, 9);
    const x = nz(r, -9, 9);
    return { l: add([N(c), neg(add([X, N(b)]))]), r: N(c - (x + b)) };
  },
  "x/a + b = c": (r) => {
    const a = int(r, 2, 9);
    const b = nz(r, -9, 9);
    const q = nz(r, -6, 6);
    return { l: add([div(X, N(a)), N(b)]), r: N(q + b) }; // x = a·q
  },
  "x/a = c": (r) => {
    const a = int(r, 2, 9);
    const q = nz(r, -9, 9);
    return { l: div(X, N(a)), r: N(q) };
  },
  "a(x + b) + d = c": (r) => {
    const a = int(r, 2, 9);
    const b = nz(r, -9, 9);
    const d = nz(r, -9, 9);
    const x = nz(r, -9, 9);
    return { l: add([mul(N(a), add([X, N(b)])), N(d)]), r: N(a * (x + b) + d) };
  },
  "a(x + b) = cx + d": (r) => {
    const a = int(r, 3, 9);
    const c = int(r, 1, a - 1);
    const b = nz(r, -9, 9);
    const x = nz(r, -9, 9);
    return { l: mul(N(a), add([X, N(b)])), r: add([ax(c), N(a * (x + b) - c * x)]) };
  },
  "ax + b = cx + d": (r) => {
    const a = int(r, 3, 9);
    const c = int(r, 1, a - 1);
    const b = nz(r, -9, 9);
    const x = nz(r, -9, 9);
    return { l: add([ax(a), N(b)]), r: add([ax(c), N((a - c) * x + b)]) };
  },
};

/** Small deterministic PRNG so probes are reproducible in tests and evaluations. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// ---------- belief update ----------

export interface ProbeOptions {
  /** Chance that an answer does not follow the student's rule (carelessness). */
  slip: number;
  /** How many other answers a careless student might give, for the likelihood of an unpredicted answer. */
  spread: number;
}
export const DEFAULTS: ProbeOptions = { slip: 0.1, spread: 20 };

export type Posterior = Map<string, number>;

export function uniform(hyps: Hyp[]): Posterior {
  return new Map(hyps.map((h) => [h.id, 1 / hyps.length]));
}

/** Prior from weights (missing ids get `rest`), normalised. */
export function weighted(hyps: Hyp[], weights: Record<string, number>, rest = 0.25): Posterior {
  const raw = hyps.map((h) => [h.id, weights[h.id] ?? rest] as const);
  const z = raw.reduce((s, [, v]) => s + v, 0);
  return new Map(raw.map(([k, v]) => [k, v / z]));
}

function likelihood(pred: string[], answer: string, o: ProbeOptions): number {
  return pred.includes(answer) ? (1 - o.slip) / pred.length + o.slip / o.spread : o.slip / o.spread;
}

export function update(post: Posterior, hyps: Hyp[], problem: Eq, answer: string, o = DEFAULTS): Posterior {
  const out = new Map<string, number>();
  let z = 0;
  for (const h of hyps) {
    const p = (post.get(h.id) ?? 0) * likelihood(predict(h.rule, problem), answer, o);
    out.set(h.id, p);
    z += p;
  }
  for (const [k, v] of out) out.set(k, z > 0 ? v / z : 1 / hyps.length);
  return out;
}

const H = (ps: number[]) => -ps.reduce((s, p) => (p > 0 ? s + p * Math.log2(p) : s), 0);

/** Expected bits of information about the student's rule from asking `problem`. */
export function infoGain(post: Posterior, hyps: Hyp[], problem: Eq, o = DEFAULTS, out?: Map<string, string[]>): number {
  const path = solvePath(problem);
  const preds = out ?? new Map<string, string[]>();
  for (const h of hyps) preds.set(h.id, predict(h.rule, problem, path));
  const outcomes = new Set<string>();
  for (const p of preds.values()) for (const a of p) outcomes.add(a);
  const prior = hyps.map((h) => post.get(h.id) ?? 0);
  const answers = [...outcomes];
  // Rows: P(answer | hypothesis) for each predicted answer, plus one lumped "anything else" column.
  const rows = hyps.map((h) => {
    const row = answers.map((a) => likelihood(preds.get(h.id)!, a, o));
    row.push(Math.max(0, 1 - row.reduce((s, v) => s + v, 0)));
    return row;
  });
  let expected = 0;
  for (let j = 0; j <= answers.length; j++) {
    const joint = hyps.map((_, i) => prior[i]! * rows[i]![j]!);
    const pa = joint.reduce((s, v) => s + v, 0);
    if (pa <= 0) continue;
    expected += pa * H(joint.map((v) => v / pa));
  }
  return H(prior) - expected;
}

export interface Probe {
  problem: Eq;
  family: string;
  gain: number;
  predictions: Record<string, string[]>;
}

/** Search the probe families for the question that best separates the remaining hypotheses. */
export function chooseProbe(post: Posterior, hyps: Hyp[], seed = 1, tries = 240, o = DEFAULTS): Probe | null {
  const r = rng(seed);
  const names = Object.keys(FAMILIES);
  let best: Probe | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < tries; i++) {
    const family = names[i % names.length]!;
    const problem = FAMILIES[family]!(r);
    if (!problem) continue;
    const preds = new Map<string, string[]>();
    const gain = infoGain(post, hyps, problem, o, preds);
    // prefer friendlier numbers when two probes are about equally informative
    const score = gain - Math.abs(answerOf(problem)?.toNumber() ?? 99) * 1e-3;
    if (score > bestScore) {
      bestScore = score;
      best = { problem, family, gain, predictions: Object.fromEntries(preds) };
    }
  }
  return best;
}

export const hypsFor = (ruleIds: string[], includeNone = true): Hyp[] => [
  ...ruleIds.map((id) => ({ id, rule: MAL.find((m) => m.id === id)! })),
  ...(includeNone ? [NO_RULE] : []),
];

export function top(post: Posterior): [string, number] {
  return [...post.entries()].sort((a, b) => b[1] - a[1])[0]!;
}
