// @mig/sources — one adapter per data source. Each adapter does three things:
// authorize (OAuth or token, held in Secrets Manager), fetch (pull or receive a
// webhook), and normalize (raw payload -> raw_record + derived rows).
//
// Adapters are added in build phases 2 and 4. Signatures are fixed here so the
// scheduler and the ingestion endpoint treat every source the same way.

export interface RawFetch {
  source: string;
  kind: "workout" | "sleep" | "recovery" | "body" | "file";
  externalId?: string;
  payload: unknown;
  fetchedAt: string;
}

export interface SourceAdapter {
  readonly provider: string;
  /** Pull recent records (scheduled sources: garmin, peloton, withings, trainheroic). */
  pull?(since: Date): Promise<RawFetch[]>;
  /** Handle a pushed event (webhook sources: whoop, strava). */
  handleWebhook?(body: unknown): Promise<RawFetch[]>;
  /** Turn a raw fetch into the unified session/metric rows. */
  normalize(raw: RawFetch): Promise<unknown>;
}

// Planned adapters (stubs land as each is built):
//   garmin, whoop, peloton, strava, trainheroic, applehealth, withings
export const PLANNED_PROVIDERS = [
  "garmin",
  "whoop",
  "peloton",
  "strava",
  "trainheroic",
  "applehealth",
  "withings",
] as const;
