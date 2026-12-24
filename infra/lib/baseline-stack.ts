import {
  Stack,
  type StackProps,
  CfnOutput,
  RemovalPolicy,
  Duration,
} from "aws-cdk-lib";
import type { Construct } from "constructs";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as rds from "aws-cdk-lib/aws-rds";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as secrets from "aws-cdk-lib/aws-secretsmanager";

// The source providers that each get an (empty) secret to hold their tokens.
// Filled in later through the console or the CLI, never committed.
const SOURCE_PROVIDERS = [
  "garmin",
  "whoop",
  "peloton",
  "strava",
  "trainheroic",
  "withings",
];

export class BaselineStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // --- Network -------------------------------------------------------------
    // No NAT gateways (they cost ~$32/mo each). The database sits in isolated
    // subnets; compute reaches it from inside the VPC via a connector.
    const vpc = new ec2.Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: "public", subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: "db", subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    // --- Object storage ------------------------------------------------------
    // Raw source payloads and nightly DB dumps. Private, versioned, encrypted.
    const bucket = new s3.Bucket(this, "DataBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: true,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN, // never auto-delete the archive
      lifecycleRules: [
        { prefix: "backups/", expiration: Duration.days(90) },
      ],
    });

    // --- Database ------------------------------------------------------------
    const dbSecurityGroup = new ec2.SecurityGroup(this, "DbSg", {
      vpc,
      description: "Make It Great Postgres access",
      allowAllOutbound: false,
    });
    // Allow Postgres from within the VPC (compute connector lives here).
    dbSecurityGroup.addIngressRule(
      ec2.Peer.ipv4(vpc.vpcCidrBlock),
      ec2.Port.tcp(5432),
      "Postgres from inside the VPC",
    );

    const db = new rds.DatabaseInstance(this, "Postgres", {
      engine: rds.DatabaseInstanceEngine.postgres({
        // Major version only, so RDS picks the current default minor. Pinning a
        // specific minor breaks when AWS retires it.
        version: rds.PostgresEngineVersion.of("16", "16"),
      }),
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.BURSTABLE4_GRAVITON,
        ec2.InstanceSize.MICRO,
      ),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [dbSecurityGroup],
      databaseName: "makeitgreat",
      allocatedStorage: 20,
      maxAllocatedStorage: 100,
      storageEncrypted: true,
      multiAz: false,
      // Automated backups off: the Free Tier plan caps retention. The nightly S3
      // dump is the backup for now; raise this to 7 days after upgrading the plan.
      backupRetention: Duration.days(0),
      deletionProtection: false, // flip to true once real data is loaded
      publiclyAccessible: false,
      removalPolicy: RemovalPolicy.SNAPSHOT,
      // Master credentials are auto-generated and stored in Secrets Manager.
      credentials: rds.Credentials.fromGeneratedSecret("mig_admin", {
        secretName: "mig/db/admin",
      }),
    });

    // --- Source secrets ------------------------------------------------------
    // One empty secret per source; tokens are added out of band.
    for (const provider of SOURCE_PROVIDERS) {
      new secrets.Secret(this, `Secret-${provider}`, {
        secretName: `mig/sources/${provider}`,
        description: `${provider} API tokens for Make It Great`,
      });
    }

    // --- Outputs -------------------------------------------------------------
    new CfnOutput(this, "DataBucketName", { value: bucket.bucketName });
    new CfnOutput(this, "DbEndpoint", { value: db.dbInstanceEndpointAddress });
    new CfnOutput(this, "DbSecretArn", {
      value: db.secret?.secretArn ?? "none",
    });
    new CfnOutput(this, "VpcId", { value: vpc.vpcId });
  }
}
