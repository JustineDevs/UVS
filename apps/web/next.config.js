/** @type {import('next').NextConfig} */
const path = require("path");
const { existsSync, readdirSync } = require("fs");
let withBotId = (config) => config;
try {
  ({ withBotId } = require("botid/next/config"));
} catch {
  withBotId = (config) => config;
}
const {
  loadMonorepoRootEnv,
} = require("../../scripts/load-monorepo-root-env.cjs");
const {
  assertStorefrontDeploymentBoundary,
} = require("../../scripts/storefront-deployment-boundary.cjs");
// Load the shared root environment for local Worker-backed development.
loadMonorepoRootEnv(__dirname);
assertStorefrontDeploymentBoundary();

const isNextDevCommand = process.argv.some(
  (argument) => argument === "dev" || argument.endsWith("/dev"),
);
const isNextBuildCommand = process.argv.some(
  (argument) => argument === "build" || argument.endsWith("/build"),
);
const workspaceRoot = path.join(__dirname, "../..");
const turbopackRoot = isNextDevCommand
  ? path.resolve(__dirname)
  : workspaceRoot;

const allowedDevOrigins = [
  "localhost",
  "127.0.0.1",
  ...(process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
];

function resolvePnpmEntry(packagePrefix, relativePath) {
  const storeDir = path.join(__dirname, "../../node_modules/.pnpm");
  if (!existsSync(storeDir)) {
    return null;
  }

  const candidates = readdirSync(storeDir, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && entry.name.startsWith(packagePrefix),
    )
    .map((entry) =>
      path.join(storeDir, entry.name, "node_modules", relativePath),
    )
    .filter((candidate) => existsSync(candidate));

  return candidates[0] ?? null;
}

const cmdkEntry =
  resolvePnpmEntry("cmdk@", path.join("cmdk", "dist", "index.mjs")) ??
  resolvePnpmEntry("cmdk@", path.join("cmdk", "dist", "index.js"));

const botIdClientEntry =
  resolvePnpmEntry(
    "botid@",
    path.join("botid", "dist", "client", "index.mjs"),
  ) ??
  resolvePnpmEntry("botid@", path.join("botid", "dist", "client", "index.js"));
const botIdClientCoreEntry =
  resolvePnpmEntry(
    "botid@",
    path.join("botid", "dist", "client", "core", "index.mjs"),
  ) ??
  resolvePnpmEntry(
    "botid@",
    path.join("botid", "dist", "client", "core", "index.js"),
  );
const opentelemetryApiEntry =
  resolvePnpmEntry(
    "@opentelemetry+api@",
    path.join("@opentelemetry", "api", "build", "esnext", "index.js"),
  ) ??
  resolvePnpmEntry(
    "@opentelemetry+api@",
    path.join("@opentelemetry", "api", "build", "esnext", "index.mjs"),
  );

const entitiesDecodeEntry = resolvePnpmEntry(
  "entities@",
  path.join("entities", "lib", "decode.js"),
);
const icebergEntry = resolvePnpmEntry(
  "iceberg-js@",
  path.join("iceberg-js", "dist", "index.mjs"),
);

function imageRemotePatterns() {
  const raw =
    process.env.NEXT_PUBLIC_IMAGE_HOSTNAMES ?? "*.supabase.co,**.supabase.co";
  const fromEnv = raw
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean)
    .map((hostname) => ({
      protocol: "https",
      hostname,
      pathname: "/**",
    }));
  return [
    ...fromEnv,
    { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
    { protocol: "https", hostname: "content.pancake.vn", pathname: "/**" },
    { protocol: "https", hostname: "statics.pancake.vn", pathname: "/**" },
    { protocol: "https", hostname: "cdn.brandfetch.io", pathname: "/**" },
    {
      protocol: "https",
      hostname: "lh3.googleusercontent.com",
      pathname: "/**",
    },
    { protocol: "https", hostname: "**.fbcdn.net", pathname: "/**" },
  ];
}

const CSP_NONCE_PLACEHOLDER = "";

function buildCsp() {
  const self = "'self'";
  const unsafeInline = "'unsafe-inline'";
  const unsafeEval =
    process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : "";
  const none = "'none'";

  const extraScriptSrc = [
    "https://connect.facebook.net",
    "https://www.googletagmanager.com",
    "https://www.google-analytics.com",
    "https://www.google.com",
    "https://maps.googleapis.com",
    "https://maps.gstatic.com",
    "https://www.recaptcha.net",
    "https://www.gstatic.com",
    "https://va.vercel-scripts.com",
    CSP_NONCE_PLACEHOLDER,
  ].filter(Boolean);

  const extraFrameSrc = [
    ...storefrontFrameSources(),
    "https://www.google.com",
    "https://www.recaptcha.net",
  ];

  const extraImgSrc = [
    "https:",
    "data:",
    "blob:",
    "https://www.google-analytics.com",
    "https://www.facebook.com",
    "https://connect.facebook.net",
  ];

  const extraConnectSrc = [
    ...publicWorkerConnectSources(),
    "https://www.google.com",
    "https://maps.googleapis.com",
    "https://maps.gstatic.com",
    "https://www.google-analytics.com",
    "https://region1.google-analytics.com",
    "https://connect.facebook.net",
    "https://graph.facebook.com",
    "https://recaptchaenterprise.googleapis.com",
    "https://vitals.vercel-insights.com",
    "https://va.vercel-scripts.com",
  ];

  const directives = [
    `default-src ${self}`,
    `script-src ${self} ${unsafeInline}${unsafeEval} ${extraScriptSrc.join(" ")}`,
    `style-src ${self} ${unsafeInline} https://fonts.googleapis.com`,
    `img-src ${self} ${extraImgSrc.join(" ")}`,
    `font-src ${self} data: https://fonts.gstatic.com`,
    `connect-src ${self} ${extraConnectSrc.join(" ")}`,
    `frame-src ${self} ${extraFrameSrc.join(" ")}`,
    `frame-ancestors ${[self, ...previewFrameAncestors()].join(" ")}`,
    `object-src ${none}`,
    `base-uri ${self}`,
    `form-action ${self}`,
    `upgrade-insecure-requests`,
  ];

  return directives.join("; ");
}

function storefrontFrameSources() {
  return [
    process.env.NEXT_PUBLIC_STOREFRONT_URL,
    process.env.PUBLIC_STOREFRONT_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
  ]
    .map((value) => value?.trim())
    .filter((value) => Boolean(value))
    .flatMap((value) => {
      try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:"
          ? [url.origin]
          : [];
      } catch {
        return [];
      }
    })
    .filter((origin, index, origins) => origins.indexOf(origin) === index);
}

function publicWorkerConnectSources() {
  const configured = (
    process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL
  )?.trim();
  if (!configured) return [];
  try {
    const origin = new URL(configured).origin;
    return /^https?:$/.test(new URL(configured).protocol) ? [origin] : [];
  } catch {
    return [];
  }
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // CSP frame-ancestors is the source of truth because the admin preview is a
  // controlled cross-origin frame in local and deployed environments.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ...(process.env.NODE_ENV === "production"
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
  {
    key: "Permissions-Policy",
    // Location is opt-in from the checkout button only. Camera and microphone
    // remain disabled; the app never stores raw coordinates.
    value: "camera=(), microphone=(), geolocation=(self)",
  },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
  { key: "Content-Security-Policy", value: buildCsp() },
];

function previewFrameAncestors() {
  const configured = (
    process.env.CMS_PREVIEW_ORIGINS ??
    process.env.ADMIN_PREVIEW_ORIGINS ??
    process.env.NEXT_PUBLIC_ADMIN_URL ??
    ""
  )
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter((value) => /^https?:\/\//.test(value));
  if (process.env.NODE_ENV === "production") return configured;
  return [
    ...new Set([
      ...configured,
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ]),
  ];
}

const siteOrigin = (
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
).replace(/\/$/, "");

const discoveryHeaders = [
  {
    key: "Link",
    value: [
      `<${siteOrigin}/llms.txt>; rel="describedby"; type="text/plain"`,
      `<${siteOrigin}/llms-full.txt>; rel="service-doc"; type="text/plain"`,
      `<${siteOrigin}/sitemap.xml>; rel="sitemap"; type="application/xml"`,
    ].join(", "),
  },
];

const nextConfig = {
  allowedDevOrigins,
  poweredByHeader: false,
  // Production builds only need application and generated route types. The
  // standalone typecheck task still covers the complete source tree,
  // including tests, without making every build wait on test-only types.
  typescript: {
    tsconfigPath: isNextBuildCommand ? "tsconfig.build.json" : "tsconfig.json",
  },
  // The root release gate runs ESLint once before the production build.
  // Avoid repeating the full repository lint pass inside Next's compiler.
  // Keep supervised dev servers from mutating a production build. Some local
  // E2E runs intentionally use NODE_ENV=production to match deployed behavior;
  // the command/phase markers distinguish that dev server from `next start`.
  distDir:
    process.env.VERCEL === "1"
      ? ".next"
      : process.env.NODE_ENV === "production"
        ? ".next-production"
        : isNextDevCommand ||
            process.env.NEXT_PHASE === "phase-development-server" ||
            process.env.UVS_E2E_LOCAL === "1"
          ? ".next-dev"
          : ".next",
  outputFileTracingRoot: turbopackRoot,
  transpilePackages: [
    "@universal-music-store/types",
    "@universal-music-store/ui",
    "@universal-music-store/validation",
    "@universal-music-store/user-preferences",
    "@universal-music-store/platform-data",
    "@universal-music-store/resend-mail",
    "botid",
  ],
  experimental: {
    agentUpgrade: false,
    // Keep the single unified app usable on development machines with limited RAM.
    cpus: 2,
    // One static-generation worker avoids a second large V8 heap during builds;
    // raise UVS_BUILD_STATIC_CONCURRENCY explicitly on larger CI runners.
    staticGenerationMaxConcurrency: Number(
      process.env.UVS_BUILD_STATIC_CONCURRENCY || 1,
    ),
    staticGenerationMinPagesPerWorker: 80,
    webpackBuildWorker: true,
    parallelServerCompiles: false,
    parallelServerBuildTraces: false,
    webpackMemoryOptimizations: true,
    // Keep loader/PostCSS evaluation in worker threads instead of spawning a
    // separate Node process for every transform during local Turbopack work.
    turbopackPluginRuntimeStrategy: "workerThreads",
    turbopackMemoryEviction: "auto",
    turbopackGc: true,
    optimizePackageImports: [
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@radix-ui/react-label",
      "@radix-ui/react-separator",
    ],
  },
  agentRules: false,
  turbopack: {
    // Keep the development graph scoped to the web app. Workspace packages
    // remain available through transpilePackages and their symlinked entries.
    root: turbopackRoot,
    // The `@/*` alias is already declared in tsconfig; declaring the section
    // here keeps Next from warning that webpack-only configuration is active
    // on the Turbopack dev path. Package-specific webpack aliases remain
    // production-only because Turbopack treats absolute pnpm store targets as
    // relative server imports in Next 15.
    resolveAlias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  ...(isNextDevCommand
    ? {
        logging:
          process.env.UVS_NEXT_FETCH_LOGGING === "1"
            ? { fetches: { fullUrl: true, hmrRefreshes: true } }
            : { incomingRequests: false },
      }
    : {}),
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: imageRemotePatterns(),
  },
  onDemandEntries: {
    maxInactiveAge: 25_000,
    pagesBufferLength: 2,
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
      {
        // This public query-keyed endpoint is the sole API cache exception.
        source: "/api/shop/search-suggest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=5, s-maxage=60, stale-while-revalidate=300",
          },
        ],
      },
      {
        source: "/account/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Pragma", value: "no-cache" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/checkout/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Pragma", value: "no-cache" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      { source: "/((?!api|_next).*)", headers: discoveryHeaders },
    ];
  },
  webpack: (config) => {
    config.resolve.symlinks = true;
    config.resolve.alias = {
      ...config.resolve.alias,
      "@": path.resolve(__dirname, "src"),
      ...(cmdkEntry ? { cmdk: cmdkEntry } : {}),
      ...(botIdClientEntry ? { "botid/client": botIdClientEntry } : {}),
      ...(botIdClientCoreEntry
        ? { "botid/client/core": botIdClientCoreEntry }
        : {}),
      ...(opentelemetryApiEntry
        ? { "@opentelemetry/api": opentelemetryApiEntry }
        : {}),
      ...(entitiesDecodeEntry
        ? { "entities/lib/decode.js": entitiesDecodeEntry }
        : {}),
      ...(icebergEntry ? { "iceberg-js$": icebergEntry } : {}),
    };
    return config;
  },
};

module.exports = withBotId(nextConfig);
