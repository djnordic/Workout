# Make It Great

A personal training data platform. One store for every workout, body metric and
recovery reading, with dashboards on top and an optional AI coaching layer that
reads the same data. You own the data; apps are just sources.

Served at `makeitgreat.chrisschlosser.com`, hosted on AWS.

## Why this exists

The previous app was built around an AI coach that wrote the plan. The plan now
comes from a human coach (TrainHeroic) and the sessions happen in Peloton, on the
road and in the gym. This rebuild is built around the **data**: every session
lands here whatever app recorded it, dashboards answer "how fit am I and where am
I trending," and any AI client can read the history and suggest a workout when
asked.

See the design blueprint and build plan (linked in the project notes) for the full
picture.

## Layout

```
apps/
  api/        Fastify API: auth, ingestion, read endpoints
  web/        React dashboards + installable phone view (PWA)
packages/
  db/         Drizzle schema and migrations (PostgreSQL)
  core/       merge rules, estimated 1RM, training load, volume, progression
  sources/    one adapter per source: garmin, whoop, peloton, strava,
              trainheroic, applehealth, withings
migrations/   one-off import scripts for the existing history
infra/        AWS infrastructure as code
docs/         training doctrine and coach playbook, versioned
```

## Principles

1. **One home for the data.** Every session in a database you own. Apps are sources, never the archive.
2. **Raw first, tidy second.** Each source's original payload is kept untouched; the clean record is derived from it.
3. **Logging takes seconds, from anywhere.** Most sessions arrive without a tap; the rest take under a minute on a phone.
4. **Dashboards are the product.**
5. **Advice on request.** Nothing coaches unprompted.

## Status

Phase 1 (foundation): in progress. The data model and the Make It Great + Ladder
importers are proven against real exports (918 sessions, 5,566 strength sets, 362
movements, 2017 to present). Next: sign-in, the AWS baseline, and the live import.

## Getting started

```bash
npm install
# run the history import against local export files:
node migrations/import.mjs <mig-export.json> <ladder-export.json> [ibex-days.json]
```

Hosting, database and secrets are provisioned from `infra/` (see its README).
