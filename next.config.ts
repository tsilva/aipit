import { isAbsolute, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import { resolveAppEnv } from "./src/lib/env";
import {
  getSentryConnectOrigins,
  hasSentryBuildUploadConfig,
  resolveSentryBuildConfig,
  resolveSentryClientBuildEnv,
  validateSentryProductionConfig,
} from "./src/lib/sentry-build";

const isProduction = process.env.NODE_ENV === "production";
const appEnv = resolveAppEnv();
const sentryBuildConfig = resolveSentryBuildConfig();
const isHostedBuild = process.env.VERCEL === "1" && Boolean(process.env.VERCEL_DEPLOYMENT_ID);
const handoffSourceMaps = process.env.SENTRY_MAP_HANDOFF === "true";
const hasSentryBuildUpload = isHostedBuild && !handoffSourceMaps && hasSentryBuildUploadConfig();
const sentryValidation = validateSentryProductionConfig();

if (isHostedBuild && sentryValidation.errors.length > 0) {
  throw new Error(`Invalid production Sentry configuration:\n- ${sentryValidation.errors.join("\n- ")}`);
}

function getAllowedConnectSources(): string {
  const connectSources = new Set([
    "'self'",
    "https://www.google-analytics.com",
    "https://region1.google-analytics.com",
    "https://stats.g.doubleclick.net",
  ]);

  for (const origin of getSentryConnectOrigins({
    NEXT_PUBLIC_SENTRY_DSN: appEnv.publicSentryDsn,
    SENTRY_DSN: appEnv.sentryDsn,
  })) {
    connectSources.add(origin);
  }

  return Array.from(connectSources).join(" ");
}

const assetSource = process.env.NEXT_R2 === "true" ? " https://assets-aipit.tsilva.eu/site-assets/next/_next/static/" : "";
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "object-src 'none'",
  "img-src 'self' data: blob: https:",
  `font-src 'self'${assetSource} https://fonts.gstatic.com`,
  `style-src 'self'${assetSource} 'unsafe-inline' https://fonts.googleapis.com`,
  `script-src 'self'${assetSource} 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://static.cloudflareinsights.com/beacon.min.js https://static.cloudflareinsights.com/beacon.min.js/`,
  `connect-src ${getAllowedConnectSources()}${assetSource}`,
  "frame-src 'self'",
  "worker-src 'self' blob:",
  isProduction ? "upgrade-insecure-requests" : "",
]
  .filter(Boolean)
  .join("; ");

async function injectServerDebugIds({ distDir }: { distDir: string }) {
  const cli = process.env.SENTRY_HANDOFF_CLI;
  if (!cli || !isAbsolute(cli)) {
    throw new Error("Missing the verified Sentry CLI for the source-map handoff.");
  }
  execFileSync(cli, ["sourcemaps", "inject", "."], {
    cwd: resolve(distDir, "server"),
    env: { HOME: process.env.RUNNER_TEMP, NODE_ENV: "production" },
    stdio: "inherit",
  });
}

const vaultTsconfig = process.env.AGENTBRIDGE_VAULT_TSCONFIG;
const useVaultTsconfig = process.env.NODE_ENV === "development" && !process.env.VERCEL_ENV
  && typeof vaultTsconfig === "string" && /^\.tsconfig\.runbox-[0-9]+\.json$/.test(vaultTsconfig);

const nextConfig: NextConfig = {
  ...(process.env.NEXT_R2 === "true"
    ? {
        assetPrefix: "https://assets-aipit.tsilva.eu/site-assets/next",
        deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
      }
    : {}),
  // Prebuilt functions receive the release ID during the build.
  experimental: { runtimeServerDeploymentId: false },
  productionBrowserSourceMaps: handoffSourceMaps,
  compiler: {
    ...(isProduction ? { define: { __SENTRY_DEBUG__: false } } : {}),
    ...(handoffSourceMaps ? { runAfterProductionCompile: injectServerDebugIds } : {}),
  },
  typescript: { tsconfigPath: useVaultTsconfig ? vaultTsconfig : "tsconfig.json" },
  distDir: process.env.NODE_ENV === "development" ? (process.env.NEXT_DEV_OUTPUT_DIR || `.next-dev-${process.pid}`) : ".next",
  env: resolveSentryClientBuildEnv({
    NEXT_PUBLIC_SENTRY_DSN: appEnv.publicSentryDsn,
    SENTRY_DSN: appEnv.sentryDsn,
    NODE_ENV: appEnv.nodeEnv,
    VERCEL_ENV: appEnv.vercelEnv,
    SENTRY_ENVIRONMENT: process.env.SENTRY_ENVIRONMENT,
  }),
  turbopack: {
    ...(handoffSourceMaps ? { debugIds: true } : {}),
    root: process.cwd(),
  },
  async headers() {
    return [
      {
        source: "/avatars/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/brand/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  webpack: {
    disableSentryConfig: !isHostedBuild,
    treeshake: { removeDebugLogging: true },
  },
  useRunAfterProductionCompileHook: isHostedBuild && !handoffSourceMaps ? undefined : false,
  ...sentryBuildConfig,
  authToken: hasSentryBuildUpload ? sentryBuildConfig.authToken : undefined,
  silent: !isHostedBuild,
  sourcemaps: {
    disable: !hasSentryBuildUpload,
  },
});
