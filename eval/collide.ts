import { MAL } from "../src/rules";
import { diagnose } from "../src/diagnose";
import { parseEq } from "../src/parse";
const cases: [string,string][] = [["x/3 + 2 = 5","x + 2 = 15"],["x/4 = 3","x = 3/4"],["-2x = 8","x = 4"],["10 - (x - 4) = 3","10 - x - 4 = 3"],["3x - 7 = 8","7 - 3x = 8"],["4x - 3 = 2x + 9","2x = 9 - 3"]];
for (const [a,b] of cases) {
  const d = diagnose(parseEq(a), parseEq(b));
  console.log(a, "->", b);
  for (const m of d.matches) console.log("   ", m.strength, m.extraSteps, m.rule.id);
}
