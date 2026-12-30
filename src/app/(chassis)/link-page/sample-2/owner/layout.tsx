/**
 * Sample 2 — owner-area auth guard.
 *
 * Redirects to /link-page/sample-2/signin?next=<current> when the
 * owner is not signed in. Runs client-side because sample-2 is
 * dev-only and the mock auth state lives in localStorage.
 */
'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  loadOwnerAuth,
  subscribeOwnerAuth,
} from '@/lib/sample-2/ownerAuthState';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';

type GuardState = 'checking' | 'allowed' | 'redirecting';

export default function Sample2OwnerLayout({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<GuardState>('checking');

  useEffect(() => {
    function check() {
      const auth = loadOwnerAuth();
      if (auth.signedIn) {
        setState('allowed');
      } else {
        setState('redirecting');
        const next = encodeURIComponent(
          pathname || '/link-page/sample-2/owner',
        );
        router.replace(`/link-page/sample-2/signin?next=${next}`);
      }
    }
    check();
    const unsub = subscribeOwnerAuth(check);
    return unsub;
  }, [pathname, router]);

  if (state === 'allowed') return <>{children}</>;

  return (
    <Sample2BackgroundLayer>
      <div className="relative mx-auto flex min-h-[60vh] max-w-sm items-center justify-center px-5">
        <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/70 ring-1 ring-inset ring-white/10">
          {state === 'checking' ? 'Checking access…' : 'Redirecting to sign in…'}
        </div>
      </div>
    </Sample2BackgroundLayer>
  );
}
