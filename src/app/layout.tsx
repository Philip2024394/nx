import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NEX',
  description: 'Your personal NEX destination — chat and shop.',
  manifest: '/manifest.webmanifest',
  applicationName: 'NEX',
  appleWebApp: { capable: true, title: 'NEX', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' }],
    apple: [{ url: '/icons/icon-192.svg' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#FF7200',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">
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
