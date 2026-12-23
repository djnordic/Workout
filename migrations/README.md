# Migrations

One-off scripts that load the existing history into the unified model. They write
to `raw_records` first, then derive the clean rows, and print a report of added,
merged and skipped.

## import.mjs

Loads the Make It Great export and the Ladder journal, normalizes exercise names
into one movement library, merges duplicate days, and emits `unified.json`.

```bash
node migrations/import.mjs <mig-export.json> <ladder-export.json> [ibex-days.json]
```

Proven against the real exports: 918 sessions, 5,566 strength sets, 362 canonical
movements, 2017 to present. It currently emits `unified.json`; wiring it to write
straight into Postgres is the first task of phase 1 once the database exists.

`lib.mjs` holds the shared normalization helpers (a plain-JS mirror of
`packages/core/src/exercises.ts`) so the importer runs with no build step.

## Order of load (see the build plan)

1. Make It Great export
2. TrainHeroic athlete export
3. Garmin and Whoop API backfills
4. Peloton history CSV
5. Apple Health export
6. Withings
7. Ladder (done) and IBEX
8. Strava bulk export (archive only)
