import { Q } from "./q";

// Expression tree as a student writes it. Structure is kept (brackets, unsimplified
// sums) because mis-rules act on what is written, not on the simplified value.
export type Node =
  | { k: "num"; v: Q }
  | { k: "x" }
  | { k: "add"; terms: Node[] } // n-ary sum; subtraction is a "neg" term
  | { k: "neg"; a: Node }
  | { k: "mul"; fs: Node[] }
  | { k: "div"; a: Node; b: Node };

export interface Eq {
  l: Node;
  r: Node;
}

export const num = (v: Q | number): Node => ({ k: "num", v: typeof v === "number" ? Q.of(v) : v });
export const X: Node = { k: "x" };
export const neg = (a: Node): Node => ({ k: "neg", a });
export const mul = (...fs: Node[]): Node => ({ k: "mul", fs });
export const div = (a: Node, b: Node): Node => ({ k: "div", a, b });

/** Sum from a list of terms, collapsing trivial cases. */
export function add(terms: Node[]): Node {
  const flat: Node[] = [];
  for (const t of terms) {
    if (t.k === "add") flat.push(...t.terms);
    else flat.push(t);
  }
  if (flat.length === 0) return num(0);
  if (flat.length === 1) return flat[0]!;
  return { k: "add", terms: flat };
}

export function terms(n: Node): Node[] {
  return n.k === "add" ? n.terms : [n];
}

export function hasX(n: Node): boolean {
  switch (n.k) {
    case "num":
      return false;
    case "x":
      return true;
    case "add":
      return n.terms.some(hasX);
    case "neg":
      return hasX(n.a);
    case "mul":
      return n.fs.some(hasX);
    case "div":
      return hasX(n.a) || hasX(n.b);
  }
}

/** Negates a term the way a person would write it: -(3x) is written -3x, -(-5) is 5. */
export function negate(n: Node): Node {
  if (n.k === "num") return num(n.v.neg());
  if (n.k === "neg") return n.a;
  if (n.k === "mul" && n.fs[0]?.k === "num") {
    const [first, ...rest] = n.fs;
    const c = (first as { k: "num"; v: Q }).v.neg();
    if (c.isOne()) return rest.length === 1 ? rest[0]! : mul(...rest);
    return mul(num(c), ...rest);
  }
  if (n.k === "div") return div(negate(n.a), n.b);
  return neg(n);
}

/** k·n written naturally (3·x → 3x, 3·(2x) → 6x, 1·n → n). */
export function scale(k: Q, n: Node): Node {
  if (k.isOne()) return n;
  if (k.isZero()) return num(0);
  if (k.eq(Q.of(-1))) return negate(n);
  if (n.k === "num") return num(n.v.mul(k));
  if (n.k === "x") return mul(num(k), X);
  if (n.k === "neg") return scale(k.neg(), n.a);
  if (n.k === "mul" && n.fs[0]?.k === "num") {
    const [first, ...rest] = n.fs;
    const c = (first as { k: "num"; v: Q }).v.mul(k);
    if (c.isOne()) return rest.length === 1 ? rest[0]! : mul(...rest);
    return mul(num(c), ...rest);
  }
  if (n.k === "mul") return mul(num(k), ...n.fs);
  if (n.k === "div" && n.b.k === "num") {
    // (a/b)·k where k is a multiple of b cancels: (x/3)·6 = 2x
    const r = k.div(n.b.v);
    if (r.isInt()) return scale(r, n.a);
    return div(scale(k, n.a), n.b);
  }
  if (n.k === "add") return mul(num(k), n);
  return mul(num(k), n);
}

// ---------- printing ----------

const PREC = { add: 1, neg: 2, mul: 3, div: 3, atom: 4 } as const;

function prec(n: Node): number {
  if (n.k === "add") return PREC.add;
  if (n.k === "neg") return PREC.neg;
  if (n.k === "mul" || n.k === "div") return PREC.mul;
  if (n.k === "num" && n.v.isNeg()) return PREC.neg;
  if (n.k === "num" && !n.v.isInt()) return PREC.mul;
  return PREC.atom;
}

function wrap(n: Node, min: number): string {
  const s = show(n);
  return prec(n) < min ? `(${s})` : s;
}

export function show(n: Node): string {
  switch (n.k) {
    case "num":
      return n.v.toString();
    case "x":
      return "x";
    case "neg":
      return "-" + wrap(n.a, PREC.mul);
    case "add": {
      let out = show(n.terms[0]!);
      for (const t of n.terms.slice(1)) {
        const s = show(t);
        if (s.startsWith("-")) out += " - " + s.slice(1);
        else out += " + " + s;
      }
      return out;
    }
    case "mul": {
      let out = "";
      n.fs.forEach((f, i) => {
        // A leading integer coefficient is written in front: 3x, -2(x + 1), -x.
        if (i === 0 && f.k === "num" && f.v.isInt() && n.fs.length > 1) {
          out = f.v.eq(Q.of(-1)) ? "-" : f.v.toString();
          return;
        }
        const s = wrap(f, PREC.atom);
        if (i === 0) {
          out = s;
          return;
        }
        const prev = n.fs[i - 1]!;
        const implicit = (prev.k === "num" || prev.k === "x" || prev.k === "add") && (f.k === "x" || f.k === "add");
        out += implicit || out === "-" ? s : " \u00d7 " + s;
      });
      return out;
    }
    case "div":
      return `${wrap(n.a, PREC.mul)}/${wrap(n.b, PREC.atom)}`;
  }
}

export function showEq(e: Eq): string {
  return `${show(e.l)} = ${show(e.r)}`;
}

/** Structural key, used to de-duplicate candidate equations. */
export function key(n: Node): string {
  switch (n.k) {
    case "num":
      return n.v.toString();
    case "x":
      return "x";
    case "neg":
      return `-(${key(n.a)})`;
    case "add":
      return `+(${n.terms.map(key).join(",")})`;
    case "mul":
      return `*(${n.fs.map(key).join(",")})`;
    case "div":
      return `/(${key(n.a)},${key(n.b)})`;
  }
}

export const eqKey = (e: Eq): string => `${key(e.l)}=${key(e.r)}`;
