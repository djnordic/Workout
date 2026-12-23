// Canonical exercise naming. Collapses the many ways one movement is written
// across Ladder, IBEX and the current app into one normalized key, so a lift
// chart can span every source. Shared by the importers and the live app.

const ABBREV = [
  [/\bdb\b/g, "dumbbell"],
  [/\bbb\b/g, "barbell"],
  [/\bkb\b/g, "kettlebell"],
  [/\brdl\b/g, "romanian deadlift"],
  [/\bohp\b/g, "overhead press"],
  [/\bsa\b/g, "single arm"],
];

// Words that describe the same movement and should not split it into two.
const NOISE = /\b(the|a|an|with|and|to|of)\b/g;

export function normalizeName(raw) {
  let n = (raw || "").toLowerCase().trim();
  for (const [re, sub] of ABBREV) n = n.replace(re, sub);
  n = n.replace(/[-_/]+/g, " ").replace(/[^a-z0-9 ]/g, " ");
  n = n.replace(NOISE, " ").replace(/\s+/g, " ").trim();
  // sort the words so "db incline bench" == "incline bench db"
  return n.split(" ").filter(Boolean).sort().join(" ");
}

// Epley estimated one-rep max, the standard formula, in the same unit as weight.
export function est1rm(weight, reps) {
  if (!weight || !reps) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

const KG_TO_LB = 2.2046226218;
export function toLb(value, unit) {
  if (value == null) return null;
  const u = (unit || "").toLowerCase();
  if (u.startsWith("k")) return Math.round(value * KG_TO_LB * 10) / 10;
  return value;
}

// A light muscle-group guess from the movement name. Deliberately conservative:
// what it can't tell, it leaves blank rather than guessing wrong.
export function guessMuscles(name) {
  const n = name.toLowerCase();
  const m = [];
  if (/bench|chest|fly|push ?up|dip/.test(n)) m.push("chest");
  if (/row|pulldown|pull ?up|chin|lat/.test(n)) m.push("back");
  if (/squat|lunge|leg|step up|split/.test(n)) m.push("quads");
  if (/deadlift|rdl|hip|glute|hinge/.test(n)) m.push("posterior");
  if (/press|shoulder|delt|raise|arnold/.test(n)) m.push("shoulders");
  if (/curl|bicep/.test(n)) m.push("biceps");
  if (/tricep|pushdown|extension|skull/.test(n)) m.push("triceps");
  if (/plank|ab|core|hollow|russian|dead bug|carry/.test(n)) m.push("core");
  return m;
}
