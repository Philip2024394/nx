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
  themeColor: '#4F46E5',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">
        {children}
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
      </body>
    </html>
  );
}
