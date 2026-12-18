// Exact rational numbers on BigInt, always stored in lowest terms with a positive denominator.

export class Q {
  readonly n: bigint;
  readonly d: bigint;

  private constructor(n: bigint, d: bigint) {
    this.n = n;
    this.d = d;
  }

  static of(n: bigint | number, d: bigint | number = 1n): Q {
    let nn = typeof n === "number" ? BigInt(n) : n;
    let dd = typeof d === "number" ? BigInt(d) : d;
    if (dd === 0n) throw new RangeError("division by zero");
    if (dd < 0n) {
      nn = -nn;
      dd = -dd;
    }
    const g = gcd(nn < 0n ? -nn : nn, dd);
    return new Q(nn / g, dd / g);
  }

  /** Parses "12", "-3", "2.5", "-7/4". */
  static parse(text: string): Q | null {
    const s = text.trim().replace(/\u2212/g, "-");
    let m = /^(-?)(\d+)\s*\/\s*(\d+)$/.exec(s);
    if (m) {
      const den = BigInt(m[3]!);
      if (den === 0n) return null;
      return Q.of((m[1] ? -1n : 1n) * BigInt(m[2]!), den);
    }
    m = /^(-?)(\d*)(?:\.(\d+))?$/.exec(s);
    if (!m || (m[2] === "" && m[3] === undefined)) return null;
    const frac = m[3] ?? "";
    const whole = BigInt((m[2] || "0") + frac);
    return Q.of((m[1] ? -1n : 1n) * whole, 10n ** BigInt(frac.length));
  }

  static readonly ZERO = Q.of(0);
  static readonly ONE = Q.of(1);

  add(o: Q): Q {
    return Q.of(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Q): Q {
    return Q.of(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Q): Q {
    return Q.of(this.n * o.n, this.d * o.d);
  }
  div(o: Q): Q {
    if (o.n === 0n) throw new RangeError("division by zero");
    return Q.of(this.n * o.d, this.d * o.n);
  }
  neg(): Q {
    return Q.of(-this.n, this.d);
  }
  abs(): Q {
    return this.n < 0n ? this.neg() : this;
  }
  isZero(): boolean {
    return this.n === 0n;
  }
  isOne(): boolean {
    return this.n === 1n && this.d === 1n;
  }
  isInt(): boolean {
    return this.d === 1n;
  }
  isNeg(): boolean {
    return this.n < 0n;
  }
  eq(o: Q): boolean {
    return this.n === o.n && this.d === o.d;
  }
  cmp(o: Q): number {
    const l = this.n * o.d;
    const r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  toNumber(): number {
    return Number(this.n) / Number(this.d);
  }
  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`;
  }
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a === 0n ? 1n : a;
}
