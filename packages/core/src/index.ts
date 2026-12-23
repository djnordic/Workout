// @mig/core — the deterministic logic that used to live inside the coach prompt.
// Computed once here; every dashboard and AI client reads the same number.

export { normalizeName, est1rm, toLb, guessMuscles } from "./exercises.ts";

// Training load (fitness/fatigue/form) and weekly volume live here too, added in
// phase 3 when the dashboards need them. Keeping them in one package means the
// API, the web app and the MCP server never re-derive a number a different way.
