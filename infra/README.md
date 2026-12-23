# Infrastructure

Everything runs in Chris's personal AWS account, one region, defined as code here so
it can be rebuilt from scratch. Fresh resources: nothing is reused from the old
Lightsail instance.

## Resources

| Resource | Purpose |
| --- | --- |
| Lightsail container service | Runs the API and serves the web app; HTTPS and the custom domain built in |
| RDS PostgreSQL | The database of record (db.t4g.micro to start, daily snapshots) |
| S3 bucket | Raw source payloads and nightly DB dumps (private, versioned, encrypted) |
| Secrets Manager | Source tokens, DB credentials, per-client tokens |
| EventBridge Scheduler | Scheduled source pulls and the nightly backup |
| CloudWatch | Logs and a few alarms |

## Order of creation

1. S3 bucket + Secrets Manager entries
2. RDS Postgres in a private subnet
3. Build the container image, deploy to a Lightsail container service
4. Attach `makeitgreat.chrisschlosser.com` (Lightsail issues and renews the cert)
5. EventBridge rules for pulls + nightly dump to S3

Deploys are run from Chris's Mac with the AWS CLI; credentials stay local and are
never committed. App Runner is the managed alternative if the ops ever feel heavy;
the container moves across unchanged.

> IaC (CDK) lands here as phase 1 provisions each resource. This README is the spec
> it is built to.
