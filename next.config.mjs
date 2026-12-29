/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // `standalone` output is required by @opennextjs/cloudflare: the
  // adapter reads `.next/standalone/.next/server/pages-manifest.json`
  // when it generates the Workers bundle. Owner-authorised 2026-12-28
  // under finish-mode item 5 ("Deployment").
  //
  // Gated on NEXT_OUTPUT_STANDALONE=1 because the trace-copy phase of
  // standalone output creates symlinks across pnpm's content-addressed
  // store, which EPERMs on Windows without Developer Mode or admin
  // privileges. CI (Linux) and the Cloudflare build set this flag;
  // local Windows developers run `pnpm build` without it. The adapter
  // step (`opennextjs-cloudflare build`) sets the flag itself when it
  // delegates to `next build`. 2026-12-29 build-regression resolution.
  ...(process.env.NEXT_OUTPUT_STANDALONE === '1' ? { output: 'standalone' } : {}),
  // Allow an isolated build/dev cache directory when NEXT_DIST_DIR is set.
  // Default stays '.next' so the owner's `pnpm dev` / `pnpm build` /
  // standalone-output workflow is unchanged. Used by chat-reliability e2e
  // verification to avoid clobbering a concurrently-running build.
  // (2026-12-28 verification pass.)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
    ],
  },
  async headers() {
    // ── Baseline response security headers ──────────────────────────────
    // Applied to every path (source: '/(.*)'). Narrower entries below
    // override per-asset Content-Type / Cache-Control.
    //
    // Scope:
    //   • X-Content-Type-Options: nosniff — prevent MIME-sniffing attacks
    //     on user-uploaded data URLs decoded to blobs, etc.
    //   • Referrer-Policy: strict-origin-when-cross-origin — matches
    //     browser default but explicit so audits catch misconfiguration.
    //   • Permissions-Policy — deny all non-essential browser
    //     capabilities by default; opt back in per-route when needed.
    //   • Content-Security-Policy — kept intentionally permissive at
    //     launch (unsafe-inline for styles/scripts) because the app
    //     bundles inline Tailwind directives and Next.js injects inline
    //     script for hydration. The policy still forbids object/embed,
    //     mixed-content and restricts frame-ancestors to self (replaces
    //     the legacy X-Frame-Options header — CSP frame-ancestors is
    //     the modern, superseding directive). Tighten script-src once
    //     Next 15 nonce support is wired through middleware.
    //
    // Deliberately NOT including:
    //   • HSTS (Strict-Transport-Security) — set by the deployment
    //     platform (Vercel / Cloudflare) at the edge, not by Next; adding
    //     here would conflict if the same header is also emitted edge.
    //   • X-Frame-Options — subsumed by CSP frame-ancestors.
    //   • X-XSS-Protection — deprecated in modern browsers.
    const securityHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Permissions-Policy',
        value: [
          'camera=()',
          'microphone=()',
          'geolocation=()',
          'payment=()',
          'usb=()',
          'bluetooth=()',
          'accelerometer=()',
          'gyroscope=()',
          'magnetometer=()',
        ].join(', '),
      },
      {
        key: 'Content-Security-Policy',
        value: [
          "default-src 'self'",
          // data: for data-URL images (avatars, product photos).
          // blob: for client-generated previews.
          "img-src 'self' data: blob: https:",
          // Styles: self + inline (Tailwind JIT + Next.js injected styles).
          "style-src 'self' 'unsafe-inline'",
          // Scripts: self + inline + eval (Next 15 hydration still uses
          // inline scripts; eval is used by webpack HMR in dev and by
          // certain React internals in prod builds).
          "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
          // Fonts limited to self; adjust when Google Fonts added.
          "font-src 'self' data:",
          // Only same-origin API calls allowed. Service worker uses this
          // host origin; no third-party endpoints.
          "connect-src 'self'",
          // Media: self + blob: (client-generated previews) + data: (small
          // inline clips) + the Google Cloud public demo bucket used by the
          // Live demo seed (Big Buck Bunny / Elephants Dream / Sintel).
          // TODO(demo-hygiene): host demo videos locally under
          // public/demo-seed/live/ and drop the external allowance — the
          // owner-sealed "demo data must be isolated + unmistakable" rule
          // (2026-12-23) wants no third-party demo dependencies.
          "media-src 'self' blob: data: https://storage.googleapis.com",
          // No <frame>/<iframe> embedding into other sites — supersedes
          // the legacy X-Frame-Options: SAMEORIGIN header.
          "frame-ancestors 'self'",
          // No object/embed — blocks legacy plugin vectors.
          "object-src 'none'",
          // Base URI locked to self — prevents <base> injection attacks
          // that would redirect relative URLs to attacker origins.
          "base-uri 'self'",
          // Form submissions constrained to self.
          "form-action 'self'",
        ].join('; '),
      },
    ];

    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [{ key: 'Content-Type', value: 'application/manifest+json' }],
      },
    ];
  },
};

export default nextConfig;
