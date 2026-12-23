// Make It Great API. Serves the dashboards, the ingestion endpoints and the read
// endpoints. Phase 1 scaffold: health check and the route surface, filled in as
// each phase lands.

import Fastify from "fastify";

const app = Fastify({ logger: true });

app.get("/api/health", async () => ({ ok: true, service: "mig-api" }));

// --- Phase 1: export / import -------------------------------------------------
// app.get("/api/export/json", ...)   full backup
// app.get("/api/export/csv", ...)    spreadsheet-friendly

// --- Phase 2: ingestion -------------------------------------------------------
// app.post("/api/ingest/apple-health", ...)  Health Auto Export bridge
// app.post("/api/webhooks/whoop", ...)       Whoop events
// app.post("/api/sessions", ...)             phone quick log

// --- Phase 3: reads for dashboards -------------------------------------------
// app.get("/api/trends/:dashboard", ...)

const port = Number(process.env.PORT ?? 8000);
const host = process.env.HOST ?? "0.0.0.0";
app.listen({ port, host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
