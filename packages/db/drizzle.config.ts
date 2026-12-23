import type { Config } from "drizzle-kit";

// Migrations run against RDS Postgres. The connection string comes from the
// environment (populated from AWS Secrets Manager at deploy time), never checked in.
export default {
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
} satisfies Config;
