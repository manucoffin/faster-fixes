import { createMDX } from "fumadocs-mdx/next";
import process from "node:process";

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@workspace/ui"],
  typedRoutes: true,
  env: {
    // Without a public bucket or CDN URL, avatars and logos are read through
    // the app's storage route, which works for every provider.
    NEXT_PUBLIC_STORAGE_BASE_URL:
      process.env.NEXT_PUBLIC_STORAGE_BASE_URL ||
      `/api/storage/${
        process.env.STORAGE_BUCKET_NAME ||
        process.env.AWS_BUCKET_NAME ||
        "uploads"
      }`,
  },

  experimental: {
    agentUpgrade: "latest",
    authInterrupts: true,
  },

  async redirects() {
    return [
      {
        source: "/docs/widget/other-frameworks",
        destination: "/docs/widget/install/other-frameworks",
        permanent: true,
      },
      {
        source: "/docs/widget/react",
        destination: "/docs/widget/install/react",
        permanent: true,
      },
      {
        source: "/docs/widget/script-embed",
        destination: "/docs/widget/install/script-embed",
        permanent: true,
      },
      {
        // Social caches and shared links still point at the blog's former card route.
        source: "/blog/:slug/og",
        destination: "/og/blog/:slug",
        permanent: true,
      },
      {
        source: "/docs/widget/use-feedback-hook",
        destination: "/docs/widget/control-the-widget",
        permanent: true,
      },
      {
        // The API reference has no index page of its own.
        source: "/docs/api-reference",
        destination: "/docs/api-reference/overview",
        permanent: false,
      },
      {
        // ADR-0031: renamed in the docs only, the path and token prefix keep "agent".
        source: "/docs/api-reference/agent-api",
        destination: "/docs/api-reference/rest-api",
        permanent: true,
      },
      {
        source: "/docs/concepts/agent-tokens",
        destination: "/docs/concepts/api-tokens",
        permanent: true,
      },
      {
        // Renamed so the docs no longer present the Widget's API as one to integrate with.
        source: "/docs/api-reference/feedback-api",
        destination: "/docs/api-reference/widget-api",
        permanent: true,
      },
      {
        // The Subscription belongs to the Organization, and so does its page.
        source: "/account/billing",
        destination: "/organization/billing",
        permanent: true,
      },
      {
        // Emails sent before Webhooks had its own page link here.
        source: "/integrations/webhooks/:endpointId",
        destination: "/developers/webhooks/:endpointId",
        permanent: true,
      },
      {
        // These blog posts were rewritten as alternatives pages.
        source: "/blog/bugherd-alternatives",
        destination: "/alternatives/bugherd",
        permanent: true,
      },
      {
        source: "/blog/marker-io-alternatives",
        destination: "/alternatives/marker-io",
        permanent: true,
      },
    ];
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
        ],
      },
      {
        // The pages of an MCP connection authorize a client: never framed.
        source: "/mcp/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
      {
        // A header set here replaces the route's own, and the player document
        // sends no referrer (ADR-0023).
        source: "/:path((?!recording-player$).*)",
        headers: [
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
    ];
  },

  images: {
    // Optimize image formats for better performance
    formats: ["image/avif", "image/webp"],
    // Configure quality levels for different use cases
    qualities: [25, 50, 75, 90],
    // Responsive device sizes for srcset generation
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    // Additional image sizes for smaller images
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Longer cache TTL for production performance
    minimumCacheTTL: 31536000, // 1 year
    remotePatterns: [
      // Google profile pictures
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },

      // S3 buckets
      {
        protocol: "https",
        hostname: "readyjs-dev.s3.eu-west-3.amazonaws.com",
      },

      // R2 bucket
      {
        protocol: "https",
        hostname: "pub-c5726c6e6e084e2eb959739e0af1646a.r2.dev",
      },

      // for testing
      {
        protocol: "https",
        hostname: "loremflickr.com",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
      {
        protocol: "https",
        hostname: "cdn.jsdelivr.net",
      },
    ],
  },
};

const withMDX = createMDX();

export default withMDX(nextConfig);
