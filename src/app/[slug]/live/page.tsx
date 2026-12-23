/**
 * /[slug]/live — a creator's NEX Live content + Connect entry point.
 *
 * ADDITIVE ROUTE. Deliberately kept OUT of PersonalDestination to
 * avoid interfering with other-Claude work on the shared component.
 * Owner directive: "Public creator profiles connect to: NEX identity,
 * NEX Link Page, NEX Shop (where available), Public NEX Live content,
 * Connect request." This route is the Public NEX Live content slot.
 */
import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getUserBySlug } from '@/lib/data/store';
import { getVisitorOrNull } from '@/lib/session/session';
import { ensureLoaded, listPostsByCreator } from '@/lib/live/store';
import { ConnectButton } from '@/components/live/ConnectButton';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import { getDemoCreatorBySlug } from '@/lib/live/demo/registry';
import { seedDemoPostsOnce } from '@/lib/live/demo/seed';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const realCreator = await getUserBySlug(slug);
  const demoCreator = !realCreator && isDemoEnabled() ? getDemoCreatorBySlug(slug) : null;
  const creator = realCreator ?? demoCreator;
  if (!creator) return { title: 'NEX Live' };
  return { title: `${creator.displayName} on NEX Live` };
}

export default async function CreatorLivePage({ params }: Params) {
  const { slug } = await params;
  const realCreator = await getUserBySlug(slug);
  const demoCreator = !realCreator && isDemoEnabled() ? getDemoCreatorBySlug(slug) : null;
  const creator = realCreator ?? demoCreator;
  if (!creator) return notFound();
  if (realCreator && realCreator.state !== 'claimed') return notFound();
  await ensureLoaded();
  if (isDemoEnabled()) await seedDemoPostsOnce();
  const viewer = await getVisitorOrNull();
  const isOwner = viewer?.id === creator.id;

  const all = await listPostsByCreator(creator.id, { onlyPublished: true });
  // Only public posts show up on the public creator-live page (plus
  // every post when the owner is viewing their own page).
  const visible = all.filter((p) => isOwner || p.audience === 'public');

  return (
    <div className="mx-auto min-h-screen max-w-3xl bg-white px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {creator.profileImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={creator.profileImage} alt="" className="h-12 w-12 rounded-full object-cover" />
          ) : (
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-700">
              {creator.displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div>
            <h1 className="text-lg font-semibold text-gray-900">{creator.displayName}</h1>
            <p className="text-xs text-gray-500">
              <Link href={`/${creator.slug ?? creator.nexId}`} prefetch={false} className="hover:underline">Profile</Link>
              {' · '}
              <Link href="/live" prefetch={false} className="hover:underline">NEX Live</Link>
            </p>
          </div>
        </div>
        {!isOwner && (
          <ConnectButton recipientUserId={creator.id} isClaimed={viewer?.state === 'claimed'} />
        )}
      </header>

      {visible.length === 0 ? (
        <p className="mt-10 text-sm text-gray-500">No Live posts yet.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {visible.map((p) => (
            <li key={p.id} className="relative aspect-[9/16] overflow-hidden rounded-lg bg-gray-100">
              <Link href={`/live/${p.id}`} prefetch={false} className="block h-full w-full">
                {p.kind === 'video' && p.media.src && (
                  <video
                    src={p.media.src}
                    poster={p.media.posterSrc ?? undefined}
                    className="h-full w-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                  />
                )}
                {p.kind === 'image' && p.media.src && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={p.media.src} alt={p.caption ?? ''} className="h-full w-full object-cover" loading="lazy" />
                )}
                {p.kind === 'text' && (
                  <div
                    className="flex h-full w-full items-center justify-center p-3 text-center text-xs font-medium"
                    style={{ backgroundColor: p.media.backgroundColor ?? '#111', color: '#fff' }}
                  >
                    {p.caption?.slice(0, 160)}
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-2 text-[11px] text-white">
                  ♥ {p.likeCount} · 💬 {p.commentCount}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <footer className="mt-10 border-t border-gray-100 pt-4 text-xs text-gray-500">
        Sending a Connect request never adds anyone to your contacts. Only acceptance creates a contact.
      </footer>
    </div>
  );
}
