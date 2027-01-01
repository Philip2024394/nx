import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AnalyticsBeacon } from '@/components/hq/AnalyticsBeacon';

export const metadata: Metadata = {
  title: 'NEX',
  description: 'Your personal NEX destination — chat and shop.',
  manifest: '/manifest.webmanifest',
  applicationName: 'NEX',
  // `black-translucent` lets the NEX content extend behind the iOS
  // status bar on a home-screen-launched PWA, so the app owns the
  // full screen height. The sticky header pulls itself clear of the
  // status bar via `env(safe-area-inset-top)` (see globals.css).
  appleWebApp: { capable: true, title: 'NEX', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' }],
    apple: [{ url: '/icons/icon-192.svg' }],
  },
};

// Viewport: `viewport-fit=cover` is the critical bit for full-screen
// PWA mode on devices with notches / rounded corners / home indicators
// — it lets the layout opt into using `env(safe-area-inset-*)` so the
// content can extend into those areas while fixed elements stay clear.
// `maximumScale` is intentionally omitted so users retain accessibility
// zoom; `initialScale: 1` is enough to prevent zoom-on-input-focus on
// iOS without blocking manual zoom.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FF7200',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Preload the phone wallpaper — it's the LCP element on most
         * app-shell routes (welcome, /alex, /clare, PersonalDestination).
         * Serving the WebP (≈248 KB) instead of PNG (≈948 KB) took LCP from
         * 14-28 s down to ~3 s on 4× CPU / 1.6 Mbps throttling; the preload
         * closes the remaining resourceLoadDelay gap that Lighthouse's
         * LCP breakdown highlighted. The `imagesrcset` + `imagetype` pair
         * makes Chrome honour the WebP branch of the `image-set()` we set
         * in globals.css instead of racing the PNG fallback. */}
        <link
          rel="preload"
          as="image"
          href="/nex-wallpaper-phone.png?v=2"
          type="image/png"
          fetchPriority="high"
        />
      </head>
      <body className="font-sans">
        <AnalyticsBeacon />
        {children}
        {/*
         * Service worker registration is production-only.
         *
         * In Next dev, `/_next/static/*` filenames are stable across HMR
         * rebuilds, so a cache-first SW pins the first-seen JS/CSS and
         * masks edits — causing the hydration mismatches we saw on
         * /maya. By skipping registration in dev we keep PWA offline
         * behaviour intact for production builds (where filenames are
         * hashed so pinning is harmless) without fighting stale caches
         * during design work.
         *
         * A second belt-and-braces guard lives in /public/sw.js (the
         * `/_next/*` pathname is carved out of the cache-first catch),
         * so even if an older SW is still registered in a browser from
         * a prior session, its new activation won't trap build assets.
         *
         * In dev we also actively unregister any surviving SW from an
         * earlier session so the current page fully drops cache control.
         */}
        {process.env.NODE_ENV === 'production' ? (
          <script
            dangerouslySetInnerHTML={{
              __html: `
                if ('serviceWorker' in navigator) {
                  window.addEventListener('load', () => {
                    navigator.serviceWorker.register('/sw.js').catch(() => {});
                  });
                }
              `,
            }}
          />
        ) : (
          <script
            dangerouslySetInnerHTML={{
              __html: `
                if ('serviceWorker' in navigator) {
                  navigator.serviceWorker.getRegistrations().then((rs) => {
                    rs.forEach((r) => r.unregister());
                  }).catch(() => {});
                  if (window.caches) {
                    caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
                  }
                }
              `,
            }}
          />
        )}
      </body>
    </html>
  );
}
