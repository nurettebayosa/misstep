import type { Eq } from "./ast";
import { Q } from "./q";
import { lin, sameSides, sameSol, solve, type Sol } from "./linear";
import { MAL, correctSteps, tidy, type Rule } from "./rules";

export interface Match {
  rule: Rule;
  /** "exact": the rule (plus at most one ordinary step before and after) gives this very line.
   *  "answer": the rule only gives the same solution. */
  strength: "exact" | "answer";
  /** The line the rule produces from the previous line, shown to the student as evidence. */
  produced: Eq;
  /** Ordinary steps the student also did in the same line. */
  extraSteps: number;
  /** Prior weight: simpler explanations (fewer extra steps, exact line) are more likely. */
  weight: number;
}

export const weightOf = (strength: "exact" | "answer", extraSteps: number) =>
  (strength === "exact" ? 1 : 0.05) * 0.5 ** extraSteps;

/** The simplest explanations: exact matches with the fewest extra steps. */
export function leading(d: Diagnosis): Match[] {
  const first = d.matches[0];
  if (!first) return [];
  return d.matches.filter((m) => m.strength === first.strength && m.extraSteps === first.extraSteps);
}

export interface Slip {
  /** The line the student most likely meant to write. */
  intended: Eq;
}

export interface Diagnosis {
  matches: Match[]; // exact first, then answer-only; ordered by fewer extra steps
  slip: Slip | null;
}

/** All lines reachable from e by at most `depth` ordinary steps (e included). */
function around(e: Eq, depth: number): { eq: Eq; steps: number }[] {
  const out = [{ eq: e, steps: 0 }];
  let frontier = [e];
  for (let d = 1; d <= depth; d++) {
    const next: Eq[] = [];
    for (const f of frontier) for (const g of correctSteps(f)) next.push(g);
    for (const g of next) out.push({ eq: g, steps: d });
    frontier = next;
  }
  return out;
}

function solOrNull(e: Eq): Sol | null {
  try {
    return solve(e);
  } catch {
    return null;
  }
}

/**
 * Explains how `next` could have come from `prev` when it does not have the same solution.
 * Search: (≤1 ordinary step) → one mis-rule → (≤1 ordinary step), compared side by side.
 */
export function diagnose(prev: Eq, next: Eq, mal: Rule[] = MAL): Diagnosis {
  const before = around(prev, 1);
  const best = new Map<string, Match>();
  const target = solOrNull(next);

  for (const rule of mal) {
    for (const b of before) {
      for (const produced of rule.apply(b.eq)) {
        const candidates = [{ eq: produced, steps: 0 }, ...correctSteps(produced).map((eq) => ({ eq, steps: 1 }))];
        for (const c of candidates) {
          if (!sameSides(c.eq, next)) continue;
          const extra = b.steps + c.steps;
          const cur = best.get(rule.id);
          if (!cur || cur.strength !== "exact" || extra < cur.extraSteps) {
            best.set(rule.id, { rule, strength: "exact", produced, extraSteps: extra, weight: weightOf("exact", extra) });
          }
        }
        if (!best.has(rule.id) && target) {
          const s = solOrNull(produced);
          if (s && sameSol(s, target)) best.set(rule.id, { rule, strength: "answer", produced, extraSteps: b.steps, weight: weightOf("answer", b.steps) });
        }
      }
    }
  }

  const matches = [...best.values()].sort(
    (p, q) => Number(p.strength === "answer") - Number(q.strength === "answer") || p.extraSteps - q.extraSteps,
  );
  return { matches, slip: findSlip(prev, next) };
}

/** One number in the line differs from a line that ordinary steps would give: an arithmetic slip, not a belief. */
export function findSlip(prev: Eq, next: Eq): Slip | null {
  let nl, nr;
  try {
    nl = lin(next.l);
    nr = lin(next.r);
  } catch {
    return null;
  }
  const nums = [nl.a, nl.b, nr.a, nr.b];
  for (const { eq } of around(prev, 2)) {
    let cl, cr;
    try {
      cl = lin(eq.l);
      cr = lin(eq.r);
    } catch {
      continue;
    }
    for (const swap of [false, true]) {
      const c = swap ? [cr.a, cr.b, cl.a, cl.b] : [cl.a, cl.b, cr.a, cr.b];
      let diff = 0;
      let which = -1;
      c.forEach((v, i) => {
        if (!v.eq(nums[i]!)) {
          diff++;
          which = i;
        }
      });
      // A slip changes one number a little; it does not make a term appear or vanish, or flip a sign.
      if (diff === 1 && !c[which]!.isZero() && !nums[which]!.isZero() && plausibleSlip(c[which]!, nums[which]!)) {
        return { intended: { l: tidy(eq.l), r: tidy(eq.r) } };
      }
    }
  }
  return null;
}

/** Arithmetic slips look like 15 - 7 = 9 or 24 written as 28: off by one or two, or one digit changed. */
export function plausibleSlip(want: Q, got: Q): boolean {
  if (!want.isInt() || !got.isInt()) return false;
  if (want.isNeg() !== got.isNeg()) return false; // a sign change is a negative-sign error, not a slip
  const d = want.sub(got).abs();
  if (d.cmp(Q.of(2)) <= 0) return true;
  const a = want.abs().toString();
  const b = got.abs().toString();
  if (a.length !== b.length || a.length < 2) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff === 1;
}

export type LineVerdict =
  | { line: number; status: "ok" }
  | { line: number; status: "error"; message: string; pos: number }
  | { line: number; status: "unsupported"; message: string };

export interface WorkCheck {
  lines: Eq[];
  /** Index of the first line whose solution differs from the line above, or -1. */
  firstWrong: number;
  diagnosis: Diagnosis | null;
  solutions: (Sol | null)[];
}

export function checkWork(lines: Eq[]): WorkCheck {
  const solutions = lines.map(solOrNull);
  let firstWrong = -1;
  for (let i = 1; i < lines.length; i++) {
    const p = solutions[i - 1];
    const q = solutions[i];
    if (p && q && !sameSol(p, q)) {
      firstWrong = i;
      break;
    }
  }
  const diagnosis = firstWrong > 0 ? diagnose(lines[firstWrong - 1]!, lines[firstWrong]!) : null;
  return { lines, firstWrong, diagnosis, solutions };
}
