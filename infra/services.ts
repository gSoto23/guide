/**
 * ECS Fargate services for the NestJS API and the pg-boss worker (ADR-0009).
 * Graviton (arm64) tasks; the API sits behind an Application Load Balancer.
 */
import { isProduction, stageConfig } from "./config";
import { database } from "./database";
import { email } from "./email";
import { restrictedDataKey, restrictedDataKeyPolicy } from "./keys";
import { vpc } from "./network";
import { guideUrl, portalUrl } from "./router";
import { apiSecretArns, workerSecretArns } from "./runtime-secrets";
import { feedReader, fileProcessor } from "./sandbox";
import { media, uploads } from "./storage";

const cluster = new sst.aws.Cluster("Cluster", { vpc });

/**
 * No registry build cache: SST's default exports every intermediate layer to ECR (about 1 GB per
 * image, three times the image itself), which made each deploy upload over 2 GB. The Dockerfiles
 * keep dependencies in their own layer instead, so local rebuilds stay fast.
 */
const imageCache = false;

// Only the email identity is linked (for SES permissions). Secrets arrive through `ssm`
// (Secrets Manager, valueFrom), never as plain environment variables (T103).
const linked = email ? [email] : [];

/** Non-secret connection details; the password comes from Secrets Manager. TLS is required. */
const databaseEnvironment = {
  DATABASE_HOST: database.host,
  DATABASE_PORT: $interpolate`${database.port}`,
  DATABASE_NAME: database.database,
  DATABASE_USER: database.username,
  DATABASE_SSLMODE: "no-verify",
};

/**
 * The From address: the sender itself when it is an address, or `no-reply@` on a sender domain
 * (a domain identity can send from any address on it), with the brand as display name.
 */
const emailFrom = stageConfig.emailSender
  ? stageConfig.emailSender.includes("@")
    ? stageConfig.emailSender
    : `Guidesk <no-reply@${stageConfig.emailSender}>`
  : undefined;

const emailEnvironment = {
  EMAIL_TRANSPORT: email ? "ses" : "smtp",
  ...(emailFrom ? { EMAIL_FROM: emailFrom } : {}),
};

/**
 * Feature 002 adapters (T006, T007): the restricted-data key, the uploads bucket, the sandbox
 * functions, and the feature flags. Secrets arrive through `ssm`.
 */
const integrationEnvironment = {
  KMS_MODE: "aws",
  KMS_KEY_ID: restrictedDataKey.arn,
  STORAGE_MODE: "s3",
  UPLOADS_BUCKET: uploads.name,
  MEDIA_BUCKET: media.name,
  SANDBOX_MODE: "lambda",
  SANDBOX_FEED_READER_FUNCTION: feedReader.name,
  SANDBOX_FILE_PROCESSOR_FUNCTION: fileProcessor.name,
  SPEECH_MODE: "transcribe",
  MEDIA_REQUIRE_SCAN: "true",
  // Spec 034b: the plans' payment gateway.
  PAYMENTS_MODE: stageConfig.paymentsMode,
  ...stageConfig.flags,
};

const observabilityEnvironment: Record<string, string> = stageConfig.sentryDsn
  ? { SENTRY_DSN: stageConfig.sentryDsn }
  : {};

/** Data keys only, and only with a workspace_id encryption context (research R5). */
const dataKeyPermission = {
  actions: ["kms:GenerateDataKey", "kms:Decrypt"],
  resources: [restrictedDataKey.arn],
  conditions: [
    {
      test: "ForAnyValue:StringEquals",
      variable: "kms:EncryptionContextKeys",
      values: ["workspace_id"],
    },
  ],
};

/**
 * Spec 040 (audit finding on the batch 3 designs): deleting a media prefix lists it first
 * (`S3MediaStorage.deletePrefix`), and S3 refuses that list without `s3:ListBucket` on the bucket.
 * Every stage, production included; only keys under `media/` can be listed.
 */
const mediaListPermission = {
  actions: ["s3:ListBucket"],
  resources: [media.arn],
  conditions: [{ test: "StringLike", variable: "s3:prefix", values: ["media/*"] }],
};

/**
 * Spec 040 Part C (D4): the stage reset runs as a one-off worker task and counts, then deletes,
 * every file under `uploads/`, `transcripts/` and `media/`. Never on production. (`media/` is
 * listed on every stage already.)
 */
const resetPermissions = isProduction
  ? []
  : [
      {
        actions: ["s3:ListBucket"],
        resources: [uploads.arn],
        conditions: [
          { test: "StringLike", variable: "s3:prefix", values: ["uploads/*", "transcripts/*"] },
        ],
      },
      { actions: ["s3:GetBucketVersioning"], resources: [uploads.arn, media.arn] },
    ];

const apiListener = stageConfig.apiDomain
  ? { listen: "443/https" as const, forward: "4000/http" as const }
  : { listen: "80/http" as const, forward: "4000/http" as const };

export const api = new sst.aws.Service("Api", {
  cluster,
  image: { context: ".", dockerfile: "apps/api/Dockerfile", cache: imageCache },
  architecture: "arm64",
  // `sst deploy` returns only once ECS runs the new tasks, so a green deploy means the new code
  // is live (staging check of 033a, 2026-12-15: the API rolled out 14 minutes after the deploy).
  wait: true,
  cpu: "0.25 vCPU",
  memory: "0.5 GB",
  scaling: stageConfig.apiScaling,
  link: linked,
  environment: {
    NODE_ENV: "production",
    // Spec 039: the seed and reset commands, run as one-off API tasks, read STAGE and refuse
    // production.
    STAGE: $app.stage,
    PORT: "4000",
    PORTAL_URL: portalUrl,
    // The only origin allowed on guest routes (feature 004 research R2).
    GUIDE_URL: guideUrl,
    // CloudFront and the load balancer: the only X-Forwarded-For hops the API trusts.
    TRUSTED_PROXY_HOPS: "2",
    // Feature 006: the VAPID contact; the keys come from Secrets Manager.
    VAPID_SUBJECT: portalUrl,
    // Feature 011: the plan contact (optional).
    ...(stageConfig.planContactEmail ? { PLAN_CONTACT_EMAIL: stageConfig.planContactEmail } : {}),
    ...databaseEnvironment,
    ...emailEnvironment,
    ...integrationEnvironment,
    ...observabilityEnvironment,
  },
  ssm: apiSecretArns,
  permissions: [
    dataKeyPermission,
    // The API signs presigned POST forms for uploads (research R9).
    { actions: ["s3:PutObject"], resources: [$interpolate`${uploads.arn}/uploads/*`] },
    // Spec 029 (research R8): a purchase checks that its invoice photo arrived. HeadObject needs
    // s3:GetObject, and only s3:ListBucket makes a missing photo answer 404 instead of 403
    // (a 403 made every purchase fail with 500 on staging).
    { actions: ["s3:GetObject"], resources: [$interpolate`${uploads.arn}/uploads/*`] },
    { actions: ["s3:ListBucket"], resources: [uploads.arn] },
    // Saving a calendar link reads it through the feed reader first (FR-021).
    { actions: ["lambda:InvokeFunction"], resources: [feedReader.arn] },
    // Presigned GET URLs for guide media shown in the portal (feature 003 research R9).
    { actions: ["s3:GetObject"], resources: [$interpolate`${media.arn}/media/*`] },
    // Spec 040: staff removing a business photo deletes its files after the commit.
    { actions: ["s3:DeleteObject"], resources: [$interpolate`${media.arn}/media/*`] },
    mediaListPermission,
  ],
  loadBalancer: {
    ...(stageConfig.apiDomain ? { domain: stageConfig.apiDomain } : {}),
    rules: [apiListener],
    health: {
      "4000/http": { path: "/api/health" },
    },
  },
  dev: {
    command: "pnpm --filter @guidesk/api dev",
  },
});

export const worker = new sst.aws.Service("Worker", {
  cluster,
  image: { context: ".", dockerfile: "apps/worker/Dockerfile", cache: imageCache },
  architecture: "arm64",
  // Like the API: the deploy waits until the new tasks are running.
  wait: true,
  cpu: "0.25 vCPU",
  memory: "0.5 GB",
  link: linked,
  environment: {
    NODE_ENV: "production",
    // Feature 014 (research R11): founder tools refuse the production stage.
    STAGE: $app.stage,
    PORTAL_URL: portalUrl,
    // Feature 005: assistant replies may link to the guide's own pages (research R6).
    GUIDE_URL: guideUrl,
    // Feature 006: the VAPID contact; the keys come from Secrets Manager.
    VAPID_SUBJECT: portalUrl,
    ...databaseEnvironment,
    ...emailEnvironment,
    ...integrationEnvironment,
    ...observabilityEnvironment,
    LLM_MODE: "anthropic",
  },
  ssm: workerSecretArns,
  permissions: [
    dataKeyPermission,
    // Retention and rejected uploads (data model §6).
    { actions: ["s3:DeleteObject"], resources: [$interpolate`${uploads.arn}/uploads/*`] },
    { actions: ["lambda:InvokeFunction"], resources: [feedReader.arn, fileProcessor.arn] },
    // Feature 003: the malware scan result on media and documents (research R9), and voice notes
    // sent to Amazon Transcribe with the transcript written back under transcripts/ (research R8).
    // Transcribe reads and writes S3 with the caller's permissions (unverified: research R22 gate).
    {
      actions: ["s3:GetObjectTagging", "s3:GetObject"],
      resources: [$interpolate`${uploads.arn}/uploads/*`],
    },
    {
      actions: ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      resources: [$interpolate`${uploads.arn}/transcripts/*`],
    },
    {
      actions: [
        "transcribe:StartTranscriptionJob",
        "transcribe:GetTranscriptionJob",
        "transcribe:DeleteTranscriptionJob",
      ],
      resources: ["*"],
    },
    // Processed media, size checks, and the media sweep (data model §6).
    {
      actions: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      resources: [$interpolate`${media.arn}/media/*`],
    },
    mediaListPermission,
    ...resetPermissions,
  ],
  dev: {
    command: "pnpm --filter @guidesk/worker dev",
  },
});

// Only the API and worker task roles may use the restricted-data key (research R5).
new aws.kms.KeyPolicy("RestrictedDataKeyPolicy", {
  keyId: restrictedDataKey.id,
  policy: restrictedDataKeyPolicy([api.nodes.taskRole.arn, worker.nodes.taskRole.arn]),
});
