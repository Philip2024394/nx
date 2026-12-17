import { getOrCreateVisitor } from '@/lib/session/session';
import PlansClient from '@/components/PlansClient';

export const dynamic = 'force-dynamic';

export default async function PlansPage() {
  const me = await getOrCreateVisitor();
  return (
    <main className="min-h-screen max-w-md mx-auto bg-white/60 backdrop-blur-sm px-5 py-8">
      <h1 className="text-2xl font-bold">Shop Plan</h1>
      <p className="mt-2 text-sm text-ink-400">
        Your free shop includes five published products. Upgrade to publish more.
      </p>
      <PlansClient isGuest={me.state === 'guest'} />
      <p className="mt-6 text-[11px] text-ink-400">
        Prices shown reflect the owner-approved pricing requirement. Billing is <strong>not live</strong> in this build
        — no charges are taken without separate owner approval.
      </p>
    </main>
  );
}
