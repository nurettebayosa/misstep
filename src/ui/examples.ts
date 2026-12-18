export interface Example {
  id: string;
  label: string;
  /** Where the working comes from, shown under the editor. */
  source: string;
  lines: string[];
}

export const EXAMPLES: Example[] = [
  {
    id: "move",
    label: "Moving a term",
    source: "Example working written for this demo.",
    lines: ["5x + 3 = 2x + 12", "3x + 3 = 12", "3x = 12 + 3", "x = 5"],
  },
  {
    id: "brackets",
    label: "Two beliefs fit",
    source: "Example working written for this demo. Two different beliefs produce line 2, so Misstep asks one question.",
    lines: ["3(x + 2) = 15", "3x = 13", "x = 13/3"],
  },
  {
    id: "perrenet",
    label: "From the research: t - 24 = 23t",
    source: "Student working reported by Perrenet & Wolters (1994), via Otero, Druga & Lan (2024).",
    lines: ["t - 24 = 23t", "-24 = 24t", "-1 = t"],
  },
  {
    id: "linchevski",
    label: "From the research: 13n + 196 = 391",
    source: "Student working reported by Linchevski & Herscovics (1996), via Otero, Druga & Lan (2024).",
    lines: ["13n + 196 = 391", "13n = 196 - 391", "13n = -195", "n = -15"],
  },
  {
    id: "fraction",
    label: "Clearing a fraction",
    source: "Example working written for this demo.",
    lines: ["x/3 + 2 = 5", "x + 2 = 15", "x = 13"],
  },
  {
    id: "slip",
    label: "A slip, not a belief",
    source: "Example working written for this demo.",
    lines: ["2x + 7 = 15", "2x = 9", "x = 9/2"],
  },
  {
    id: "correct",
    label: "Working that holds",
    source: "Example working written for this demo.",
    lines: ["2(x - 1) = 8", "2x - 2 = 8", "2x = 10", "x = 5"],
  },
];
