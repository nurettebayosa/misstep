// Prerequisite map. Each mis-rule points at one concept; each concept lists what it rests on.
export interface Concept {
  id: string;
  name: string;
  /** One sentence, no blame, that states the idea. */
  idea: string;
  /** A tiny contrast the student can check by hand. */
  contrast: [string, string];
  needs: string[];
}

export const CONCEPTS: Record<string, Concept> = {
  balance: {
    id: "balance",
    name: "An equation is a balance",
    idea: "Whatever you do to one side, you do to the whole of the other side, every term included.",
    contrast: ["2x + 4 = 10  →  2x = 10 - 4", "2x + 4 = 10  →  2x = 10"],
    needs: [],
  },
  "inverse-ops": {
    id: "inverse-ops",
    name: "Undo with the opposite operation",
    idea: "Adding is undone by subtracting, and multiplying is undone by dividing (and the other way round).",
    contrast: ["x/3 = 6  →  x = 6 × 3", "x/3 = 6  →  x = 6 ÷ 3"],
    needs: ["balance"],
  },
  coefficient: {
    id: "coefficient",
    name: "3x means 3 times x",
    idea: "The number written in front of x multiplies it, so to free x you divide by that number.",
    contrast: ["3x = 12  →  x = 12 ÷ 3", "3x = 12  →  x = 12 - 3"],
    needs: [],
  },
  "division-order": {
    id: "division-order",
    name: "Which number is divided by which",
    idea: "a/b means a shared into b parts; in 3x = 12 the 12 is shared by 3, so x = 12/3.",
    contrast: ["3x = 12  →  x = 12/3", "3x = 12  →  x = 3/12"],
    needs: ["coefficient", "inverse-ops"],
  },
  negatives: {
    id: "negatives",
    name: "Working with minus signs",
    idea: "A minus in front of brackets changes the sign of every term inside, and a minus sign belongs to the number after it.",
    contrast: ["-(x - 4)  =  -x + 4", "-(x - 4)  =  -x - 4"],
    needs: [],
  },
  distributive: {
    id: "distributive",
    name: "The number outside brackets multiplies every term inside",
    idea: "3(x + 2) is three lots of (x + 2), which is 3x + 6.",
    contrast: ["3(x + 2)  =  3x + 6", "3(x + 2)  =  3x + 2"],
    needs: ["coefficient"],
  },
  "like-terms": {
    id: "like-terms",
    name: "Only like terms combine",
    idea: "x-terms combine with x-terms and numbers with numbers; 2x + 3 cannot be squeezed into one term.",
    contrast: ["2x + 3x  =  5x", "2x + 3  =  5x"],
    needs: ["coefficient"],
  },
  "subtraction-order": {
    id: "subtraction-order",
    name: "Order matters in subtraction",
    idea: "12 - 5 and 5 - 12 are different numbers, so a term keeps its place and its sign.",
    contrast: ["x + 5 = 12  →  x = 12 - 5", "x + 5 = 12  →  x = 5 - 12"],
    needs: ["negatives"],
  },
};

/** The concept and the chain of ideas it rests on, nearest first. */
export function chain(conceptId: string): Concept[] {
  const out: Concept[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id) || !CONCEPTS[id]) return;
    seen.add(id);
    out.push(CONCEPTS[id]!);
    for (const n of CONCEPTS[id]!.needs) visit(n);
  };
  visit(conceptId);
  return out;
}
