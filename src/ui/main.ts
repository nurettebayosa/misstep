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
  const value = document.createElement("span");
  value.className = "value";
  const issue = document.createElement("p");
  issue.className = "issue-text";
  issue.hidden = true;
  li.append(no, input, value, issue);
  const row: Row = { li, input, value, issue, last: "" };

  input.addEventListener("input", schedule);
  input.addEventListener("keydown", (e) => onKey(e, row));
  return row;
}

function renumber() {
  rows.forEach((r, i) => {
    (r.li.querySelector(".line-no") as HTMLElement).textContent = String(i + 1);
    r.input.setAttribute("aria-label", i === 0 ? "Line 1, the equation to solve" : `Line ${i + 1} of your working`);
    r.input.placeholder = i === 0 ? "e.g. 3(x + 2) = 15" : i === 1 ? "your first step" : "";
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
$<HTMLButtonElement>("#clear").addEventListener("click", () => {
  exampleSelect.value = "";
  sourceNote.textContent = "";
  setLines([""]);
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
  sourceNote.textContent = ex.source;
  setLines(ex.lines);
});

// ---------- analysis ----------

let timer = 0;
function schedule() {
  window.clearTimeout(timer);
  timer = window.setTimeout(run, 180);
}

let probe: { key: string; state: ProbeState; question: ProbeQuestion | null } | null = null;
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
  const filled = texts.map((t, i) => ({ t: t.trim(), i })).filter((x) => x.t);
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
    if (text !== r.last) {
      r.value.dataset.kind = s ? "one" : r.input.value.trim() ? "issue" : "none";
      r.value.innerHTML = s
        ? `<span class="value-chip" data-fresh>${valueHtml(s, unknown)}</span><span class="visually-hidden">, true when ${esc(text)}</span>`
        : r.input.value.trim()
          ? `<span>not read</span>`
          : "";
      r.last = text;
    }
  });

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
    // circle the written line itself, leaving the margin and its thread clear
    const li = rows[wrongRow]!.li.getBoundingClientRect();
    const inp = rows[wrongRow]!.input.getBoundingClientRect();
    const left = li.left + 4;
    const right = Math.min(inp.right, box.left + x0 - 14);
    const cx = (left + right) / 2 - box.left;
    const cy = li.top - box.top + Math.min(li.height, 52) / 2;
    const rx = (right - left) / 2;
    const ry = Math.min(li.height, 52) / 2 + 2;
    // a hand-drawn loop that overshoots its start, like a pen on a replay
    const d = `M${cx - rx * 0.15} ${cy - ry} C ${cx + rx * 0.9} ${cy - ry * 1.08}, ${cx + rx * 1.04} ${cy + ry * 0.9}, ${cx} ${cy + ry} S ${cx - rx * 1.05} ${cy + ry * 0.2}, ${cx - rx * 0.92} ${cy - ry * 0.45} S ${cx - rx * 0.2} ${cy - ry * 1.1}, ${cx + rx * 0.25} ${cy - ry * 0.98}`;
    const circle = svgEl("path", { class: `circle${animate ? " draw" : ""}`, d });
    threadSvg.append(circle);
    if (animate) {
      const len = (circle as SVGPathElement).getTotalLength();
      circle.style.setProperty("--len", String(Math.ceil(len)));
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
        <p>The value of <i class="v">x</i> appears beside every line. While it stays the same, the line down the margin stays straight.</p>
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
    const verdict = a.finished ? "Every line keeps the same answer" : "So far every line keeps the same answer";
    body.innerHTML = `
      <div class="a-lead">
        <h3>${verdict}</h3>
        <p class="a-sub">All ${filledCount} lines are true when ${eqAnswer(answer, u)}. ${a.finished ? "Your working holds." : "Keep going; the check runs as you type."}</p>
      </div>`;
    say(`${verdict}. ${answer}.`);
    return;
  }

  const d = a.diagnosis!;
  const lineNo = wrongRow + 1;
  const prevLine = a.lines[a.firstWrong - 1]!;
  const theirLine = a.lines[a.firstWrong]!;
  const fromTo = changeText(a, u);

  if (!d.matches.length && !d.slip) {
    body.innerHTML = `
      ${headHtml(lineNo, fromTo)}
      <div class="a-block">
        <p class="label">No known belief fits</p>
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
        <p class="label">Looks like a slip, not a belief</p>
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
    probe = { key, state, question: needsProbe(state) ? nextProbe(state) : null };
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
      <p class="a-sub score">${fromTo}</p>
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
      <p class="label">${fits.length === 1 ? "One belief fits, but not for certain" : `${fits.length} beliefs fit line ${lineNo}`}</p>
      <p>${asked ? "Thanks. One more to be sure." : "Before saying which, one question tells them apart. Solve it on paper or in your head."}</p>
      <p class="probe-q">${eqHtml(q.problem, u)}</p>
      <form id="probe-form" novalidate>
        <label for="probe-answer"><i class="v">${esc(u)}</i> =</label>
        <input id="probe-answer" inputmode="decimal" autocomplete="off" aria-describedby="probe-err" />
        <button class="btn btn-pen" type="submit">Check my answer</button>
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
    probe = { key: probe!.key, state, question: needsProbe(state) ? nextProbe(state) : null };
    renderAnalysis(current!, u, lineNo - 1);
    const h = body.querySelector("h3") as HTMLElement | null;
    h?.focus({ preventScroll: true });
    h?.scrollIntoView({ block: "nearest" });
  });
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
        <p class="label">Your answers point to a slip</p>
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
  body.innerHTML = `
    ${headHtml(lineNo, fromTo)}
    <div class="a-block">
      <p class="label">What the step seems to assume</p>
      <p class="belief">${esc(rule.belief ?? rule.name)}</p>
      <p class="meta">${esc(rule.name)}${eedi}${probes.length ? ` · confirmed by your answer to ${probes.length === 1 ? "the check question" : `${probes.length} check questions`}` : ""}</p>
    </div>
    <div class="a-block">
      <p class="label">The proof</p>
      <div class="proof">
        <div class="proof-row"><span class="who">Line ${lineNo - 1}</span><span class="eq">${eqHtml(showEq(parseEq(a.lines[a.firstWrong - 1]!, u)), u)}</span></div>
        <div class="proof-row" data-match><span class="who">That belief gives</span><span class="eq">${eqHtml(showEq(match.produced), u)}</span></div>
        <div class="proof-row"><span class="who">Your line ${lineNo}</span><span class="eq">${eqHtml(showEq(parseEq(a.lines[a.firstWrong]!, u)), u)}</span></div>
      </div>
      <p class="proof-note">${extra}</p>
      ${revealHtml(a, u)}
    </div>
    <div class="a-block">
      <p class="label">The idea to keep</p>
      <p class="belief">${esc(concept.idea)}</p>
      <div class="contrast">
        <div class="yes">${ICON_YES}<span>${eqHtml(concept.contrast[0], "x")}</span></div>
        <div class="no">${ICON_NO}<span>${eqHtml(concept.contrast[1], "x")}</span></div>
      </div>
    </div>
    ${
      r.practice.length
        ? `<div class="a-block">
      <p class="label">Try two more</p>
      <ul class="practice">${r.practice
        .map((p) => `<li><span>${eqHtml(p.problem, "x")}</span><button class="btn" type="button" data-problem="${esc(p.problem)}">Work it here</button></li>`)
        .join("")}</ul>
    </div>`
        : ""
    }`;
  body.querySelectorAll<HTMLButtonElement>("[data-problem]").forEach((b) =>
    b.addEventListener("click", () => {
      exampleSelect.value = "";
      sourceNote.textContent = "Practice problem. Misstep checks each line as you go.";
      setLines([b.dataset.problem!.replace(/\u2212/g, "-"), ""]);
      rows[1]!.input.focus();
      document.querySelector("#working-title")?.scrollIntoView({ block: "start" });
    }),
  );
  say(`Line ${lineNo} changed the answer. It seems to assume: ${rule.belief ?? rule.name}`);
}

// ---------- evidence ----------

function renderEvidence() {
  const s = evalResults.summary;
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const tiles: { value: string; label: string; bar?: [number, number?] }[] = [
    { value: pct(s.uniqueFromSteps), label: `of lines point to one belief when the steps are read, against ${pct(s.uniqueFromAnswer)} from the final answer alone`, bar: [s.uniqueFromSteps, s.uniqueFromAnswer] },
    { value: pct(s.probes["slip 0.1"].accuracyAll), label: "name the right belief after at most three check questions, when one answer in ten is careless", bar: [s.probes["slip 0.1"].accuracyAll] },
    { value: pct(s.slips.recognisedAsSlip), label: `of arithmetic slips are told apart from beliefs; ${pct(s.slips.wronglyBlamedOnRule)} are wrongly put down to a belief`, bar: [s.slips.recognisedAsSlip] },
    { value: String(MAL.length), label: "beliefs, each a runnable rule tied to published error research" },
  ];
  const ev = document.querySelector("#evidence") as HTMLDListElement;
  ev.innerHTML = tiles
    .map(
      (t) => `<div><dt>${esc(t.label)}</dt><dd>${esc(t.value)}</dd>${
        t.bar
          ? `<span class="bar" aria-hidden="true"><i style="width:${(t.bar[0] * 100).toFixed(1)}%"></i></span>${
              t.bar[1] !== undefined ? `<span class="bar" aria-hidden="true"><i class="vs" style="width:${(t.bar[1] * 100).toFixed(1)}%"></i></span>` : ""
            }`
          : ""
      }</div>`,
    )
    .join("");
}

// ---------- start ----------

renderEvidence();
const first = EXAMPLES[0]!;
exampleSelect.value = first.id;
sourceNote.textContent = first.source;
setLines(first.lines);
