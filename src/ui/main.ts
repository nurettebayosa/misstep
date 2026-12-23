import "./style.css";
import { showEq } from "../ast";
import { parseEq, unknownOf } from "../parse";
import { solve, type Sol } from "../linear";
import { leading, type Diagnosis } from "../diagnose";
import { MAL } from "../rules";
import { CONCEPTS } from "../concepts";
import { Q } from "../q";
import {
  analyze,
  answerProbe,
  needsProbe,
  nextProbe,
  result,
  startProbing,
  type Analysis,
  type ProbeQuestion,
  type ProbeState,
} from "../session";
import { predict } from "../probe";
import { EXAMPLES } from "./examples";
import evalResults from "../../eval/out/results.json";

const MAX_LINES = 12;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const editor = $<HTMLOListElement>("#editor");
const sheet = $<HTMLDivElement>("#sheet");
const threadSvg = document.querySelector("#thread") as SVGSVGElement;
const body = $<HTMLDivElement>("#analysis-body");
const announce = $<HTMLParagraphElement>("#announce");
const exampleSelect = $<HTMLSelectElement>("#example");
const sourceNote = $<HTMLParagraphElement>("#source");

// ---------- helpers ----------

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The student's own text, as written, with the unknown in maths italic and true minus and times signs. */
function typesetLine(text: string, unknown: string): string {
  const u = unknown.toLowerCase();
  return esc(text)
    .replace(/-/g, "\u2212")
    .replace(/\*/g, "\u00d7")
    .replace(/[a-zA-Z]/g, (c) => (c.toLowerCase() === u ? `<i class="v">${c}</i>` : c));
}

/** Equation text from the engine (only the letter x is a variable there) with the student's letter in maths italic. */
function eqHtml(text: string, unknown: string): string {
  return esc(text)
    .replace(/-/g, "\u2212")
    .replace(/x/g, `<i class="v">${esc(unknown)}</i>`);
}

const valueText = (s: Sol, u: string): string =>
  s.kind === "one" ? `${u} = ${s.x}` : s.kind === "all" ? `every ${u}` : `no ${u}`;

function valueHtml(s: Sol, u: string): string {
  if (s.kind === "one") return `<i class="v">${esc(u)}</i>&#8201;=&#8201;${esc(s.x.toString().replace("-", "\u2212"))}`;
  return s.kind === "all" ? `every <i class="v">${esc(u)}</i>` : `no <i class="v">${esc(u)}</i>`;
}

const lowerFirst = (t: string) => (/^[A-Z](?=[a-z\s])/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}

// ---------- editor ----------

interface Row {
  li: HTMLLIElement;
  input: HTMLInputElement;
  value: HTMLSpanElement;
  issue: HTMLParagraphElement;
  typeset: HTMLSpanElement;
  last: string;
}
const rows: Row[] = [];

function makeRow(text: string): Row {
  const li = document.createElement("li");
  li.className = "line";
  const no = document.createElement("span");
  no.className = "line-no";
  no.setAttribute("aria-hidden", "true");
  const input = document.createElement("input");
  input.type = "text";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.setAttribute("autocapitalize", "off");
  input.value = text;
  input.setAttribute("translate", "no");
  const typeset = document.createElement("span");
  typeset.className = "typeset";
  typeset.setAttribute("aria-hidden", "true");
  const field = document.createElement("span");
  field.className = "field";
  field.append(input, typeset);
  const value = document.createElement("span");
  value.className = "value";
  const issue = document.createElement("p");
  issue.className = "issue-text";
  issue.hidden = true;
  li.append(no, field, value, issue);
  const row: Row = { li, input, value, issue, typeset, last: "" };

  input.addEventListener("input", () => {
    lastEdit = { row, at: performance.now() };
    schedule();
  });
  input.addEventListener("blur", () => {
    if (lastEdit.row === row) lastEdit = { row: null, at: 0 };
    schedule();
  });
  input.addEventListener("keydown", (e) => onKey(e, row));
  return row;
}

function renumber() {
  rows.forEach((r, i) => {
    (r.li.querySelector(".line-no") as HTMLElement).textContent = String(i + 1);
    r.input.setAttribute("aria-label", i === 0 ? "Line 1, the equation to solve" : `Line ${i + 1} of your working`);
    r.input.placeholder = i === 0 ? "e.g. 3(x + 2) = 15\u2026" : i === 1 ? "your first step\u2026" : "";
    r.input.name = `line-${i + 1}`;
    r.issue.id = `issue-${i}`;
  });
  addBtn.disabled = rows.length >= MAX_LINES;
}

function insertRow(at: number, text = ""): Row {
  const row = makeRow(text);
  const before = rows[at]?.li ?? null;
  editor.insertBefore(row.li, before);
  rows.splice(at, 0, row);
  renumber();
  return row;
}

function removeRow(i: number) {
  const [r] = rows.splice(i, 1);
  r?.li.remove();
  renumber();
}

function setLines(lines: string[]) {
  while (rows.length) removeRow(0);
  (lines.length ? lines : [""]).slice(0, MAX_LINES).forEach((l, i) => insertRow(i, l));
  probe = null;
  shownMisstep = null;
  shownTo = null;
  lastEdit = { row: null, at: 0 };
  run();
}

function onKey(e: KeyboardEvent, row: Row) {
  const i = rows.indexOf(row);
  if (e.key === "Enter") {
    e.preventDefault();
    if (rows.length >= MAX_LINES) return;
    const r = insertRow(i + 1);
    r.input.focus();
    schedule();
  } else if (e.key === "Backspace" && row.input.value === "" && rows.length > 1) {
    e.preventDefault();
    removeRow(i);
    rows[Math.max(0, i - 1)]!.input.focus();
    schedule();
  } else if (e.key === "ArrowUp" && i > 0) {
    e.preventDefault();
    rows[i - 1]!.input.focus();
  } else if (e.key === "ArrowDown" && i < rows.length - 1) {
    e.preventDefault();
    rows[i + 1]!.input.focus();
  }
}

const addBtn = $<HTMLButtonElement>("#add-line");
addBtn.addEventListener("click", () => {
  if (rows.length >= MAX_LINES) return;
  const r = insertRow(rows.length);
  r.input.focus();
});
const STORE = "misstep:working";
function save() {
  try {
    const lines = rows.map((r) => r.input.value);
    if (lines.some((l) => l.trim())) localStorage.setItem(STORE, JSON.stringify({ lines, example: exampleSelect.value }));
    else localStorage.removeItem(STORE);
  } catch {
    /* private mode: nothing is kept, the page still works */
  }
}

/** Replace the working, keeping one step of undo when the student's own lines would be lost. */
function replaceWorking(lines: string[], note: string) {
  const before = rows.map((r) => r.input.value);
  const filledBefore = before.filter((l) => l.trim()).join("\n");
  const ownWork = filledBefore !== "" && !EXAMPLES.some((e) => e.lines.join("\n") === filledBefore);
  setLines(lines);
  sourceNote.textContent = note;
  if (ownWork) {
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "btn btn-quiet btn-inline";
    undo.textContent = "Undo";
    undo.addEventListener("click", () => {
      exampleSelect.value = "";
      sourceNote.textContent = "";
      setLines(before);
      rows[rows.length - 1]!.input.focus();
    });
    sourceNote.append(note ? " " : "", "Your working was replaced. ", undo);
  }
}

$<HTMLButtonElement>("#clear").addEventListener("click", () => {
  exampleSelect.value = "";
  replaceWorking([""], "");
  rows[0]!.input.focus();
});

for (const ex of EXAMPLES) {
  const o = document.createElement("option");
  o.value = ex.id;
  o.textContent = ex.label;
  exampleSelect.append(o);
}
const blank = document.createElement("option");
blank.value = "";
blank.textContent = "Your own working";
exampleSelect.append(blank);
exampleSelect.addEventListener("change", () => {
  const ex = EXAMPLES.find((e) => e.id === exampleSelect.value);
  if (!ex) return;
  replaceWorking(ex.lines, ex.source);
});

// ---------- analysis ----------

let timer = 0;
function schedule() {
  window.clearTimeout(timer);
  timer = window.setTimeout(run, 180);
}

let probe: { key: string; state: ProbeState; question: ProbeQuestion | null; step: number } | null = null;
/** The line being typed is not judged until Enter, leaving it, or a pause (Shute, 2008: feedback without intrusion). */
let lastEdit: { row: Row | null; at: number } = { row: null, at: 0 };
const PAUSE_MS = 1200;
/** The line number of the last misstep shown, so a repair can be acknowledged. */
let shownMisstep: number | null = null;
let shownTo: string | null = null;
let current: Analysis | null = null;

function lineSolutions(texts: string[], unknown: string): (Sol | null)[] {
  return texts.map((t) => {
    if (!t.trim()) return null;
    try {
      return solve(parseEq(t, unknown));
    } catch {
      return null;
    }
  });
}

function run() {
  const texts = rows.map((r) => r.input.value);
  const typing = lastEdit.row && document.activeElement === lastEdit.row.input && performance.now() - lastEdit.at < PAUSE_MS ? rows.indexOf(lastEdit.row) : -1;
  let pending = -1;
  if (typing >= 0 && texts[typing]!.trim()) {
    try {
      parseEq(texts[typing]!, unknownOf(texts.filter((t) => t.trim()).join(" ")));
    } catch {
      pending = typing; // still being written: judge it after the pause
      window.clearTimeout(timer);
      timer = window.setTimeout(run, PAUSE_MS - (performance.now() - lastEdit.at) + 20);
    }
  }
  const filled = texts.map((t, i) => ({ t: t.trim(), i })).filter((x) => x.t && x.i !== pending);
  let unknown = "x";
  try {
    unknown = unknownOf(filled.map((f) => f.t).join(" "));
  } catch {
    /* reported by analyze */
  }
  const sols = lineSolutions(texts, unknown);
  const a = analyze(filled.map((f) => f.t));
  current = a;
  // map analysis line indices (filled only) back to rows
  const rowOf = (k: number) => filled[k]?.i ?? -1;
  const wrongRow = a.firstWrong > 0 ? rowOf(a.firstWrong) : -1;
  const issueRows = new Map(a.issues.map((iss) => [rowOf(iss.line), iss.message]));

  rows.forEach((r, i) => {
    const s = sols[i];
    const text = s ? valueText(s, unknown) : "";
    r.li.dataset.state = i === wrongRow ? "changed" : "";
    const msg = issueRows.get(i);
    r.issue.hidden = !msg;
    r.issue.textContent = msg ? msg : "";
    if (msg) r.input.setAttribute("aria-describedby", r.issue.id);
    else r.input.removeAttribute("aria-describedby");
    r.input.setAttribute("aria-invalid", msg ? "true" : "false");
    r.typeset.innerHTML = `<span>${typesetLine(r.input.value, unknown)}</span>`;
    r.li.classList.toggle("has-typeset", r.input.value.trim() !== "");
    if (text !== r.last) {
      r.value.dataset.kind = s ? "one" : r.input.value.trim() ? "issue" : "none";
      r.value.innerHTML = s
        ? `<span class="value-chip" data-fresh>${valueHtml(s, unknown)}</span><span class="visually-hidden">, true when ${esc(text)}</span>`
        : i === pending
          ? `<span aria-hidden="true">\u2026</span>`
          : r.input.value.trim()
            ? `<span>not read</span>`
            : "";
      r.last = i === pending ? "\u2026" : text;
    }
  });

  save();
  fitMargin();
  drawThread(sols, wrongRow);
  renderAnalysis(a, unknown, wrongRow);
}

/** Widen the margin column for long values (e.g. x = -98765/4321), never past 45% of the sheet. */
function fitMargin() {
  sheet.style.removeProperty("--margin-col");
  const base = parseFloat(getComputedStyle(sheet).getPropertyValue("--margin-col")) || 140;
  const widest = Math.max(0, ...rows.map((r) => (r.value.querySelector(".value-chip") as HTMLElement | null)?.offsetWidth ?? 0));
  const pad = parseFloat(getComputedStyle(rows[0]!.value).paddingRight) || 16;
  const need = Math.ceil(widest + pad + 40);
  const cap = Math.floor(sheet.clientWidth * 0.45);
  if (need > base) sheet.style.setProperty("--margin-col", `${Math.min(need, cap)}px`);
}

// ---------- the thread ----------

const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(name: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

let lastThreadKey = "";
function drawThread(sols: (Sol | null)[], wrongRow: number) {
  const box = sheet.getBoundingClientRect();
  threadSvg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  const marginCol = parseFloat(getComputedStyle(sheet).getPropertyValue("--margin-col")) || 140;
  const shift = 12;
  // the thread runs just left of the widest value, so a long fraction never sits on it
  const chipLefts = rows
    .map((r) => r.value.querySelector(".value-chip")?.getBoundingClientRect().left)
    .filter((v): v is number => v !== undefined)
    .map((v) => v - box.left);
  const colLeft = box.width - marginCol;
  const x0 = Math.max(colLeft + 4, Math.min(colLeft + 10, ...chipLefts.map((l) => l - shift - 10)));
  const pts = rows.map((r, i) => {
    const b = r.li.getBoundingClientRect();
    return { y: b.top - box.top + Math.min(b.height, 52) / 2, sol: sols[i] };
  });

  const key = JSON.stringify([box.width, box.height, wrongRow, sols.map((s) => (s ? valueText(s, "x") : "-"))]);
  const animate = key !== lastThreadKey;
  lastThreadKey = key;
  threadSvg.replaceChildren();

  let track = x0;
  let prev: { x: number; y: number; sol: Sol } | null = null;
  pts.forEach((p, i) => {
    if (!p.sol) {
      prev = null;
      return;
    }
    if (prev) {
      const same = sameValue(prev.sol, p.sol);
      if (same) {
        threadSvg.append(svgEl("path", { class: "run", d: `M${prev.x} ${prev.y}V${p.y}` }));
      } else {
        const mid = (prev.y + p.y) / 2;
        const nx = track === x0 ? x0 + shift : x0;
        const isPen = i === wrongRow;
        // a dark casing under the yellow keeps the mark visible on the light sheet (WCAG 1.4.11)
        if (isPen) threadSvg.append(svgEl("path", { class: "casing", d: `M${prev.x} ${prev.y}V${mid}H${nx}V${p.y}` }));
        const path = svgEl("path", {
          class: isPen ? "jump" : "run",
          d: `M${prev.x} ${prev.y}V${mid}H${nx}V${p.y}`,
          ...(isPen ? {} : { "stroke-dasharray": "3 4" }),
        });
        threadSvg.append(path);
        track = nx;
      }
    }
    const x = prev && !sameValue(prev.sol, p.sol) ? track : prev ? prev.x : track;
    prev = { x, y: p.y, sol: p.sol };
  });

  // knots on top of the runs
  let t = x0;
  let pv: Sol | null = null;
  pts.forEach((p, i) => {
    if (!p.sol) {
      pv = null;
      return;
    }
    if (pv && !sameValue(pv, p.sol)) t = t === x0 ? x0 + shift : x0;
    threadSvg.append(svgEl("circle", { class: i === wrongRow ? "knot knot-changed" : "knot", cx: t, cy: p.y, r: i === wrongRow ? 5 : 4 }));
    pv = p.sol;
  });

  // the analyst's circle around the line that changed the answer
  if (wrongRow >= 0) {
    // circle the written line itself: the loop's left edge sits in the gap between the line number
    // and the first glyph (measured, so the 4px stroke and its casing never cover either)
    const row = rows[wrongRow]!;
    const li = row.li.getBoundingClientRect();
    const inp = row.input.getBoundingClientRect();
    const noRight = (row.li.querySelector(".line-no") as HTMLElement).getBoundingClientRect();
    const cs = getComputedStyle(row.input);
    const textLeft = inp.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    const numberRight = noRight.left + noRight.width / 2 + 6; // centred digits, about 12px wide
    const targetLeft = (numberRight + textLeft) / 2 - box.left;
    const right = Math.min(inp.right, box.left + x0 - 14) - box.left;
    const cy = li.top - box.top + Math.min(li.height, 52) / 2;
    const ry = Math.min(li.height, 52) / 2 + 2;
    // a hand-drawn loop that overshoots its start, like a pen on a replay
    const loop = (cx: number, rx: number) =>
      `M${cx - rx * 0.15} ${cy - ry} C ${cx + rx * 0.9} ${cy - ry * 1.08}, ${cx + rx * 1.04} ${cy + ry * 0.9}, ${cx} ${cy + ry} S ${cx - rx * 1.05} ${cy + ry * 0.2}, ${cx - rx * 0.92} ${cy - ry * 0.45} S ${cx - rx * 0.2} ${cy - ry * 1.1}, ${cx + rx * 0.25} ${cy - ry * 0.98}`;
    let leftGuess = targetLeft;
    let d = loop((leftGuess + right) / 2, (right - leftGuess) / 2);
    const probe = svgEl("path", { d }) as SVGPathElement;
    threadSvg.append(probe);
    for (let k = 0; k < 2; k++) {
      const bb = probe.getBBox();
      leftGuess += targetLeft - bb.x;
      d = loop((leftGuess + right) / 2, (right - leftGuess) / 2);
      probe.setAttribute("d", d);
    }
    probe.remove();
    const casing = svgEl("path", { class: `circle-casing${animate ? " draw" : ""}`, d });
    const circle = svgEl("path", { class: `circle${animate ? " draw" : ""}`, d });
    threadSvg.append(casing, circle);
    if (animate) {
      const len = String(Math.ceil((circle as SVGPathElement).getTotalLength()));
      circle.style.setProperty("--len", len);
      casing.style.setProperty("--len", len);
    }
  }
}

function sameValue(p: Sol, q: Sol): boolean {
  if (p.kind !== q.kind) return false;
  return p.kind !== "one" || p.x.eq((q as { kind: "one"; x: Q }).x);
}

function redrawThread() {
  if (current) drawThread(lineSolutions(rows.map((r) => r.input.value), current.unknown), rows.findIndex((r) => r.li.dataset.state === "changed"));
}
new ResizeObserver(redrawThread).observe(sheet);
// line heights change when the web fonts arrive; only the thread needs redrawing
document.fonts?.ready.then(redrawThread);

// ---------- the panel ----------

function say(text: string) {
  announce.textContent = text;
}

function renderAnalysis(a: Analysis, u: string, wrongRow: number) {
  const filledCount = a.lines.length;
  if (filledCount === 0) {
    body.innerHTML = `
      <div class="a-lead">
        <h3>Start with the equation</h3>
        <p class="a-sub">Type it on line 1, press Enter, and copy each line of your working underneath, exactly as you wrote it.</p>
      </div>
      <div class="empty-lines">
        <p>The value that makes each line true appears beside it. While it stays the same, the line down the margin stays straight.</p>
        <p>Where it changes, the line jumps. That is the step worth looking at.</p>
      </div>`;
    say("");
    return;
  }

  if (a.issues.length) {
    const iss = a.issues[0]!;
    const msg = iss.message.replace(/\.+$/, "");
    const letters = /one letter/i.test(msg);
    const title =
      iss.kind === "nonlinear" ? `Line ${iss.line + 1} is not a linear equation` : letters ? "Use one letter for the unknown" : `Line ${iss.line + 1} could not be read`;
    const help =
      iss.kind === "nonlinear"
        ? "Misstep checks equations like 3(x + 2) = 15, where x is never multiplied by itself."
        : letters
          ? `${esc(msg)}. Pick one letter and use it on every line.`
          : `${esc(msg)}. Write one equation per line with a single = sign, for example <span class="score">2<i class="v">${esc(u)}</i> + 3 = 11</span>.`;
    body.innerHTML = `
      <div class="a-lead">
        <h3>${title}</h3>
        <p class="a-sub">${help}</p>
      </div>`;
    say(`${title}.`);
    return;
  }

  const answer = a.answer ? a.answer : "";
  if (a.firstWrong < 0) {
    if (filledCount === 1) {
      body.innerHTML = `
        <div class="a-lead">
          <h3>Line 1 is true when ${esc(answer).replace(/^(\w)/, `<i class="v">$1</i>`)}</h3>
          <p class="a-sub">Now add the first step of your working on line 2.</p>
        </div>`;
      say(`Line 1 is true when ${answer}.`);
      return;
    }
    const repaired = shownMisstep !== null && shownMisstep <= filledCount;
    const verdict = repaired
      ? `You fixed line ${shownMisstep}`
      : a.finished
        ? "Every line keeps the same answer"
        : "So far every line keeps the same answer";
    body.innerHTML = `
      <div class="a-lead">
        <h3 tabindex="-1">${verdict}</h3>
        <p class="a-sub">${repaired ? "The thread is straight again: " : ""}all ${filledCount} lines are true when ${eqAnswer(answer, u)}. ${a.finished ? "Your working holds." : "Keep going; each line is checked when you finish it."}</p>
      </div>`;
    say(`${verdict}. ${answer}.`);
    return;
  }

  const d = a.diagnosis!;
  const lineNo = wrongRow + 1;
  const toVal = (() => {
    const q = lineSolutions([a.lines[a.firstWrong]!], u)[0];
    return q ? valueText(q, u) : null;
  })();
  // a repaired line leaves the lines below it carrying the old answer: that is not a new mistake
  if (shownMisstep !== null && lineNo > shownMisstep && toVal !== null && toVal === shownTo) {
    body.innerHTML = `
      <div class="a-lead">
        <h3 tabindex="-1">Line ${shownMisstep} is fixed</h3>
        <p class="a-sub">The lines below it still carry the old answer, <span class="score">${esc(toVal).replace(/-/g, "\u2212")}</span>. Work them again from line ${shownMisstep}.</p>
      </div>
      <div class="a-actions"><button class="btn btn-primary" type="button" data-act="redo">Continue from line ${lineNo}</button></div>`;
    body.querySelector('[data-act="redo"]')?.addEventListener("click", () => {
      const input = rows[lineNo - 1]!.input;
      input.focus();
      input.select();
    });
    say(`Line ${shownMisstep} is fixed. The lines below still carry the old answer.`);
    return;
  }
  shownMisstep = lineNo;
  shownTo = toVal;
  const prevLine = a.lines[a.firstWrong - 1]!;
  const theirLine = a.lines[a.firstWrong]!;
  const fromTo = changeText(a, u);

  if (!d.matches.length && !d.slip) {
    body.innerHTML = `
      ${headHtml(lineNo, fromTo)}
      <div class="a-block">
        <h4 class="label">No known belief fits</h4>
        <p>None of the 28 beliefs Misstep knows turns line ${lineNo - 1} into line ${lineNo}, so it will not guess.</p>
        ${revealHtml(a, u)}
      </div>`;
    say(`Line ${lineNo} changed the answer. No known belief explains it.`);
    return;
  }

  const strongest = d.matches[0];
  if (d.slip && (!strongest || strongest.strength === "answer")) {
    body.innerHTML = `
      ${headHtml(lineNo, fromTo)}
      <div class="a-block">
        <h4 class="label">Looks like a slip, not a belief</h4>
        <p class="belief">One number is off, and nothing else changed. You probably meant</p>
        <div class="proof"><div class="proof-row" data-match><span class="who">Line ${lineNo}</span><span class="eq">${eqHtml(showEq(d.slip.intended), u)}</span></div></div>
        <p class="meta">Booth and colleagues (2014) count arithmetic slips separately from beliefs about algebra.</p>
      </div>`;
    say(`Line ${lineNo} looks like an arithmetic slip.`);
    return;
  }

  // probing
  const key = `${a.firstWrong}|${prevLine}|${theirLine}`;
  if (!probe || probe.key !== key) {
    const state = startProbing(d, hash(key));
    probe = { key, state, question: needsProbe(state) ? nextProbe(state) : null, step: 1 };
  }
  if (probe.question) renderProbe(a, d, u, lineNo, fromTo);
  else renderResult(a, d, u, lineNo, fromTo);
}

function eqAnswer(answer: string, u: string): string {
  return esc(answer).replace(new RegExp(`^${u}`), `<i class="v">${esc(u)}</i>`).replace(/-/g, "\u2212");
}

function changeText(a: Analysis, u: string): string {
  const texts = a.lines;
  const sols = lineSolutions(texts, u);
  const p = sols[a.firstWrong - 1];
  const q = sols[a.firstWrong];
  return p && q ? `from ${valueHtml(p, u)} to ${valueHtml(q, u)}` : "";
}

function headHtml(lineNo: number, fromTo: string): string {
  return `
    <div class="a-lead">
      <h3 tabindex="-1">Line ${lineNo} changed the answer</h3>
      <p class="fromto score">${fromTo}</p>
    </div>`;
}

function revealHtml(a: Analysis, u: string): string {
  if (!a.ordinaryNext) return "";
  return `
    <details class="reveal">
      <summary>Show a usual next line after line ${a.firstWrong}</summary>
      <p>${eqHtml(a.ordinaryNext.replace(new RegExp(u, "g"), "x"), u)}</p>
    </details>`;
}

function renderProbe(a: Analysis, d: Diagnosis, u: string, lineNo: number, fromTo: string) {
  const st = probe!.state;
  const q = probe!.question!;
  const fits = st.hyps.filter((h) => h !== "none").map((id) => MAL.find((m) => m.id === id)!);
  const asked = st.asked.length;
  body.innerHTML = `
    ${headHtml(lineNo, fromTo)}
    <div class="a-block probe">
      <p>${asked ? "Thanks. One more to be sure." : `${fits.length === 1 ? "One belief fits line " + lineNo + ", but not for certain." : fits.length + " beliefs fit line " + lineNo + "."} Before saying which, one question tells them apart. Solve it on paper or in your head.`}</p>
      <p class="probe-q">${eqHtml(q.problem, u)}</p>
      <form id="probe-form" novalidate>
        <label for="probe-answer"><i class="v">${esc(u)}</i> =</label>
        <input id="probe-answer" inputmode="decimal" autocomplete="off" aria-describedby="probe-err" />
        <button class="btn btn-primary" type="submit">Check my answer</button>
        <p class="err" id="probe-err" role="alert"></p>
      </form>
      <details class="reveal">
        <summary>Which beliefs are in the running?</summary>
        <ul class="candidates">${fits.map((m) => `<li>${esc(m.belief ?? m.name)}</li>`).join("")}${st.hyps.includes("none") ? "<li>No belief at all: a one-off slip.</li>" : ""}</ul>
      </details>
    </div>`;
  say(`Line ${lineNo} changed the answer. ${fits.length} beliefs fit. One question: solve ${q.problem.replace(/x/g, u)}.`);
  const form = document.querySelector("#probe-form") as HTMLFormElement;
  const input = document.querySelector("#probe-answer") as HTMLInputElement;
  const err = document.querySelector("#probe-err") as HTMLParagraphElement;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = Q.parse(input.value.replace(/\s+/g, "").replace(/^[a-z]=/i, ""));
    if (!v) {
      err.textContent = "Type a number, such as 4, -2, 2.5 or 3/5.";
      input.focus();
      return;
    }
    const state = answerProbe(st, q.problem, v.toString());
    probe = { key: probe!.key, state, question: needsProbe(state) ? nextProbe(state) : null, step: 1 };
    renderAnalysis(current!, u, lineNo - 1);
    const h = body.querySelector("h3") as HTMLElement | null;
    h?.focus({ preventScroll: true });
    h?.scrollIntoView({ block: "nearest" });
  });
}

/** Why the check question decided: the student's answer, what this belief predicts, and what the rival belief would have given. */
function probeEvidence(st: ProbeState, ruleId: string, u: string): string {
  const last = st.asked[st.asked.length - 1];
  if (!last) return "";
  const eq = parseEq(last.problem);
  const ans = (s: string) => `<i class="v">${esc(u)}</i>\u2009=\u2009${esc(s.replace(/-/g, "\u2212"))}`;
  const mine = predict(MAL.find((m) => m.id === ruleId)!, eq);
  const correct = predict(null, eq)[0];
  const rival = st.hyps
    .filter((h) => h !== "none" && h !== ruleId)
    .map((h) => MAL.find((m) => m.id === h)!)
    .map((m) => ({ m, a: predict(m, eq) }))
    .find(({ a }) => !a.includes(last.answer));
  const mineText = mine.includes(last.answer)
    ? last.answer === correct
      ? "the right answer, and this belief gives it too because it doesn't touch that question"
      : "what this belief predicts"
    : "closest to this belief";
  const rivalText = rival ? ` \u201c${esc(rival.m.name)}\u201d would have given ${ans(rival.a[0]!)}.` : "";
  const more = st.asked.length > 1 ? ` (after ${st.asked.length} check questions)` : "";
  return `<p class="meta">Check question${more}: ${eqHtml(showEq(eq), u)}. You answered ${ans(last.answer)}: ${mineText}.${rivalText}</p>`;
}

const ICON_YES = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>`;
const ICON_NO = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>`;

function renderResult(a: Analysis, d: Diagnosis, u: string, lineNo: number, fromTo: string) {
  const st = probe!.state;
  const r = result(st, hash(probe!.key));
  if (!r.ruleId) {
    body.innerHTML = `
      ${headHtml(lineNo, fromTo)}
      <div class="a-block">
        <h4 class="label">Your answers point to a slip</h4>
        <p class="belief">You solved the check question the usual way, so line ${lineNo} was most likely a one-off slip rather than a belief.</p>
        ${revealHtml(a, u)}
      </div>`;
    say(`Line ${lineNo}: most likely a slip.`);
    return;
  }
  const rule = MAL.find((m) => m.id === r.ruleId)!;
  const match = d.matches.find((m) => m.rule.id === r.ruleId) ?? leading(d)[0]!;
  const concept = r.concept ?? CONCEPTS[rule.concept!]!;
  const probes = st.asked;
  const extra = match.extraSteps
    ? `Your line also does ${match.extraSteps === 1 ? "one ordinary step" : `${match.extraSteps} ordinary steps`} on top of it.`
    : "Exactly your line.";
  const eedi = rule.eedi?.length ? ` · Eedi misconception ${rule.eedi.join(", ")}` : "";
  const step = probe!.step;
  const stepOne = `
    <div class="a-block">
      <p class="belief">Line ${lineNo} seems to assume that ${esc(lowerFirst(rule.belief ?? rule.name))}</p>
      <p class="meta">${esc(rule.name)}${eedi}</p>
      ${probeEvidence(st, rule.id, u)}
    </div>
    <div class="a-block">
      <h4 class="label">The proof</h4>
      <div class="proof">
        <div class="proof-row"><span class="who">Line ${lineNo - 1}</span><span class="eq">${eqHtml(showEq(parseEq(a.lines[a.firstWrong - 1]!, u)), u)}</span></div>
        <div class="proof-row" data-match><span class="who">That belief gives</span><span class="eq">${eqHtml(showEq(match.produced), u)}</span></div>
        <div class="proof-row"><span class="who">Your line ${lineNo}</span><span class="eq">${eqHtml(showEq(parseEq(a.lines[a.firstWrong]!, u)), u)}</span></div>
      </div>
      <p class="proof-note">${extra}</p>
    </div>
    <div class="a-block a-next">
      <p>Try fixing line ${lineNo} yourself. When it keeps the answer, the thread straightens.</p>
      <div class="a-actions">
        <button class="btn btn-primary" type="button" data-act="fix">Fix line ${lineNo}</button>
        ${step < 2 ? `<button class="btn btn-ghost" type="button" data-act="idea">Show the idea first</button>` : ""}
      </div>
    </div>`;
  const stepTwo = `
    <div class="a-block" data-step="2">
      <h4 class="label" tabindex="-1">The idea to keep</h4>
      <p class="belief">${esc(concept.idea)}</p>
      <div class="contrast">
        <div class="yes">${ICON_YES}<span>${eqHtml(concept.contrast[0], "x")}</span></div>
        <div class="no">${ICON_NO}<span>${eqHtml(concept.contrast[1], "x")}</span></div>
      </div>
      ${revealHtml(a, u)}
      ${step < 3 && r.practice.length ? `<div class="a-actions"><button class="btn btn-ghost" type="button" data-act="practice">Try two more like this</button></div>` : ""}
    </div>`;
  const stepThree = r.practice.length
    ? `<div class="a-block" data-step="3">
      <h4 class="label" tabindex="-1">Two more like this</h4>
      <ul class="practice">${r.practice
        .map((p) => `<li><span>${eqHtml(p.problem, "x")}</span><button class="btn" type="button" data-problem="${esc(p.problem)}">Work it here</button></li>`)
        .join("")}</ul>
    </div>`
    : "";
  body.innerHTML = `${headHtml(lineNo, fromTo)}${stepOne}${step >= 2 ? stepTwo : ""}${step >= 3 ? stepThree : ""}`;

  const go = (n: number) => {
    probe!.step = n;
    renderResult(a, d, u, lineNo, fromTo);
    const label = body.querySelector(`[data-step="${n}"] .label`) as HTMLElement | null;
    label?.focus({ preventScroll: true });
    label?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  body.querySelector('[data-act="idea"]')?.addEventListener("click", () => go(2));
  body.querySelector('[data-act="practice"]')?.addEventListener("click", () => go(3));
  body.querySelectorAll<HTMLButtonElement>("[data-problem]").forEach((b) =>
    b.addEventListener("click", () => {
      exampleSelect.value = "";
      replaceWorking([b.dataset.problem!.replace(/\u2212/g, "-"), ""], "Practice problem. Misstep checks each line when you finish it.");
      rows[1]!.input.focus();
      document.querySelector("#working-title")?.scrollIntoView({ block: "start" });
    }),
  );
  body.querySelector('[data-act="fix"]')?.addEventListener("click", () => {
    const input = rows[lineNo - 1]!.input;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  say(`Line ${lineNo} changed the answer. It seems to assume: ${rule.belief ?? rule.name}`);
}

// ---------- evidence ----------

function renderEvidence() {
  const s = evalResults.summary;
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const groups: { title: string; bars: { label: string; value: number; quiet?: boolean }[]; note: string }[] = [
    {
      title: "One belief named, from the same wrong line",
      bars: [
        { label: "Reading the steps", value: s.uniqueFromSteps },
        { label: "Final answer only", value: s.uniqueFromAnswer, quiet: true },
      ],
      note: "Share of simulated lines that point to exactly one of the 28 beliefs.",
    },
    {
      title: "Right belief after at most three check questions",
      bars: [
        { label: "No careless answers", value: s.probes["slip 0"].accuracyAll },
        { label: "1 answer in 10 careless", value: s.probes["slip 0.1"].accuracyAll },
        { label: "1 answer in 5 careless", value: s.probes["slip 0.2"].accuracyAll },
      ],
      note: "When the line fits several beliefs, the check questions decide.",
    },
    {
      title: "Arithmetic slips",
      bars: [
        { label: "Told apart from beliefs", value: s.slips.recognisedAsSlip },
        { label: "Wrongly put down to a belief", value: s.slips.wronglyBlamedOnRule, quiet: true },
      ],
      note: "One number off by one or two, or one digit changed.",
    },
  ];
  const ev = document.querySelector("#evidence") as HTMLDivElement;
  ev.innerHTML = groups
    .map(
      (g) => `<figure class="ev-group">
        <figcaption><h4>${esc(g.title)}</h4><p>${esc(g.note)}</p></figcaption>
        <ul class="bars">${g.bars
          .map(
            (b) => `<li class="${b.quiet ? "quiet" : ""}">
              <span class="bar-label">${esc(b.label)}</span>
              <span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${(b.value * 100).toFixed(1)}%"></span></span>
              <span class="bar-value">${pct(b.value)}</span>
            </li>`,
          )
          .join("")}</ul>
      </figure>`,
    )
    .join("");
}

// ---------- start ----------

renderEvidence();
let restored: { lines: string[]; example: string } | null = null;
try {
  restored = JSON.parse(localStorage.getItem(STORE) ?? "null");
} catch {
  restored = null;
}
if (restored && Array.isArray(restored.lines) && restored.lines.some((l) => typeof l === "string" && l.trim())) {
  const ex = EXAMPLES.find((e) => e.id === restored!.example);
  exampleSelect.value = ex ? ex.id : "";
  sourceNote.textContent = ex ? ex.source : "Your working from last time, kept on this device only.";
  setLines(restored.lines.map(String));
} else {
  const first = EXAMPLES[0]!;
  exampleSelect.value = first.id;
  sourceNote.textContent = first.source;
  setLines(first.lines);
}
