// One-off migration: load the Make It Great export and the Ladder journal into
// the unified model, normalize exercises, merge duplicate days, and report.
// Run: node migrations/load.mjs <mig-export.json> <ladder-export.json> [ibex-days.json]
// Emits unified.json (sessions, sets, exercises, dailyMetrics, bodyMetrics) + a report.

import fs from "node:fs";
import { normalizeName, est1rm, toLb, guessMuscles } from "./lib.mjs";

const [migPath, ladderPath, ibexPath] = process.argv.slice(2);
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const mig = read(migPath);
const ladder = read(ladderPath);
const ibex = ibexPath && fs.existsSync(ibexPath) ? read(ibexPath) : null;

const report = { sessions: 0, sets: 0, bySource: {}, exercises: 0, merged: 0, skipped: 0 };
const bump = (s) => (report.bySource[s] = (report.bySource[s] || 0) + 1);

// --- canonical exercise registry ------------------------------------------
const exReg = new Map(); // normalizedName -> {id, name, aliases:Set, muscleGroups, perHand}
function canonical(rawName, { perHand = null } = {}) {
  const key = normalizeName(rawName);
  if (!key) return null;
  let e = exReg.get(key);
  if (!e) {
    e = { id: exReg.size + 1, name: rawName.trim(), normalizedName: key,
          aliases: new Set(), muscleGroups: guessMuscles(rawName), perHand: perHand === true };
    exReg.set(key, e);
  }
  if (rawName.trim() !== e.name) e.aliases.add(rawName.trim());
  if (perHand === true) e.perHand = true;
  return e;
}

const sessions = [];
const sets = [];
const dailyMetrics = [];
const bodyMetrics = [];
const dayIndex = new Map(); // "YYYY-MM-DD|type" -> session, for merge/dedupe

function addSession(s) {
  sessions.push(s);
  report.sessions++;
  bump(s.source);
  const k = s.performedAt.slice(0, 10) + "|" + s.type;
  if (!dayIndex.has(k)) dayIndex.set(k, s);
  return s;
}

// --- 1. Make It Great export ----------------------------------------------
const exById = new Map((mig.exercises || []).map((e) => [e.id, e]));
const weById = new Map();
for (const we of mig.workout_exercises || []) weById.set(we.id, we);
const setsByWe = new Map();
for (const st of mig.sets || []) {
  if (!setsByWe.has(st.workout_exercise_id)) setsByWe.set(st.workout_exercise_id, []);
  setsByWe.get(st.workout_exercise_id).push(st);
}
const weByWorkout = new Map();
for (const we of mig.workout_exercises || []) {
  if (!weByWorkout.has(we.workout_id)) weByWorkout.set(we.workout_id, []);
  weByWorkout.get(we.workout_id).push(we);
}

for (const w of mig.workouts || []) {
  if (w.status !== "completed") { report.skipped++; continue; }
  const sess = addSession({
    _migId: w.id,
    performedAt: w.performed_at,
    type: w.workout_type || "other",
    status: "completed",
    title: w.title || null,
    durationMinutes: w.duration_minutes || null,
    source: (w.source || "mig").split("_")[0],  // collapse "peloton_screenshot" -> "peloton"
    notes: w.notes || null,
  });
  for (const we of weByWorkout.get(w.id) || []) {
    const ex = exById.get(we.exercise_id);
    if (!ex) continue;
    const measurement = ex.measurement_type || "strength";
    if (!["strength", "bodyweight", "reps"].includes(measurement)) continue;
    const e = canonical(ex.name);
    if (!e) continue;
    let i = 0;
    for (const st of setsByWe.get(we.id) || []) {
      if (st.weight == null && st.reps == null) continue;
      const wLb = st.weight != null ? st.weight : null; // MIG already stores lb
      sets.push({
        _src: "mig",
        sessionId: sess, exerciseId: e,
        setIndex: i++, setType: st.set_type || "working",
        reps: st.reps ?? null, weightLb: wLb,
        rpe: st.rpe ?? null, isPr: !!st.is_pr,
        est1rmLb: est1rm(wLb, st.reps),
      });
      report.sets++;
    }
  }
}

// body comp + health from MIG
for (const b of mig.body_comp_entries || []) {
  bodyMetrics.push({ measuredAt: b.measured_at, weightLb: b.bodyweight ?? null,
    bodyFatPct: b.body_fat_percent ?? null, leanMassLb: b.lean_mass ?? null,
    source: (b.source || "manual").split("_")[0] });
}
for (const h of mig.health_records || []) {
  if (h.record_type !== "recovery" && h.record_type !== "sleep" && h.record_type !== "cycle") continue;
  const m = h.metrics_json ? (typeof h.metrics_json === "string" ? JSON.parse(h.metrics_json) : h.metrics_json) : {};
  dailyMetrics.push({ metricDate: (h.record_date || "").slice(0, 10), source: h.source || "whoop",
    recoveryPct: m.recovery_score ?? m.recovery ?? null, hrvMs: m.hrv ?? m.hrv_rmssd ?? null,
    restingHeartRate: m.resting_heart_rate ?? m.rhr ?? null, sleepHours: m.sleep_hours ?? null,
    dayStrain: m.strain ?? m.day_strain ?? null, recordType: h.record_type });
}

// --- 2. Ladder journal -----------------------------------------------------
// group entries into sessions by workoutSessionID
const ladderSessions = new Map();
for (const e of ladder.entries || []) {
  const sid = e.workoutSessionID;
  if (!ladderSessions.has(sid)) ladderSessions.set(sid, []);
  ladderSessions.get(sid).push(e);
}
const migLiftingDays = new Set(
  sessions.filter((s) => ["lifting", "hybrid"].includes(s.type)).map((s) => s.performedAt.slice(0, 10))
);
for (const [sid, entries] of ladderSessions) {
  entries.sort((a, b) => (a.entryOrd || 0) - (b.entryOrd || 0));
  const day = (entries[0].entryDTStr || entries[0].createdTSStr || "").slice(0, 10);
  if (migLiftingDays.has(day)) { report.merged++; } // already have this day from MIG; still add sets below under a merged session
  const sess = addSession({
    _ladderSid: sid,
    performedAt: (entries[0].entryDTStr || entries[0].createdTSStr).replace(" ", "T"),
    type: "lifting", status: "completed",
    title: null, source: "ladder",
    mergedFrom: migLiftingDays.has(day) ? ["mig:" + day] : null,
  });
  let i = 0;
  for (const en of entries) {
    const perHand = /dumbbell|single arm|\bdb\b/i.test(en.movementName);
    const e = canonical(en.movementName, { perHand });
    if (!e) continue;
    const wLb = toLb(en.massVal, en.massUnit);
    if (wLb == null && en.numReps == null && en.timeS == null) continue;
    sets.push({
      _src: "ladder",
      sessionId: sess, exerciseId: e,
      setIndex: i++, setType: en.intensity === "AMRAP" ? "amrap" : "working",
      reps: en.numReps ?? null, weightLb: wLb,
      weightSource: en.massUnit === "KILOGRAM" ? "kg" : null,
      intensityPct: en.intensity && en.intensity[0] === "P" ? parseInt(en.intensity.slice(1)) : null,
      durationSeconds: en.timeS ?? null,
      est1rmLb: est1rm(wLb, en.numReps) ?? (en.massOneRepMax ? toLb(en.massOneRepMax, en.massUnit) : null),
    });
    report.sets++;
  }
}

// --- 3. IBEX completed days (calendar only; sets pending) -------------------
if (ibex && ibex.completed_days) {
  for (const [month, days] of Object.entries(ibex.completed_days)) {
    for (const d of days) {
      const day = `${month}-${String(d).padStart(2, "0")}`;
      addSession({ performedAt: day + "T12:00:00", type: "other", status: "completed",
        source: "ibex", title: "IBEX session (detail pending)" });
    }
  }
}

report.exercises = exReg.size;

// --- resolve object refs to ids for output --------------------------------
const exercisesOut = [...exReg.values()].map((e) => ({
  id: e.id, name: e.name, normalizedName: e.normalizedName,
  aliases: [...e.aliases], muscleGroups: e.muscleGroups, perHand: e.perHand,
}));
sessions.forEach((s, i) => (s.id = i + 1));
const setsOut = sets.map((s, i) => ({
  id: i + 1, sessionId: s.sessionId.id, exerciseId: s.exerciseId.id,
  setIndex: s.setIndex, setType: s.setType, reps: s.reps, weightLb: s.weightLb,
  weightSource: s.weightSource ?? null, intensityPct: s.intensityPct ?? null,
  durationSeconds: s.durationSeconds ?? null, rpe: s.rpe ?? null,
  isPr: !!s.isPr, est1rmLb: s.est1rmLb ?? null, src: s._src,
}));
const sessionsOut = sessions.map((s) => ({
  id: s.id, performedAt: s.performedAt, type: s.type, status: s.status,
  title: s.title ?? null, durationMinutes: s.durationMinutes ?? null,
  source: s.source, notes: s.notes ?? null, mergedFrom: s.mergedFrom ?? null,
}));

fs.writeFileSync("/home/claude/mig2/unified.json", JSON.stringify({
  exercises: exercisesOut, sessions: sessionsOut, sets: setsOut,
  dailyMetrics, bodyMetrics,
}));

// --- report ----------------------------------------------------------------
const dates = sessionsOut.map((s) => s.performedAt.slice(0, 10)).sort();
console.log(JSON.stringify({
  ...report,
  dateRange: [dates[0], dates.at(-1)],
  setsBySource: setsOut.reduce((a, s) => ((a[s.src] = (a[s.src] || 0) + 1), a), {}),
  dailyMetrics: dailyMetrics.length, bodyMetrics: bodyMetrics.length,
}, null, 2));
