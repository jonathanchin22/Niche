/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
      ],
    }]
  },
  transpilePackages: ["@niche/analytics", "@niche/auth", "@niche/database", "@niche/shared-types", "@niche/ui"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  // Each app tells the shared auth package which app it is
  env: {
    NEXT_PUBLIC_APP_ID: "brew",
  },
  eslint: {
    // Disable linting during build to avoid failing on non-critical rules.
    // Keep linting as a dev-time task.
    ignoreDuringBuilds: true,
  },
}

module.exports = nextConfig
