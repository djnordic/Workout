// Make It Great - database schema (Drizzle, PostgreSQL)
// The 12 tables from the build plan. Production runs on RDS Postgres;
// every derived row links back to the raw_record it came from.

import {
  pgTable, serial, integer, text, real, boolean,
  timestamp, jsonb, date, index, uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  displayName: text("display_name").notNull(),
  email: text("email").unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Untouched source payloads, files and screenshots. The archive of record.
export const rawRecords = pgTable("raw_records", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),           // garmin | whoop | peloton | strava | trainheroic | applehealth | withings | ladder | ibex | mig | manual
  kind: text("kind").notNull(),               // workout | sleep | recovery | body | file | screenshot
  externalId: text("external_id"),
  payload: jsonb("payload"),                   // original JSON, or a pointer to the S3 object for files
  s3Key: text("s3_key"),
  fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
}, (t) => ({
  bySource: index("idx_raw_source").on(t.source, t.kind),
  ext: uniqueIndex("idx_raw_external").on(t.source, t.kind, t.externalId),
}));

export const exercises = pgTable("exercises", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),                // canonical display name
  normalizedName: text("normalized_name").notNull().unique(),
  aliases: jsonb("aliases"),                    // string[]
  muscleGroups: jsonb("muscle_groups"),         // string[]
  equipment: text("equipment"),
  perHand: boolean("per_hand").default(false),  // dumbbell load logged per hand vs total
  measurementType: text("measurement_type").default("strength").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const programBlocks = pgTable("program_blocks", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  name: text("name").notNull(),
  startDate: date("start_date"),
  endDate: date("end_date"),
  source: text("source"),
});

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  performedAt: timestamp("performed_at").notNull(),
  type: text("type").notNull(),                 // lifting | running | biking | hybrid | recovery | walking | other
  status: text("status").default("completed").notNull(),
  title: text("title"),
  durationMinutes: integer("duration_minutes"),
  effort: text("effort"),
  notes: text("notes"),
  source: text("source").notNull(),
  blockId: integer("block_id").references(() => programBlocks.id),
  rawRecordId: integer("raw_record_id").references(() => rawRecords.id),
  mergedFrom: jsonb("merged_from"),             // other raw_record ids merged into this session
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  byDate: index("idx_sessions_user_date").on(t.userId, t.performedAt),
}));

export const cardioDetails = pgTable("cardio_details", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => sessions.id, { onDelete: "cascade" }).notNull(),
  distanceMi: real("distance_mi"),
  avgPaceSecPerMi: real("avg_pace_sec_per_mi"),
  avgHeartRate: integer("avg_heart_rate"),
  maxHeartRate: integer("max_heart_rate"),
  avgWatts: real("avg_watts"),
  totalOutputKj: real("total_output_kj"),
  avgCadence: real("avg_cadence"),
  elevationFt: real("elevation_ft"),
  zonesJson: jsonb("zones_json"),
  route: jsonb("route"),
});

export const strengthSets = pgTable("strength_sets", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => sessions.id, { onDelete: "cascade" }).notNull(),
  exerciseId: integer("exercise_id").references(() => exercises.id).notNull(),
  setIndex: integer("set_index").notNull(),
  setType: text("set_type").default("working"),
  reps: integer("reps"),
  weightLb: real("weight_lb"),
  weightSource: text("weight_source"),          // original unit note, e.g. "kg" when converted
  intensityPct: integer("intensity_pct"),
  durationSeconds: integer("duration_seconds"),
  rpe: real("rpe"),
  isPr: boolean("is_pr").default(false),
  est1rmLb: real("est_1rm_lb"),
}, (t) => ({
  byExercise: index("idx_sets_exercise").on(t.exerciseId),
}));

export const plannedSessions = pgTable("planned_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  plannedDate: date("planned_date").notNull(),
  blockId: integer("block_id").references(() => programBlocks.id),
  fulfilledBySessionId: integer("fulfilled_by_session_id").references(() => sessions.id),
  title: text("title"),
  detail: jsonb("detail"),
  source: text("source"),
});

export const dailyMetrics = pgTable("daily_metrics", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  metricDate: date("metric_date").notNull(),
  recoveryPct: integer("recovery_pct"),
  hrvMs: real("hrv_ms"),
  restingHeartRate: integer("resting_heart_rate"),
  sleepHours: real("sleep_hours"),
  dayStrain: real("day_strain"),
  source: text("source").notNull(),
  rawRecordId: integer("raw_record_id").references(() => rawRecords.id),
}, (t) => ({
  byDate: uniqueIndex("idx_daily_user_date_source").on(t.userId, t.metricDate, t.source),
}));

export const bodyMetrics = pgTable("body_metrics", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  measuredAt: timestamp("measured_at").notNull(),
  weightLb: real("weight_lb"),
  bodyFatPct: real("body_fat_pct"),
  leanMassLb: real("lean_mass_lb"),
  source: text("source").notNull(),
  rawRecordId: integer("raw_record_id").references(() => rawRecords.id),
});

export const viewers = pgTable("viewers", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  email: text("email").notNull(),
  role: text("role").notNull(),                 // coach | doctor | other
  scopeJson: jsonb("scope_json"),               // which dashboards this viewer may see
  expiresAt: timestamp("expires_at"),
  revokedAt: timestamp("revoked_at"),
});

export const integrationAccounts = pgTable("integration_accounts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  provider: text("provider").notNull(),
  secretArn: text("secret_arn"),                // tokens live in AWS Secrets Manager, not here
  status: text("status").default("connected"),
  lastSyncAt: timestamp("last_sync_at"),
  lastError: text("last_error"),
}, (t) => ({
  byProvider: uniqueIndex("idx_integration_provider").on(t.userId, t.provider),
}));
