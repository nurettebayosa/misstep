---
name: Misstep
description: Finds the line where a student's working changed the answer, and the belief behind it.
colors:
  shell: "#0f1e33"
  shell-raised: "#17304f"
  shell-rule: "#2a4364"
  shell-edge: "#3a5476"
  shell-control-edge: "#4d6a8f"
  on-shell: "#f2f5f9"
  on-shell-muted: "#a9b8cc"
  shell-focus: "#8db4ff"
  canvas: "#f4f6f8"
  surface: "#ffffff"
  field: "#f7f9fb"
  ink: "#14202e"
  ink-muted: "#556273"
  rule: "#d5dce4"
  field-edge: "#7d8b9c"
  thread: "#556273"
  telestrator-yellow: "#ffd23f"
  pen-wash: "#fff3c4"
  pen-ink: "#7a5a00"
  on-pen: "#14202e"
  focus: "#1d5fd1"
  select: "#cfe0ff"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible Next, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(34px, 4vw, 52px)"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Atkinson Hyperlegible Next, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(32px, 3.6vw, 46px)"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Atkinson Hyperlegible Next, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(26px, 2.4vw, 30px)"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  working:
    fontFamily: "Atkinson Hyperlegible Next, Segoe UI, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Atkinson Hyperlegible Next, Segoe UI, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Atkinson Hyperlegible Next, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  numeral:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  numeral-score:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  label:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "0.02em"
  unknown:
    fontFamily: "STIX Two Text, Cambria Math, Times New Roman, serif"
    fontSize: "1.08em"
    fontWeight: 400
    letterSpacing: "0.01em"
rounded:
  radius: "6px"
  chip: "3px"
  track: "2px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
  s7: "48px"
  s8: "64px"
  row: "52px"
  margin-col: "140px"
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.radius}"
    padding: "0 16px"
    height: "44px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.radius}"
    padding: "0 16px"
    height: "44px"
  button-pen:
    backgroundColor: "{colors.on-shell}"
    textColor: "{colors.on-pen}"
    rounded: "{rounded.radius}"
    padding: "0 16px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.on-shell}"
    rounded: "{rounded.radius}"
    padding: "0 16px"
    height: "44px"
  sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.radius}"
    padding: "8px 0"
  line-input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.working}"
    rounded: "{rounded.radius}"
    padding: "8px 12px"
    height: "44px"
  line-input-changed:
    backgroundColor: "{colors.pen-wash}"
    textColor: "{colors.ink}"
  value-chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.numeral}"
    rounded: "{rounded.chip}"
    padding: "0 4px"
  value-chip-changed:
    backgroundColor: "{colors.telestrator-yellow}"
    textColor: "{colors.on-pen}"
  analysis-panel:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.on-shell}"
    rounded: "{rounded.radius}"
    padding: "clamp(24px, 3vw, 32px)"
  proof-row:
    backgroundColor: "{colors.shell-raised}"
    textColor: "{colors.on-shell}"
    rounded: "{rounded.radius}"
    padding: "12px 16px"
  example-select:
    backgroundColor: "{colors.shell-raised}"
    textColor: "{colors.on-shell}"
    rounded: "{rounded.radius}"
    padding: "0 36px 0 12px"
    height: "44px"
  probe-input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.on-pen}"
    typography: "{typography.working}"
    rounded: "{rounded.radius}"
    padding: "0 12px"
    height: "44px"
---

# Design System: Misstep

## Overview

**Creative North Star: "The Replay Desk"**

Misstep treats a student's working the way a match analyst treats a replay. Each line is a frame on a light working sheet; the value that makes each frame true sits in a margin column, and those values are joined by one drawn thread. Where the answer changes, the thread jumps a lane and turns telestrator yellow, and an analyst's pen loop circles the written line. Beside the sheet, a deep pitch-night studio panel gives the diagnosis and puts the proof line next to the student's own.

The system is a two-material world: a dark broadcast shell (the rail and the analysis panel) and a light paper-like sheet, with white and graphite doing all ordinary work. One accent is reserved for one event. Type is split by job: a highly legible humanist sans for words, condensed broadcast numerals for every value and score, and a mathematical italic for the unknown letter wherever it appears. It refuses the chat tutor with a mascot and the red-pen worksheet: no red, no blame marks, no glass, no gradients, no shadows.

Dark mode keeps the same structure. The shell goes near-black, the sheet becomes a lighter navy so it still reads as the lighter layer, and the yellow stays the same.

**Key Characteristics:**
- One accent, used only where the answer changed.
- The thread and pen loop are the signature; they are drawn from real line boxes, not decoration.
- Every number in condensed tabular numerals; every unknown in STIX italic.
- Flat: hairline rules and tonal layers, no shadows.
- 6px corners throughout, 44px minimum targets.

## Colors

A cool navy-and-graphite broadcast palette with a single telestrator yellow.

### Primary
- **Telestrator Yellow** (#ffd23f): the thread's jump segment, the changed knot, the pen loop, the changed value chip, the outline on the proof row that reproduces the student's line, and the break stroke and pen ring in the wordmark. Nothing else.
- **Pen Wash** (#fff3c4; dark #4d4012): the background of the changed line's input, so the circled line reads as highlighted even where the yellow stroke is faint on white.

### Neutral
- **Pitch-Night Shell** (#0f1e33; dark #060d19): the sticky rail and the analysis panel.
- **Shell Raised** (#17304f; dark #122239): proof rows, practice rows, the probe question tile, the example select.
- **Shell Rule** (#2a4364) and **Shell Edge** (#3a5476), **Shell Control Edge** (#4d6a8f): dividers between panel blocks, the select border, ghost-button borders.
- **On-Shell** (#f2f5f9) and **On-Shell Muted** (#a9b8cc): text on the shell; muted is for labels, sub-lines and metadata.
- **Canvas** (#f4f6f8; dark #13213a): page ground.
- **Surface** (#ffffff; dark #1c2e4a): the working sheet and the method section.
- **Ink** (#14202e; dark #e8eef5) and **Ink Muted** (#556273; dark #a7b6c9): text on canvas and sheet.
- **Rule** (#d5dce4; dark #304868): hairlines between lines, sheet border, bar tracks.
- **Field Edge** (#7d8b9c; dark #6f84a0): the default button border.
- **Thread** (#556273; dark #9fb0c4): the unbroken thread, its knots, and dashed runs where the answer changed on a later line.
- **Focus** (#1d5fd1; dark #8db4ff) and **Shell Focus** (#8db4ff): focus rings on light and on shell surfaces.
- **Select** (#cfe0ff): text selection, with On-Pen ink.

Measured contrast: ink on canvas 15.19:1, ink muted on canvas 5.73:1 (6.21:1 on surface), on-shell on shell 15.32:1, yellow on shell 11.60:1, on-shell muted on shell 8.31:1 (6.62:1 on shell raised), on-pen on yellow 11.40:1. Dark: ink on sheet 11.68:1, ink muted on sheet 6.61:1, thread on sheet 6.16:1, yellow on shell 13.47:1.

### Named Rules
**The One Accent Rule.** Telestrator yellow marks only the place where the answer changed (and the wordmark that depicts that break). Buttons, links, headings and states never borrow it; the primary button is white on the shell, not yellow.

**The Ink Beside Yellow Rule.** On light surfaces the yellow never carries meaning alone: the changed chip sets ink on yellow, the changed knot has an ink outline, the circled line sits on Pen Wash, and the yellow jump and pen loop are drawn over a dark casing stroke (`--pen-casing`, 16.46:1 on white) so the mark passes WCAG 1.4.11 on the light sheet. Yellow on white is 1.44:1 and is never used for text.

**The No Red Rule.** Nothing is marked wrong in red. A misstep is a change in the answer, shown in yellow, never a grade.

## Typography

**Text font:** Atkinson Hyperlegible Next (variable 200–800, fallback Segoe UI, system-ui). Chosen for letterform clarity for young and low-vision readers; carries every word.
**Numeral font:** Barlow Condensed 400 and 700 (fallback Arial Narrow), always with tabular figures. Broadcast scoreboard numerals for margin values, scores, line numbers, step counters and block labels.
**Unknown font:** STIX Two Text Italic (fallback Cambria Math). The unknown letter, and only the unknown letter, is set in it, at 1.08em (1.12em in the typeset working, 20px in the margin), with a small right margin so it leans into the next sign.

### Hierarchy
- **Display** (800, clamp(34px, 4vw, 52px), 1.15, -0.02em, max 18ch): the one page heading.
- **Headline** (800, clamp(32px, 3.6vw, 46px), -0.02em): the method section heading.
- **Title** (800, clamp(26px, 2.4vw, 30px), -0.01em): the analysis panel's verdict ("Line 3 changed the answer").
- **Working** (400, 19px; 17px under 560px): equations in the sheet, proof rows, beliefs, practice problems, probe inputs.
- **Body** (400, 17px, 1.5): running text; ledes capped at 52ch, step text at 48ch.
- **Small** (400, 14–15px): sources, meta lines, issue text, footer.
- **Numeral** (Barlow 400, 19px, tabular): margin values; scores and bar values use Barlow 700 (22–32px, line-height 1).
- **Label** (Barlow 700, 16px, 0.02em, sentence case): headings of panel blocks ("The proof", "The idea to keep").

**The Unknown Is Italic Rule.** Every occurrence of the unknown letter, in the sheet, margin, panel and method text, is set in STIX Two Text Italic. Numbers and operators never are.

**The Scoreboard Numeral Rule.** Any value a reader compares (margin values, line numbers, scores, percentages) is Barlow Condensed with tabular figures, so columns never jitter as values update.

## Layout

A two-pane desk (max 1280px, columns 1.1fr / 1fr, gap clamp(24px, 3vw, 48px), padding clamp(24px, 4vw, 48px) by clamp(16px, 3vw, 32px)) that becomes one column at 900px, with the analysis panel below the sheet. The panel is sticky at 88px from the top on wide screens and static below 900px wide or 560px tall. The rail is sticky and becomes static and wraps under 560px.

Each working line is a grid of line number (40px; 28px on phones), field, and margin column (140px; 116px on phones), with a 52px minimum row height. The margin column holds the value and a 28px lane on its left for the thread. Spacing uses a 4/8 scale (4, 8, 12, 16, 24, 32, 48, 64); panel blocks are separated by 24px with a shell-rule hairline, method grids use auto-fit columns of min 280px (steps) and 340px (evidence) with 32px gaps.

## Elevation & Depth

Flat. There are no shadows anywhere. Depth comes from tone: the shell sits darkest, shell-raised tiles sit one step lighter inside it, and on the light side the white sheet sits on the canvas behind a 1px rule. In dark mode the analysis panel gains a 1px rule border so it separates from the navy canvas.

**The Tone Not Shadow Rule.** A layer is lifted by a lighter tone or a hairline, never by a box-shadow.

## Shapes

Square-ish corners: 6px on the sheet, panel, buttons, inputs, select, proof and practice rows, probe tile. Smaller radii only on small marks: 3px on value chips, 2px on bar tracks. Borders are 1px hairlines. The only curves are the drawn ones: round-capped thread strokes (2px run, 3px jump), circular knots (4px radius, 5px for the changed one), and the pen loop, an open hand-drawn Bezier (4px stroke) that overshoots its start like a telestrator mark.

## Components

### The Thread (signature)
The answer as a drawn line. An absolutely positioned SVG over the sheet reads the real line boxes and re-solves on resize and zoom. Lines with the same value join with a straight graphite run; a change of value steps the thread into the other lane. The first change is the Jump (3px yellow) with a yellow knot outlined in ink; any later change is a dashed graphite run ("3 4"). With motion allowed, the jump and loop draw in over 0.7s on the ease-out curve after 0.1s.

### The Pen Loop (signature)
A 4px yellow open loop circling the written text of the line that changed the answer, kept left of the margin so it never covers the thread. Paired with the Pen Wash fill on that input and the yellow value chip.

### Working Line
Transparent input, 19px, 44px tall, with a 1px transparent border that turns Rule on hover and a 2px Focus outline (offset 0) on focus. When not focused, a typeset overlay shows the equation with the italic unknown. Changed state: Pen Wash background.

### Value Chip
Barlow numerals in the margin, white chip, 3px corners. Changed: yellow with ink text. A freshly updated chip settles in (0.5s, from 0.2 opacity and -4px). Unsupported or empty lines show 14px muted text instead.

### Buttons
Calm, outlined, and white on the shell. All 44px tall, 16px horizontal padding, 16px bold, 6px corners, 16px stroke icons; hover darkens the border, active scales to 0.97, disabled drops to 0.5 opacity.
- **Default:** surface fill, Field Edge border, ink text; hover border ink.
- **Quiet:** transparent, muted text; hover adds a Rule border and ink text.
- **Pen (panel primary):** On-Shell fill and border, ink text; hover pure white. Despite the name it is never yellow.
- **Ghost (panel secondary):** transparent, On-Shell text, Shell Control Edge border; hover border On-Shell.

### Analysis Panel
The studio: shell fill, 6px corners, padding clamp(24px, 3vw, 32px), min height 320px. A Title verdict, a muted lead line, then blocks split by shell-rule hairlines, each opened by a Label. Focus rings inside use Shell Focus. States: empty (invites a first line), not-yet-checkable, unbroken thread, slip, belief with proof, probe question, result with the idea and practice.

### Proof Row
Shell-raised tile, 88px "who" column in muted Barlow 15px, equation at 19px. The row whose produced line matches the student's gets a 2px yellow inset outline. Stacks to one column under 560px.

### Probe
A centred 26px bold question on a shell-raised tile, a light field input (9ch, 44px) and a Pen button; errors in bold On-Shell text, never red.

### Example Select and Rail Link
The select is shell-raised with a Shell Edge border and an inline chevron; the rail link is On-Shell text with a muted underline (offset 4px) that brightens on hover.

### Evidence Bars
Bold Barlow value over a 10px Rule track with an ink fill; a "quiet" row uses muted fill and text for the comparison figure.

## Do's and Don'ts

### Do:
- **Do** reserve Telestrator Yellow (#ffd23f) for the jump, the changed knot, the pen loop, the changed chip and the matching proof row.
- **Do** pair yellow with ink on light surfaces: ink text on the chip, ink outline on the knot, Pen Wash (#fff3c4) under the circled line.
- **Do** set every comparable number in Barlow Condensed with tabular figures, and every unknown in STIX Two Text Italic.
- **Do** keep the shell for the rail and the analysis; keep the working on the lighter sheet in both schemes.
- **Do** use the 4/8 spacing scale (--s1 to --s8), 6px corners, and 44px minimum targets.
- **Do** separate layers with tone and 1px rules.
- **Do** put the proof line next to every diagnosis.

### Don't:
- **Don't** use yellow for buttons, links, headings, focus or general emphasis.
- **Don't** use red, crosses in red, or any grading colour for a misstep.
- **Don't** add box-shadows, glass, blur or gradients.
- **Don't** set yellow text on white or canvas (1.44:1).
- **Don't** draw the thread or loop as ornament: they must come from real line positions and real values.
- **Don't** set numbers in the text face or the unknown in upright type.
- **Don't** add eyebrows or kickers above headings; block labels are headings in their own right, in sentence case.
