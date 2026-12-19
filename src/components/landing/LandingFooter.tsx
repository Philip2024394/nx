/**
 * LandingFooter — shared footer for public NEX pages.
 *
 * Previously the landing-page footer was inlined inside
 * `src/app/page.tsx`. This file lifts the same markup out so other
 * public surfaces (Door Knocker, future promotional pages) can mount
 * the same visual footer without duplicating the markup.
 *
 * The footer displays a tiny visitor chip ("You: <nexId> · <state>")
 * which mirrors the behaviour on the landing page. The component is
 * an async server component and resolves the visitor itself so a
 * caller can drop it in with no props.
 */
import Link from 'next/link';
import { getOrCreateVisitor } from '@/lib/session/session';

export default async function LandingFooter() {
  const visitor = await getOrCreateVisitor();

  return (
    <footer className="relative pt-14 pb-10 px-5 sm:px-8 border-t border-ink-100/70 bg-white/70 backdrop-blur">
      <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-8 text-[13px]">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-brand-500 text-white grid place-items-center text-sm font-black">
              N
            </span>
            <span className="font-black tracking-tight text-ink-900">NEX</span>
          </div>
          <p className="mt-3 text-ink-400 leading-relaxed">
            Your personal destination for chat, shopping and connections.
          </p>
        </div>
        <FooterCol
          title="Product"
          links={[
            { label: 'Explore a NEX', href: '/alex' },
            { label: 'Your inbox', href: '/inbox' },
            { label: 'Door Knocker', href: '/door-knocker' },
          ]}
        />
        <FooterCol
          title="Your NEX"
          links={[
            { label: 'Sign in / claim', href: '/claim' },
            { label: 'Packages', href: '/packages' },
            { label: 'Offers', href: '/offers' },
          ]}
        />
      </div>
      <div className="max-w-6xl mx-auto mt-10 pt-6 border-t border-ink-100/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-ink-400">
        <div>© {new Date().getFullYear()} NEX. All rights reserved.</div>
        <div className="font-mono">
          You: <span className="text-ink-700">{visitor.nexId}</span> · {visitor.state}
        </div>
      </div>
    </footer>
  );
}

/**
 * Three-link vertical footer column. Kept local to LandingFooter so
 * the public surface's markup stays self-contained.
 */
function FooterCol({
  title,
  links,
}: {
  title: string;
  links: ReadonlyArray<{ label: string; href: string }>;
}) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.18em] font-bold text-ink-700">
        {title}
      </div>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="text-ink-700 hover:text-brand-600 underline underline-offset-4 decoration-ink-200 hover:decoration-brand-500"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
