// External check on worked solutions transcribed from the literature (Otero, Druga & Lan, 2024; MIT licence).
// Rules were committed (e97fe6f) before this dataset was downloaded.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parseEq, unknownOf } from "../src/parse";
import { checkWork, leading } from "../src/diagnose";
import { showEq } from "../src/ast";

type Item = Record<string, string | number>;
const data: Item[] = JSON.parse(readFileSync("eval/data/otero2024_algebra_misconceptions.json", "utf8"));
const out: unknown[] = [];
let usable = 0;
for (const it of data) {
  const q = String(it["Question"]);
  const wrong = String(it["Incorrect Answer"]);
  const m = /solve(?: for \w)?:?\s*\n?([^\n]*=[^\n]*)/i.exec(q) ?? /^\s*([^\n]*=[^\n]*)\s*$/.exec(q);
  if (!m) continue;
  const problem = m[1]!.replace(/\s*(and )?check.*$/i, "").trim();
  const raw = wrong.split("\n").map((l) => l.trim()).filter(Boolean);
  const lines: string[] = [];
  for (const l of raw) {
    if (/check/i.test(l)) break;
    lines.push(l.replace(/^[a-z]+\s*:\s*/i, ""));
  }
  const work = [problem, ...lines.filter((l) => l.replace(/\s/g, "") !== problem.replace(/\s/g, ""))];
  let parsed;
  try {
    const u = unknownOf(problem);
    parsed = work.map((l) => parseEq(l, u));
  } catch (e) {
    out.push({ id: it["Misconception ID"], ex: it["Example Number"], problem, work, skipped: String((e as Error).message) });
    continue;
  }
  usable++;
  const w = checkWork(parsed);
  const lead = w.diagnosis ? leading(w.diagnosis) : [];
  out.push({
    id: it["Misconception ID"],
    ex: it["Example Number"],
    label: it["Misconception"],
    source: it["Source"],
    problem,
    work,
    firstWrong: w.firstWrong,
    wrongLine: w.firstWrong > 0 ? `${showEq(parsed[w.firstWrong - 1]!)}  →  ${showEq(parsed[w.firstWrong]!)}` : null,
    diagnosis: lead.map((m) => `${m.rule.id} (${m.strength}, +${m.extraSteps})`),
    slip: w.diagnosis?.slip ? showEq(w.diagnosis.slip.intended) : null,
  });
}
mkdirSync("eval/out", { recursive: true });
writeFileSync("eval/out/external.json", JSON.stringify(out, null, 2));
console.log("usable", usable, "of", out.length, "equation items");
for (const o of out as Record<string, unknown>[]) console.log(JSON.stringify(o));
