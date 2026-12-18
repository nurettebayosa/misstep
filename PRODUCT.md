# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
delegated: Vite + vanilla TypeScript, static build hosted on Vercel. The engine is plain TypeScript with no runtime dependencies, so a framework adds nothing; static hosting keeps it free and keeps every student's work on their own device.

## Users
(Inferred from the brief.) Students aged roughly 12–18 working on linear equations, alone, after getting a wrong answer on homework or practice. Their job: find out *where* and *why* their working went wrong without being told they are bad at maths. Secondary: teachers who want the reason behind a class's wrong answers; hackathon judges (ConstructEd 2026) evaluating an edtech prototype.

## Product Purpose
Misstep reads a student's line-by-line working for a linear equation, finds the first line where the answer changes, names the exact mis-rule that turns the previous line into that line (with the line it produces as proof), and when several mis-rules fit, asks one short question built so each candidate predicts a different answer. Success: the student understands the belief behind the mistake and solves two targeted problems correctly.

## Positioning
Diagnosis is executable, not guessed: 28 mis-rules drawn from published error research (Booth et al., 2014) and mapped to the Eedi Misconceptions Graph are run as code on the student's own lines. Arithmetic slips are told apart from beliefs. When the evidence is ambiguous it asks a separating question instead of guessing. No LLM, no account, nothing leaves the browser.

## Operating Context
Used on a phone or laptop next to a paper exercise book or a homework sheet; the student types the lines they wrote. Teachers may project it in class. Judges open it on a laptop, often in a split screen next to the Devpost page.

## Use scene and theme
(Inferred.) Students often practise on a phone in the evening, at home, in low light; teachers project in daylit classrooms; judges use laptops by day. So both schemes ship: light by default, dark when the device asks for it. In dark mode the working sheet stays lighter than the dark analysis studio, keeping the same structure.

## Capabilities and Constraints
- Linear equations in one unknown (any single letter), rational numbers, brackets, simple fractions. Anything else is reported as not supported yet, honestly.
- Engine: src/session.ts (analyze → startProbing → needsProbe/nextProbe/answerProbe → result), 78 tests.
- English-first interface (hackathon rule); no personal data collected.

## Evidence on Hand
- Simulated identifiability evaluation: eval/out/full_run.txt (5,543 cases). Always labelled as simulated.
- External check on 10 literature worked solutions (Otero, Druga & Lan, 2024, MIT): eval/out/external_v1_before_fixes.json (blind) and external.json (post-hoc).
- No testimonials, classroom studies or user counts exist. Do not invent any.

## Product Principles
1. On the student's side: describe the belief, never grade the person.
2. Show the proof: every diagnosis carries the line the mis-rule produces.
3. Ask before telling when the evidence is ambiguous.
4. Honest scope: say what is not checked.
5. Private by construction: the work never leaves the device.

## Accessibility & Inclusion
WCAG 2.2 AA. Readers include younger students and students with dyslexia or low vision: high legibility type, state never shown by colour alone, keyboard-only use, reduced motion respected.
