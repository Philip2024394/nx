/**
 * /checkout/translator — dev-only payment-simulation page.
 *
 * Honest scope: this build has no Stripe integration. This page
 * reproduces the visual contract of a payment redirect (brief, safe
 * UI; return URL round-trip; activation flag on return) WITHOUT
 * charging anything. When the real integration lands, swap the body
 * for a Checkout session creator and keep the return URL contract
 * identical — the client code in TranslatorDropdown will not need to
 * change.
 *
 * Return contract: on "activate", we bounce back to the `return` query
 * param (default `/inbox`) with `?translator=on`. The destination
 * reads that flag and persists activation client-side.
 */
import Link from 'next/link';
import TranslatorCheckoutForm from './_form';

interface Props {
  searchParams: Promise<{ return?: string }>;
}

export default async function TranslatorCheckoutPage({ searchParams }: Props) {
  const sp = await searchParams;
  const rawReturn = sp.return ?? '/inbox';
  // Only allow in-app returns; protect against open-redirect misuse.
  const safeReturn = rawReturn.startsWith('/') && !rawReturn.startsWith('//') ? rawReturn : '/inbox';

  return (
    <main className="min-h-screen bg-white grid place-items-center px-5 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-ink-100 shadow-xl p-6">
        <header className="flex items-center gap-3 mb-4">
          <span className="w-10 h-10 rounded-xl bg-brand-500 text-white grid place-items-center text-xl font-black shadow-[0_4px_12px_rgba(255,114,0,0.35)]">N</span>
          <div>
            <h1 className="text-base font-bold text-ink-700">NEX secure checkout</h1>
            <p className="text-[11px] text-ink-400">Auto-translate add-on</p>
          </div>
        </header>

        <section className="rounded-xl border border-ink-100 bg-ink-50 p-3 mb-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-700 font-medium">Auto-translate (monthly)</span>
            <span className="font-semibold text-ink-700">£2.99 / mo</span>
          </div>
          <p className="mt-1 text-[11px] text-ink-400 leading-relaxed">
            Two-way auto-translation on every chat. Cancel any time from your account.
          </p>
        </section>

        <div className="rounded-xl bg-brand-500/5 border border-brand-500/20 p-3 text-[11px] text-ink-700 leading-relaxed mb-4">
          <b className="text-brand-600">Dev-build notice:</b> real card processing is not wired in this build.
          Pressing <b>Activate</b> below enables the translator preview with no charge.
        </div>

        <TranslatorCheckoutForm returnTo={safeReturn} />

        <div className="mt-4 text-center">
          <Link href={safeReturn} className="text-xs text-ink-400 hover:text-ink-700">Cancel and go back</Link>
        </div>
      </div>
    </main>
  );
}
