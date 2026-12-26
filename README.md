# Misstep

**Type your working for a linear equation. Misstep finds the first line that changes the answer, shows the belief that turns the line before it into that line, and asks one short question when two beliefs fit.**

Everything runs in the browser: no account, no server, no AI model. Nothing a student types leaves the page.

**Try it:** https://misstep-nine.vercel.app · **Devpost:** https://devpost.com/software/misstep-r8t50p (ConstructEd 2026) · **Video (1:49):** https://youtu.be/jW_o450Ul5I

![The answer thread jumps at line 3; two beliefs could produce that line, so Misstep asks one question first](docs/thread-and-question.png)

## For judges: where each criterion lives

| Criterion | Where to look |
|---|---|
| Clarity and Significance of Educational Problem (30%) | [Why](#why): the same wrong answer from two different beliefs, and why these errors persist (Booth et al., 2014) |
| Creativity and Originality (25%) | [How it works](#how-it-works), steps 2 and 4: each belief is code that is replayed on the line before, and the follow-up question is chosen to separate the beliefs that still fit |
| Quality of Solution or Prototype (25%) | The live site, 81 tests (`npm run test`), exact fractions, and everything running in the browser with no server |
| Depth of Evaluation and Planning (20%) | [Evidence, and what it does not show](#evidence-and-what-it-does-not-show) (simulated and external checks, with their limits) and [What comes next](#what-comes-next) |

**Try it in one minute:** open https://misstep-nine.vercel.app, pick **Two beliefs fit** in the example menu at the top (it opens on “Moving a term”), answer the check question right or wrong, and read the belief it names: the result shows your answer, what that belief predicts, what the other belief would have given, and the line that proves it. Then choose **A slip, not a belief** to see an arithmetic slip kept apart from a belief.

## Why

A wrong answer says nothing about *why*. Two students who both write `x = 13/3` for `3(x + 2) = 15` may hold different beliefs: one multiplied only the first term in the brackets, the other took the 2 away from 15 before dealing with the 3. "Wrong, try again" helps neither, and re-teaching the whole topic wastes time for both. Negative-sign and balance errors are the most persistent errors in Algebra I (Booth et al., 2014), and they hide behind final answers.

## How it works

1. **Every line is solved exactly** (fractions stay fractions, `BigInt` rationals). The first line whose value differs from the line above is where the working changed.
2. **28 beliefs are replayed as code** on the previous line. Each belief is a runnable mis-rule (`src/rules.ts`), grouped by the error categories of Booth, Barbieri, Eyer & Paré-Blagoev (2014) and tagged with its ID in the Eedi Misconceptions Graph v1.0. A belief counts only if running it on the previous line gives the student's line, allowing one ordinary step before or after.
3. **Arithmetic slips are told apart from beliefs**: one number off by one or two, or one digit changed, with nothing else different.
4. **When several beliefs fit, it asks before telling.** Misstep searches ten problem families for the question on which the remaining beliefs predict different answers (expected information gain, with a 10% chance of a careless answer) and updates its belief after the student answers. It stops when one belief reaches 85% or after three questions.
5. The result names the belief in plain words, shows the line it produces next to the student's line as proof, states the idea to keep, and offers two problems on which that belief would give a different answer.

## Evidence, and what it does not show

`npm run eval` (set `PER_RULE=200`) simulates students from the 28 rules: 5,543 lines.

| Measure | Result |
|---|---|
| Lines that point to exactly one belief when the steps are read | 92.0% |
| The same, from the final answer alone | 65.9% |
| Right belief after at most three check questions (no careless answers / 10% / 20%) | 100% / 99.1% / 98.3% |
| Arithmetic slips recognised as slips / wrongly put down to a belief | 96.3% / 5.0% |

These students are generated from the same rules the engine knows, so the numbers show that the evidence can separate the beliefs. They are not a classroom accuracy figure.

**External check** (`eval/external.ts`): 10 worked solutions transcribed in Otero, Druga & Lan (2024, MIT licence) from the research literature could be read as linear equations.

- First run, blind (the rules were committed in `e97fe6f` before the dataset was downloaded): both correct solutions were recognised as correct, all 8 wrong lines were found, and the right belief was named for 2 of 8 (one more partly). One was wrongly called a slip. Saved as `eval/out/external_v1_before_fixes.json`.
- After adding the beliefs it missed: 7 of 8. This second number was tuned on the same 10 examples and is not a held-out result. `m - 3 = 4m → m = 3m` is still unexplained.

![After the answer: the belief in plain words, its Eedi ID, the line that belief produces next to the student's line, and two targeted problems](docs/belief-with-proof.png)

## Scope

Linear equations in one unknown (any single letter), rational numbers, brackets and simple fractions. Squares, two unknowns and inequalities are reported as not checked. A belief nobody has written down will not be recognised; Misstep says so instead of guessing.

## What comes next

1. **Classroom pilot.** 30–60 students solve eight linear equations; two teachers label the belief behind each first wrong line on their own. Measure how often Misstep agrees with the teachers compared with how often the teachers agree with each other, and whether students who do the two targeted problems avoid the same belief on a check one week later.
2. **Teacher view.** The same engine on a whole class's working gives a count per belief ("9 students moved a term without changing its sign"), so a teacher re-teaches one idea instead of re-marking 30 papers.
3. **Open catalogue.** Each belief is one small function with a source and a test, so teachers and researchers can add new ones.
4. **More inputs and topics:** photos of handwritten working through the same deterministic check, then inequalities and simultaneous equations, and an Indonesian interface.

<img src="docs/phone.png" alt="On a phone: an ambiguous line that triggers a question, and an arithmetic slip told apart from a belief" width="720">

## Run it

```bash
npm install
npm run test        # 81 tests
npx vite            # dev server
npx vite build      # static site in dist/
npm run eval        # identifiability evaluation (PER_RULE=200 for the full run)
npx tsx eval/external.ts
```

## Code map

- `src/q.ts` exact rationals · `src/parse.ts` parser (any single letter, `1/2n`) · `src/linear.ts` solution sets
- `src/rules.ts` 5 ordinary steps and 28 mis-rules · `src/diagnose.ts` first wrong line, matching, slips
- `src/solvepath.ts` · `src/probe.ts` question choice and belief update · `src/concepts.ts` prerequisite map
- `src/session.ts` the whole flow as pure functions · `src/ui/` the page (vanilla TypeScript, no framework)

## Sources

- Booth, J. L., Barbieri, C., Eyer, F., & Paré-Blagoev, E. J. (2014). Persistent and pernicious errors in algebraic problem solving. *Journal of Problem Solving, 7*(1). https://doi.org/10.7771/1932-6246.1161
- Payne, S. J., & Squibb, H. R. (1990). Algebra mal-rules and cognitive accounts of error. *Cognitive Science, 14*(3), 445–481. https://doi.org/10.1207/s15516709cog1403_4
- Sleeman, D. (1984). An attempt to understand students' understanding of basic algebra. *Cognitive Science, 8*(4), 387–412. https://doi.org/10.1207/s15516709cog0804_4
- Brown, J. S., & Burton, R. R. (1978). Diagnostic models for procedural bugs in basic mathematical skills. *Cognitive Science, 2*(2), 155–192. https://doi.org/10.1207/s15516709cog0202_4
- Otero, N., Druga, S., & Lan, A. (2024). A benchmark for math misconceptions: Bridging gaps in middle school algebra with AI-supported instruction. arXiv:2412.03765. Data: https://huggingface.co/datasets/nanote/algebra_misconceptions (MIT)
- Eedi Misconceptions Graph v1.0 by Eedi, CC BY 4.0. https://huggingface.co/datasets/Eedi/Eedi-Misconceptions-Graph
- The idea of asking a separating question is discussed in theory in "Probe Before You Preach" (arXiv:2611.14557), which reports no diagnostic results; Misstep is a working, measured implementation.

Fonts and other assets: see `ASSETS.md`. Built with AI coding assistance (Claude Code); every number above comes from scripts in this repository.

## Licence

MIT, see `LICENSE`. Third-party data keeps its own licence (`eval/data/otero2024_LICENSE.txt`; Eedi IDs CC BY 4.0).
