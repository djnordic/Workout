#!/usr/bin/env node
import { App } from "aws-cdk-lib";
import { BaselineStack } from "../lib/baseline-stack.ts";

const app = new App();

// Region comes from the CLI profile / env, or defaults to us-east-1.
// Set your own: `export CDK_DEFAULT_REGION=us-east-1` (and account via your profile).
new BaselineStack(app, "MigBaseline", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
  },
  description: "Make It Great baseline: network, database, object storage, secrets",
});
