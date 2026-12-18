import { Q } from "./q";
import { type Eq, type Node, X, add, div, eqKey, hasX, mul, negate, num, scale, terms } from "./ast";
import { isConstSide, lin } from "./linear";

// Error categories from Booth, Barbieri, Eyer & Paré-Blagoev (2014), Table 3.
export type Category = "negative-sign" | "variable" | "equality" | "operation" | "property" | "fraction";

export interface Rule {
  id: string;
  kind: "correct" | "mal";
  name: string;
  /** What the student seems to believe, in plain words, without blame. */
  belief?: string;
  category?: Category;
  concept?: string;
  example?: [string, string];
  /** Matching misconception IDs in the Eedi Misconceptions Graph v1.0 (CC BY 4.0). */
  eedi?: number[];
  apply(e: Eq): Eq[];
}

// ---------- helpers ----------

/** Coefficient a when n is written as a single x-term a·x. */
export function mono(n: Node): Q | null {
  if (n.k === "x") return Q.ONE;
  if (n.k === "mul" && n.fs.length === 2) {
    const [c, v] = n.fs as [Node, Node];
    if (c.k === "num" && v.k === "x") return c.v;
  }
  if (n.k === "neg") {
    const c = mono(n.a);
    return c ? c.neg() : null;
  }
  return null;
}

const constVal = (n: Node): Q | null => (isConstSide(n) ? lin(n).b : null);

/** Every way to replace exactly one sub-expression of n using f. */
function rewrite(n: Node, f: (n: Node) => Node[]): Node[] {
  const out = [...f(n)];
  switch (n.k) {
    case "add":
      n.terms.forEach((t, i) => {
        for (const r of rewrite(t, f)) out.push(add([...n.terms.slice(0, i), r, ...n.terms.slice(i + 1)]));
      });
      break;
    case "mul":
      n.fs.forEach((t, i) => {
        for (const r of rewrite(t, f)) out.push(mul(...n.fs.slice(0, i), r, ...n.fs.slice(i + 1)));
      });
      break;
    case "neg":
      for (const r of rewrite(n.a, f)) out.push(negate(r));
      break;
    case "div":
      for (const r of rewrite(n.a, f)) out.push(div(r, n.b));
      break;
  }
  return out;
}

function onSides(e: Eq, f: (n: Node) => Node[]): Eq[] {
  return [...rewrite(e.l, f).map((l) => ({ l, r: e.r })), ...rewrite(e.r, f).map((r) => ({ l: e.l, r }))];
}

/** Apply f to (side, other) in both orientations, keeping left/right as written. */
function bothWays(e: Eq, f: (side: Node, other: Node) => [Node, Node][]): Eq[] {
  return [
    ...f(e.l, e.r).map(([l, r]) => ({ l, r })),
    ...f(e.r, e.l).map(([r, l]) => ({ l, r })),
  ];
}

function uniq(es: Eq[]): Eq[] {
  const seen = new Set<string>();
  return es.filter((e) => {
    const k = eqKey(e);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const isDistributable = (n: Node): n is { k: "mul"; fs: Node[] } =>
  n.k === "mul" && n.fs.length === 2 && n.fs[0]!.k === "num" && n.fs[1]!.k === "add";

function moveTerms(e: Eq, signFlip: boolean): Eq[] {
  return bothWays(e, (side, other) => {
    const ts = terms(side);
    if (ts.length < 2) return [];
    return ts.map((t, i) => {
      const rest = add([...ts.slice(0, i), ...ts.slice(i + 1)]);
      const moved = signFlip ? negate(t) : t;
      const o = other.k === "num" && other.v.isZero() ? moved : add([...terms(other), moved]);
      return [rest, o] as [Node, Node];
    });
  });
}

/** Least common multiple of the number denominators in a side (x/3 + 1/2 → 6). */
function denominators(n: Node): bigint[] {
  return terms(n).flatMap((t) => (t.k === "div" && t.b.k === "num" && t.b.v.isInt() ? [t.b.v.n < 0n ? -t.b.v.n : t.b.v.n] : []));
}
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
const lcm = (xs: bigint[]): bigint => xs.reduce((a, b) => (a * b) / gcd(a, b), 1n);

/** A side written in simplest order: ax + b. */
export function tidy(n: Node): Node {
  const v = lin(n);
  const parts: Node[] = [];
  if (!v.a.isZero()) parts.push(scale(v.a, X));
  if (!v.b.isZero() || parts.length === 0) parts.push(num(v.b));
  return add(parts);
}

// ---------- correct moves (used to search around a mis-rule and to detect arithmetic slips) ----------

export const CORRECT: Rule[] = [
  { id: "C-move", kind: "correct", name: "Move a term to the other side and change its sign", apply: (e) => moveTerms(e, true) },
  {
    id: "C-distribute",
    kind: "correct",
    name: "Multiply every term in the brackets",
    apply: (e) =>
      onSides(e, (n) => {
        if (isDistributable(n)) return [add(terms(n.fs[1]!).map((t) => scale((n.fs[0] as { k: "num"; v: Q }).v, t)))];
        if (n.k === "neg" && n.a.k === "add") return [add(n.a.terms.map(negate))];
        return [];
      }),
  },
  {
    id: "C-tidy",
    kind: "correct",
    name: "Combine like terms",
    apply: (e) => {
      try {
        return [{ l: tidy(e.l), r: tidy(e.r) }];
      } catch {
        return [];
      }
    },
  },
  {
    id: "C-divide",
    kind: "correct",
    name: "Divide every term on both sides by the number in front of x",
    apply: (e) =>
      bothWays(e, (side, other) => {
        const xs = terms(side).filter(hasX);
        if (xs.length !== 1 || hasX(other)) return [];
        const a = mono(xs[0]!);
        if (!a || a.isOne() || a.isZero()) return [];
        const k = Q.ONE.div(a);
        return [[add(terms(side).map((t) => scale(k, t))), add(terms(other).map((t) => scale(k, t)))]];
      }),
  },
  {
    id: "C-clear",
    kind: "correct",
    name: "Multiply every term on both sides by the denominator",
    apply: (e) => {
      const d = lcm([...denominators(e.l), ...denominators(e.r)]);
      if (d === 1n) return [];
      const k = Q.of(d);
      return [{ l: add(terms(e.l).map((t) => scale(k, t))), r: add(terms(e.r).map((t) => scale(k, t))) }];
    },
  },
];

export function correctSteps(e: Eq): Eq[] {
  return uniq(CORRECT.flatMap((r) => r.apply(e)));
}

// ---------- mis-rules ----------

export const MAL: Rule[] = [
  {
    id: "M-move-sign",
    kind: "mal",
    eedi: [16408],
    name: "Moved a term across = without changing its sign",
    belief: "A term keeps its sign when it moves to the other side.",
    category: "negative-sign",
    concept: "balance",
    example: ["3x + 5 = 11", "3x = 11 + 5"],
    apply: (e) => moveTerms(e, false),
  },
  {
    id: "M-drop-term",
    kind: "mal",
    eedi: [27714],
    name: "Removed a number from one side only",
    belief: "A number can be taken away from one side without doing the same to the other.",
    category: "equality",
    concept: "balance",
    example: ["2x + 7 = 15", "2x = 15"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const ts = terms(side);
        if (ts.length < 2) return [];
        return ts.flatMap((t, i) => (hasX(t) ? [] : [[add([...ts.slice(0, i), ...ts.slice(i + 1)]), other] as [Node, Node]]));
      }),
  },
  {
    id: "M-sub-coef",
    kind: "mal",
    eedi: [16865],
    name: "Subtracted the number in front of x instead of dividing",
    belief: "3x means 3 + x, so taking 3 away leaves x.",
    category: "operation",
    concept: "coefficient",
    example: ["3x = 12", "x = 9"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const a = mono(side);
        const c = constVal(other);
        if (!a || !c || a.isOne() || a.isZero()) return [];
        return [[X, num(c.sub(a))]];
      }),
  },
  {
    id: "M-flip-divide",
    kind: "mal",
    eedi: [15004],
    name: "Divided the wrong way round",
    belief: "In 3x = 12 you divide 3 by 12.",
    category: "fraction",
    concept: "division-order",
    example: ["3x = 12", "x = 3/12"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const a = mono(side);
        const c = constVal(other);
        if (!a || !c || a.isOne() || a.isZero() || c.isZero() || a.eq(c)) return [];
        return [[X, num(a.div(c))]];
      }),
  },
  {
    id: "M-mul-coef",
    kind: "mal",
    eedi: [27179, 28392],
    name: "Multiplied by the number in front of x instead of dividing",
    belief: "To undo 3x you multiply by 3.",
    category: "operation",
    concept: "inverse-ops",
    example: ["3x = 12", "x = 36"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const a = mono(side);
        const c = constVal(other);
        if (!a || !c || a.isOne() || a.isZero() || a.eq(Q.of(-1))) return [];
        return [[X, num(c.mul(a))]];
      }),
  },
  {
    id: "M-drop-neg",
    kind: "mal",
    eedi: [27160],
    name: "Lost the minus sign of the number in front of x",
    belief: "-2x = 8 and 2x = 8 have the same answer.",
    category: "negative-sign",
    concept: "negatives",
    example: ["-2x = 8", "x = 4"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const a = mono(side);
        const c = constVal(other);
        if (!a || !c || !a.isNeg() || c.isZero()) return [];
        return [[X, num(c.div(a.neg()))]];
      }),
  },
  {
    id: "M-distribute-first",
    kind: "mal",
    eedi: [21561],
    name: "Multiplied only the first term in the brackets",
    belief: "The number outside the brackets only meets the first term.",
    category: "property",
    concept: "distributive",
    example: ["3(x + 2) = 15", "3x + 2 = 15"],
    apply: (e) =>
      onSides(e, (n) => {
        if (!isDistributable(n)) return [];
        const k = (n.fs[0] as { k: "num"; v: Q }).v;
        const [first, ...rest] = terms(n.fs[1]!);
        return rest.length ? [add([scale(k, first!), ...rest])] : [];
      }),
  },
  {
    id: "M-minus-first",
    kind: "mal",
    eedi: [],
    name: "Changed the sign of only the first term after a minus",
    belief: "A minus in front of brackets only changes the first term.",
    category: "negative-sign",
    concept: "negatives",
    example: ["10 - (x - 4) = 3", "10 - x - 4 = 3"],
    apply: (e) =>
      onSides(e, (n) => {
        if (n.k === "neg" && n.a.k === "add") {
          const [first, ...rest] = n.a.terms;
          return [add([negate(first!), ...rest])];
        }
        if (isDistributable(n) && (n.fs[0] as { k: "num"; v: Q }).v.isNeg()) {
          const k = (n.fs[0] as { k: "num"; v: Q }).v;
          const [first, ...rest] = terms(n.fs[1]!);
          return rest.length ? [add([scale(k, first!), ...rest.map((t) => scale(k.neg(), t))])] : [];
        }
        return [];
      }),
  },
  {
    id: "M-combine-unlike",
    kind: "mal",
    eedi: [21609],
    name: "Joined an x-term and a plain number into one term",
    belief: "2x + 3 is the same as 5x.",
    category: "variable",
    concept: "like-terms",
    example: ["2x + 3 = 15", "5x = 15"],
    apply: (e) =>
      onSides(e, (n) => {
        if (n.k !== "add") return [];
        const out: Node[] = [];
        n.terms.forEach((t, i) => {
          const a = mono(t);
          if (!a) return;
          n.terms.forEach((u, j) => {
            if (u.k !== "num" || i === j) return;
            const rest = n.terms.filter((_, k) => k !== i && k !== j);
            out.push(add([...rest.slice(0, Math.min(i, j)), scale(a.add(u.v), X), ...rest.slice(Math.min(i, j))]));
          });
        });
        return out;
      }),
  },
  {
    id: "M-divide-some",
    kind: "mal",
    eedi: [27174],
    name: "Divided only some of the terms",
    belief: "When you divide, only the x-term and the other side need dividing.",
    category: "equality",
    concept: "balance",
    example: ["2x + 4 = 10", "x + 4 = 5"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const ts = terms(side);
        const xi = ts.findIndex(hasX);
        if (ts.length < 2 || xi < 0 || ts.filter(hasX).length > 1 || hasX(other)) return [];
        const a = mono(ts[xi]!);
        const c = constVal(other);
        if (!a || !c || a.isOne() || a.isZero()) return [];
        const k = Q.ONE.div(a);
        return [[add(ts.map((t, i) => (i === xi ? X : t))), num(c.mul(k))]];
      }),
  },
  {
    id: "M-clear-some",
    kind: "mal",
    eedi: [27714],
    name: "Multiplied only some of the terms to clear a fraction",
    belief: "To remove /3, multiply the fraction and the other side, and leave the rest.",
    category: "equality",
    concept: "balance",
    example: ["x/3 + 2 = 5", "x + 2 = 15"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const ts = terms(side);
        const fi = ts.findIndex((t) => t.k === "div" && t.b.k === "num" && hasX(t.a));
        if (ts.length < 2 || fi < 0 || hasX(other)) return [];
        const f = ts[fi] as { k: "div"; a: Node; b: { k: "num"; v: Q } };
        const c = constVal(other);
        if (!c) return [];
        return [[add(ts.map((t, i) => (i === fi ? f.a : t))), num(c.mul(f.b.v))]];
      }),
  },
  {
    id: "M-fraction-divide",
    kind: "mal",
    eedi: [27447],
    name: "Divided to undo a division",
    belief: "x/3 = 6 means x is 6 shared into 3.",
    category: "fraction",
    concept: "inverse-ops",
    example: ["x/3 = 6", "x = 2"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        if (side.k !== "div" || side.b.k !== "num" || !hasX(side.a)) return [];
        const c = constVal(other);
        if (!c) return [];
        return [[side.a, num(c.div(side.b.v))]];
      }),
  },
  {
    id: "M-fraction-subtract",
    kind: "mal",
    eedi: [21039],
    name: "Subtracted to get rid of the denominator",
    belief: "To remove /4 you take 4 away from both sides.",
    category: "fraction",
    concept: "inverse-ops",
    example: ["x/4 = 3", "x = -1"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        if (side.k !== "div" || side.b.k !== "num" || !hasX(side.a)) return [];
        const c = constVal(other);
        if (!c) return [];
        return [[side.a, num(c.sub(side.b.v))]];
      }),
  },
  {
    id: "M-reverse-subtract",
    kind: "mal",
    eedi: [13722, 28127],
    name: "Swapped the order of a subtraction",
    belief: "3x - 7 is the same as 7 - 3x, and 19x - 11x is the same as 11x - 19x.",
    category: "property",
    concept: "subtraction-order",
    example: ["3x - 7 = 8", "7 - 3x = 8"],
    apply: (e) =>
      onSides(e, (n) => {
        if (n.k !== "add") return [];
        const out: Node[] = [];
        const isNeg = (t: Node) => (t.k === "num" && t.v.isNeg()) || (mono(t)?.isNeg() ?? false);
        // a two-term side: p - q becomes q - p
        if (n.terms.length === 2) {
          const [p, q] = n.terms as [Node, Node];
          if (isNeg(q) && !isNeg(p)) out.push(add([negate(q), negate(p)]));
        }
        // like terms inside a longer sum: 19x - 11x becomes 11x - 19x
        if (n.terms.length > 2) {
          n.terms.forEach((p, i) => {
            n.terms.forEach((q, j) => {
              if (j <= i || isNeg(p) || !isNeg(q)) return;
              const like = (p.k === "num" && q.k === "num") || (mono(p) !== null && mono(q) !== null);
              if (!like) return;
              const ts = [...n.terms];
              ts[i] = negate(q);
              ts[j] = negate(p);
              out.push(add(ts));
            });
          });
        }
        return out;
      }),
  },
  {
    id: "M-negatives-sum",
    kind: "mal",
    eedi: [],
    name: "Two negatives combined into a positive",
    belief: "Putting two negative numbers together gives a positive number.",
    category: "negative-sign",
    concept: "negatives",
    example: ["x = -8 - 3", "x = 11"],
    apply: (e) =>
      onSides(e, (n) => {
        if (n.k !== "add") return [];
        const out: Node[] = [];
        n.terms.forEach((p, i) => {
          n.terms.forEach((q, j) => {
            if (j <= i || p.k !== "num" || q.k !== "num" || !p.v.isNeg() || !q.v.isNeg()) return;
            const rest = n.terms.filter((_, k) => k !== i && k !== j);
            out.push(add([...rest.slice(0, i), num(p.v.add(q.v).neg()), ...rest.slice(i)]));
          });
        });
        return out;
      }),
  },
  {
    id: "M-digit-coef",
    kind: "mal",
    eedi: [22130],
    name: "Read 3x as a two-digit number",
    belief: "3x means thirty-something, so x is the last digit.",
    category: "variable",
    concept: "coefficient",
    example: ["3x + 2x = 50", "30 + x + 20 + x = 50"],
    apply: (e) => {
      const swap = (n: Node): Node | null => {
        const a = mono(n);
        if (!a || !a.isInt() || a.cmp(Q.of(2)) < 0 || a.cmp(Q.of(9)) > 0) return null;
        return add([num(a.mul(Q.of(10))), X]);
      };
      const side = (n: Node): Node | null => {
        let changed = false;
        const ts = terms(n).map((t) => {
          const r = swap(t);
          if (r) changed = true;
          return r ?? t;
        });
        return changed ? add(ts) : null;
      };
      const l = side(e.l);
      const r = side(e.r);
      return l || r ? [{ l: l ?? e.l, r: r ?? e.r }] : [];
    },
  },
  {
    id: "M-distribute-second",
    kind: "mal",
    eedi: [23007, 27142],
    name: "Multiplied only the second term in the brackets",
    belief: "The number outside the brackets only meets the last term.",
    category: "property",
    concept: "distributive",
    example: ["3(x + 2) = 15", "x + 6 = 15"],
    apply: (e) =>
      onSides(e, (n) => {
        if (!isDistributable(n)) return [];
        const k = (n.fs[0] as { k: "num"; v: Q }).v;
        const ts = terms(n.fs[1]!);
        return ts.length === 2 ? [add([ts[0]!, scale(k, ts[1]!)])] : [];
      }),
  },
  {
    id: "M-bracket-add",
    kind: "mal",
    eedi: [21731],
    name: "Added the number outside the brackets instead of multiplying",
    belief: "3(x + 2) means 3 + x + 2.",
    category: "property",
    concept: "distributive",
    example: ["3(x + 2) = 15", "3 + x + 2 = 15"],
    apply: (e) =>
      onSides(e, (n) => (isDistributable(n) ? [add([n.fs[0]!, ...terms(n.fs[1]!)])] : [])),
  },
  {
    id: "M-ignore-factor",
    kind: "mal",
    eedi: [28294],
    name: "Ignored the number outside the brackets",
    belief: "The number in front of the brackets can be left out.",
    category: "property",
    concept: "distributive",
    example: ["3(x + 2) = 15", "x + 2 = 15"],
    apply: (e) => onSides(e, (n) => (isDistributable(n) ? [n.fs[1]!] : [])),
  },
  {
    id: "M-subtract-inside",
    kind: "mal",
    eedi: [16091],
    name: "Took a number out of the brackets by subtracting",
    belief: "In 3(x + 2) = 15 you can take 2 from 15 before dealing with the 3.",
    category: "property",
    concept: "distributive",
    example: ["3(x + 2) = 15", "3x = 13"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        if (!isDistributable(side)) return [];
        const c = constVal(other);
        const ts = terms(side.fs[1]!);
        const k = (side.fs[0] as { k: "num"; v: Q }).v;
        const xs = ts.filter(hasX);
        const cs = ts.filter((t) => !hasX(t));
        if (!c || xs.length !== 1 || cs.length !== 1) return [];
        return [[scale(k, xs[0]!), num(c.sub(lin(cs[0]!).b))]];
      }),
  },
  {
    id: "M-keep-coef",
    kind: "mal",
    eedi: [26832],
    name: "Stopped before dividing by the number in front of x",
    belief: "Once x is alone on one side, the number in front of it can be dropped.",
    category: "operation",
    concept: "coefficient",
    example: ["3x = 12", "x = 12"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const a = mono(side);
        const c = constVal(other);
        if (!a || !c || a.isOne() || a.isZero()) return [];
        return [[X, num(c)]];
      }),
  },
  {
    id: "M-undo-add-wrong",
    kind: "mal",
    eedi: [15433, 15432],
    name: "Divided or multiplied to undo an addition",
    belief: "To undo + 3 you divide (or multiply) by 3.",
    category: "operation",
    concept: "inverse-ops",
    example: ["x + 3 = 12", "x = 4"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const ts = terms(side);
        const c = constVal(other);
        if (ts.length !== 2 || !c) return [];
        const xi = ts.findIndex((t) => mono(t)?.isOne());
        const k = ts[1 - xi];
        if (xi < 0 || !k || k.k !== "num" || k.v.isZero()) return [];
        return [
          [X, num(c.div(k.v))],
          [X, num(c.mul(k.v))],
        ];
      }),
  },
  {
    id: "M-undo-divide-add",
    kind: "mal",
    eedi: [21040],
    name: "Added to undo a division",
    belief: "To remove /3 you add 3 to the other side.",
    category: "fraction",
    concept: "inverse-ops",
    example: ["x/3 = 6", "x = 9"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        if (side.k !== "div" || side.b.k !== "num" || !hasX(side.a)) return [];
        const c = constVal(other);
        return c ? [[side.a, num(c.add(side.b.v))]] : [];
      }),
  },
  {
    id: "M-move-reverse",
    kind: "mal",
    eedi: [23003],
    name: "Moved a number across and subtracted the wrong way round",
    belief: "To solve x + 5 = 12 you work out 5 - 12.",
    category: "negative-sign",
    concept: "subtraction-order",
    example: ["x + 5 = 12", "x = 5 - 12"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const ts = terms(side);
        const c = constVal(other);
        if (ts.length < 2 || !c) return [];
        return ts.flatMap((t, i) =>
          t.k === "num" && !hasX(t) ? [[add(ts.filter((_, j) => j !== i)), num(t.v.sub(c))] as [Node, Node]] : [],
        );
      }),
  },
  {
    id: "M-cancel-opposite",
    kind: "mal",
    eedi: [28289],
    name: "Cancelled matching terms with opposite signs on the two sides",
    belief: "+3 on one side and -3 on the other cancel out.",
    category: "equality",
    concept: "balance",
    example: ["2x + 3 = x - 3", "2x = x"],
    apply: (e) => {
      const out: Eq[] = [];
      const L = terms(e.l);
      const R = terms(e.r);
      L.forEach((p, i) =>
        R.forEach((q, j) => {
          try {
            const a = lin(p);
            const b = lin(q);
            if (a.a.add(b.a).isZero() && a.b.add(b.b).isZero() && !(a.a.isZero() && a.b.isZero())) {
              out.push({ l: add(L.filter((_, k) => k !== i)), r: add(R.filter((_, k) => k !== j)) });
            }
          } catch {
            /* non-linear term */
          }
        }),
      );
      return out;
    },
  },
  {
    id: "M-drop-x-term",
    kind: "mal",
    eedi: [26844],
    name: "Dropped the x-term from one side",
    belief: "When x is on both sides, one of them can be left out.",
    category: "equality",
    concept: "balance",
    example: ["3x + 2 = x + 10", "3x + 2 = 10"],
    apply: (e) => {
      if (!hasX(e.l) || !hasX(e.r)) return [];
      return bothWays(e, (side, other) => {
        const ts = terms(side);
        if (ts.length < 2) return [];
        return ts.flatMap((t, i) => (hasX(t) ? [[add(ts.filter((_, j) => j !== i)), other] as [Node, Node]] : []));
      });
    },
  },
  {
    id: "M-fraction-bar-minus",
    kind: "mal",
    eedi: [15151, 28203],
    name: "Read the fraction bar as a minus sign",
    belief: "x/3 means x - 3.",
    category: "fraction",
    concept: "division-order",
    example: ["x/3 = 6", "x - 3 = 6"],
    apply: (e) =>
      onSides(e, (n) => (n.k === "div" && n.b.k === "num" && hasX(n.a) ? [add([n.a, num(n.b.v.neg())])] : [])),
  },
  {
    id: "M-add-coef",
    kind: "mal",
    eedi: [15431],
    name: "Added the number in front of x to the other side",
    belief: "The 3 in 3x moves across like a term that was subtracted.",
    category: "operation",
    concept: "coefficient",
    example: ["3x = 12", "x = 15"],
    apply: (e) =>
      bothWays(e, (side, other) => {
        const a = mono(side);
        const c = constVal(other);
        if (!a || !c || a.isOne() || a.isZero()) return [];
        return [[X, num(c.add(a))]];
      }),
  },
];

export const RULES: Record<string, Rule> = Object.fromEntries([...CORRECT, ...MAL].map((r) => [r.id, r]));

export { uniq };
