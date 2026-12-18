---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface: Misstep tool (index.html)

Scope: the single working screen (type working, see the thread, read the diagnosis, answer a probe, practise) plus a short "How it works / evidence" section below it for judges.
Mode: operate. Audience: students 12–18 on phone or laptop; teachers projecting; ConstructEd judges in split screen.
Job: find where and why the working went wrong, without blame, then fix the belief.
Proof on screen: the line the mis-rule produces, shown next to the student's line; honest evaluation numbers labelled simulated.
Constraints: PRODUCT.md; WCAG 2.2 AA; all DESIGN.md §4/§4b sizes; no generated images; nothing leaves the browser.
Decision: run unattended per the user's standing rule (hackathon: decide and report); decision page not opened because the user asked that no window be brought to the front (18 Dec).

## Direction contract

THESIS: Working is analysed the way a match analyst breaks down a replay: every line is a frame, the answer each frame is true for runs down the margin as one drawn thread, and the analyst's pen circles the exact frame where the play changed, then shows what would have happened. It refuses the category default of a chat tutor with a mascot, and the red-pen worksheet.

OWN-WORLD: Analysis-studio shell in deep pitch-night blue (header rail and diagnosis panel), a light working canvas, telestrator yellow used ONLY where the answer changed (thread break, pen circle, the produced line's highlight), white/graphite for everything else. Condensed broadcast numerals (tabular) for every value in the margin and scores; a highly legible humanist sans for words; the unknown letter always set in a mathematical italic. Square-ish 6px radii, hairline rules, no glass, no gradients.

STORY: The student pastes or types their lines; values appear beside each line as they type; the thread runs unbroken until the misstep, where it jumps and turns yellow; the panel says what that step seems to assume, shows the line the assumption produces next to theirs, and, if two beliefs fit, asks one question first. They finish with the idea and two problems checked line by line.

FIRST VIEWPORT: Top rail: wordmark + "How it works" link + "Try a worked example" select. Left (or top on phone): the working editor, numbered lines, each with its margin value; the thread drawn in the margin. Right (or below): the analysis panel, empty state inviting a first line. Primary action = the editor itself (live). Change recorded after the finish review: no separate "Analyse" button; each line is analysed when it is finished (Enter, leaving the field, or a 1.2 s pause, per Shute 2008 on feedback without intrusion), and a polite live region (#announce) reads every new result to screen-reader users, so the button would only duplicate it. A real sample working preloaded and labelled "Example working".

FORM: grounded candidate 3 of 7 (broadcast match-analysis graphics / telestrator), seed:7b9f75bfc468f496. Raises from declined challengers: (variable-font-specimen) one input drives the whole surface live, every value re-evaluates on each keystroke; (saville-catalog) nothing labelled twice; (orienteering-map) the yellow is reserved for the active misstep only, like the course purple; (centre-rail) the thread is drawn by an SVG layer reading the real line boxes, re-solving on resize and zoom; (monochrome-marketing) every diagnosis paired with its proof line; (boarding-pass) an edited value morphs in place and stays marked until seen, rows never reflow.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
