import { Q } from "./q";
import { type Eq, type Node, X, add, hasX, negate, num, scale, terms } from "./ast";
import { lin, solve } from "./linear";
import { CORRECT, mono, tidy } from "./rules";

const byId = (id: string) => CORRECT.find((r) => r.id === id)!;

/** The ordinary way through a linear equation, one written line per step. */
export function solvePath(start: Eq, maxSteps = 12): Eq[] {
  const path: Eq[] = [start];
  let e = start;
  const push = (n: Eq) => {
    e = n;
    path.push(n);
  };
  for (let guard = 0; guard < maxSteps; guard++) {
    // 1. brackets
    const dist = byId("C-distribute").apply(e);
    if (dist.length) {
      push(dist[0]!);
      continue;
    }
    // 2. fractions
    const clear = byId("C-clear").apply(e);
    if (clear.length) {
      push(clear[0]!);
      continue;
    }
    // 3. like terms on each side
    const t: Eq = { l: tidy(e.l), r: tidy(e.r) };
    if (terms(t.l).length < terms(e.l).length || terms(t.r).length < terms(e.r).length) {
      push(t);
      continue;
    }
    // 4. x-terms to the left
    const rx = terms(e.r).filter(hasX);
    if (rx.length) {
      push({ l: add([...terms(e.l), ...rx.map(negate)]), r: add(terms(e.r).filter((n) => !hasX(n))) });
      continue;
    }
    // 5. numbers to the right
    const lc = terms(e.l).filter((n) => !hasX(n));
    if (lc.length && terms(e.l).length > 1) {
      push({ l: add(terms(e.l).filter(hasX)), r: add([...terms(e.r), ...lc.map(negate)].filter((n) => !(n.k === "num" && n.v.isZero()))) });
      continue;
    }
    // 6. divide
    const a = mono(e.l);
    if (a && !a.isOne() && !a.isZero() && !hasX(e.r)) {
      push({ l: X, r: num(lin(e.r).b.div(a)) });
      continue;
    }
    if (a?.isOne() && !hasX(e.r) && e.r.k !== "num") {
      push({ l: X, r: num(lin(e.r).b) });
      continue;
    }
    break;
  }
  return path;
}

export function answerOf(e: Eq): Q | null {
  try {
    const s = solve(e);
    return s.kind === "one" ? s.x : null;
  } catch {
    return null;
  }
}

export { scale, X, add, num };
export type { Node };
