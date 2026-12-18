import { Q } from "./q";
import type { Eq, Node } from "./ast";

/** a·x + b */
export interface Lin {
  a: Q;
  b: Q;
}

export class NonLinear extends Error {}

export function lin(n: Node): Lin {
  switch (n.k) {
    case "num":
      return { a: Q.ZERO, b: n.v };
    case "x":
      return { a: Q.ONE, b: Q.ZERO };
    case "neg": {
      const v = lin(n.a);
      return { a: v.a.neg(), b: v.b.neg() };
    }
    case "add":
      return n.terms.map(lin).reduce((s, v) => ({ a: s.a.add(v.a), b: s.b.add(v.b) }), { a: Q.ZERO, b: Q.ZERO });
    case "mul":
      return n.fs.map(lin).reduce((s, v) => {
        if (!s.a.isZero() && !v.a.isZero()) throw new NonLinear("x times x is not linear");
        return { a: s.a.mul(v.b).add(v.a.mul(s.b)), b: s.b.mul(v.b) };
      });
    case "div": {
      const top = lin(n.a);
      const bot = lin(n.b);
      if (!bot.a.isZero()) throw new NonLinear("dividing by an expression with x is not linear");
      if (bot.b.isZero()) throw new RangeError("division by zero");
      return { a: top.a.div(bot.b), b: top.b.div(bot.b) };
    }
  }
}

export const linEq = (x: Lin, y: Lin): boolean => x.a.eq(y.a) && x.b.eq(y.b);

export type Sol = { kind: "one"; x: Q } | { kind: "all" } | { kind: "none" };

export function solve(e: Eq): Sol {
  const l = lin(e.l);
  const r = lin(e.r);
  const a = l.a.sub(r.a);
  const b = r.b.sub(l.b);
  if (a.isZero()) return b.isZero() ? { kind: "all" } : { kind: "none" };
  return { kind: "one", x: b.div(a) };
}

export function sameSol(p: Sol, q: Sol): boolean {
  if (p.kind !== q.kind) return false;
  return p.kind !== "one" || p.x.eq((q as { kind: "one"; x: Q }).x);
}

export function showSol(s: Sol): string {
  if (s.kind === "all") return "every number";
  if (s.kind === "none") return "no solution";
  return `x = ${s.x}`;
}

/** Same left and right sides once each side is simplified (or the two sides swapped). */
export function sameSides(p: Eq, q: Eq): boolean {
  try {
    const pl = lin(p.l);
    const pr = lin(p.r);
    const ql = lin(q.l);
    const qr = lin(q.r);
    return (linEq(pl, ql) && linEq(pr, qr)) || (linEq(pl, qr) && linEq(pr, ql));
  } catch {
    return false;
  }
}

/** Is this side just a number (no x after simplifying)? */
export function isConstSide(n: Node): boolean {
  try {
    return lin(n).a.isZero();
  } catch {
    return false;
  }
}
