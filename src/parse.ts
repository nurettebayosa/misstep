import { Q } from "./q";
import { type Eq, type Node, X, add, div, mul, negate, num } from "./ast";

export class ParseError extends Error {
  constructor(
    message: string,
    readonly pos: number,
  ) {
    super(message);
  }
}

type Tok = { t: "num"; v: Q; pos: number } | { t: "x"; pos: number } | { t: "op"; v: string; pos: number };

/** The one letter used as the unknown in a line (x if none). */
export function unknownOf(src: string): string {
  const letters = new Set((src.match(/[a-zA-Z]/g) ?? []).map((c) => c.toLowerCase()));
  if (letters.size > 1) throw new ParseError(`Use one letter for the unknown (found ${[...letters].join(", ")})`, 0);
  return [...letters][0] ?? "x";
}

function tokenize(src: string, unknown = "x"): Tok[] {
  const s = src
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[\u00d7\u00b7\u22c5]/g, "*")
    .replace(/\u00f7/g, "/")
    .replace(/,/g, ".");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === " " || c === "\t") {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));
      if (!m) throw new ParseError("A dot needs a number next to it, as in 0.5", i);
      const v = Q.parse(m[0].endsWith(".") ? m[0].slice(0, -1) : m[0]);
      if (!v) throw new ParseError(`\u201c${m[0]}\u201d is not a number`, i);
      out.push({ t: "num", v, pos: i });
      i += m[0].length;
      continue;
    }
    if (c.toLowerCase() === unknown) {
      out.push({ t: "x", pos: i });
      i++;
      continue;
    }
    if ("+-*/()=".includes(c)) {
      out.push({ t: "op", v: c, pos: i });
      i++;
      continue;
    }
    if (/[a-zA-Z]/.test(c)) throw new ParseError(`Use one letter for the unknown (found \u201c${c}\u201d)`, i);
    throw new ParseError(`\u201c${c}\u201d is not used in equations here; use numbers, one letter, + \u2212 \u00d7 \u00f7 and brackets`, i);
  }
  return out;
}

class Parser {
  private i = 0;
  constructor(
    private readonly toks: Tok[],
    private readonly len: number,
  ) {}

  private peek(): Tok | undefined {
    return this.toks[this.i];
  }
  private isOp(v: string): boolean {
    const t = this.peek();
    return t?.t === "op" && t.v === v;
  }
  private pos(): number {
    return this.peek()?.pos ?? this.len;
  }

  equation(): Eq {
    const l = this.expr();
    if (!this.isOp("=")) throw new ParseError("Each line needs one = sign", this.pos());
    this.i++;
    const r = this.expr();
    if (this.peek()) {
      const t = this.peek()!;
      throw new ParseError(t.t === "op" && t.v === "=" ? "Only one = sign per line" : "Something after the equation is left over; check for a missing sign between terms", t.pos);
    }
    return { l, r };
  }

  expression(): Node {
    const e = this.expr();
    if (this.peek()) throw new ParseError("Something is left over; check for a missing sign between terms", this.pos());
    return e;
  }

  private expr(): Node {
    const ts: Node[] = [this.term()];
    while (this.isOp("+") || this.isOp("-")) {
      const minus = this.isOp("-");
      this.i++;
      const t = this.term();
      ts.push(minus ? negate(t) : t);
    }
    return add(ts);
  }

  private term(): Node {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (this.isOp("*")) {
        this.i++;
        left = times(left, this.unary());
      } else if (this.isOp("/")) {
        this.i++;
        const b = this.unary();
        if (b.k === "num" && b.v.isZero()) throw new ParseError("Division by zero", this.pos());
        left = div(left, b);
      } else if (t && (t.t === "x" || t.t === "num" || (t.t === "op" && t.v === "("))) {
        // implicit multiplication: 3x, 2(x + 1), (x + 1)(2)
        left = times(left, this.primary());
      } else {
        return left;
      }
    }
  }

  private unary(): Node {
    if (this.isOp("-")) {
      this.i++;
      return negate(this.unary());
    }
    if (this.isOp("+")) {
      this.i++;
      return this.unary();
    }
    return this.primary();
  }

  private primary(): Node {
    const t = this.peek();
    if (!t) throw new ParseError("The line ends too early", this.len);
    if (t.t === "num") {
      this.i++;
      return num(t.v);
    }
    if (t.t === "x") {
      this.i++;
      return X;
    }
    if (t.v === "(") {
      this.i++;
      const e = this.expr();
      if (!this.isOp(")")) throw new ParseError("A bracket is not closed", this.pos());
      this.i++;
      return e;
    }
    throw new ParseError(t.v === "=" ? "Something is missing before =" : `\u201c${t.v}\u201d needs a number or the letter next to it`, t.pos);
  }
}

function times(a: Node, b: Node): Node {
  // 1/2n is read as the coefficient 1/2 in front of n.
  if (a.k === "div" && a.a.k === "num" && a.b.k === "num" && (b.k === "x" || b.k === "add")) {
    return mul(num(a.a.v.div(a.b.v)), b);
  }
  // A number in front of x or a bracket is a coefficient: 3·x → 3x, -1·(…) → -(…).
  if (a.k === "num" && (b.k === "x" || b.k === "add")) {
    return a.v.isOne() ? b : mul(a, b);
  }
  const fs = [...(a.k === "mul" ? a.fs : [a]), ...(b.k === "mul" ? b.fs : [b])];
  return mul(...fs);
}

/** Trying every belief on a line grows fast with its length: a pasted page would freeze the tab. */
export const MAX_LINE = 120;

export function parseEq(src: string, unknown = unknownOf(src)): Eq {
  if (src.length > MAX_LINE) throw new ParseError(`This line is too long to check (${MAX_LINE} characters at most)`, MAX_LINE);
  return new Parser(tokenize(src, unknown), src.length).equation();
}

export function parseExpr(src: string, unknown = unknownOf(src)): Node {
  return new Parser(tokenize(src, unknown), src.length).expression();
}
