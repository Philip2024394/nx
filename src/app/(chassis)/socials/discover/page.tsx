// NEX Socials — /socials/discover (floating profile universe).
//
// Sealed 2027-01-02. Full-viewport immersive experience; the shared
// GlobalFooter is hidden on this route via footerVisibility OVERRIDES
// so the drifting depth-layered cards own the full phone screen.
//
// Server component entry; FloatingUniverseClient owns interactivity.
// `?intent=dating|friendship|business|activities` preselects the
// intent-filter pill so the four home tiles can route directly here.

import { FloatingUniverseClient } from "@/components/socials/FloatingUniverseClient";
import { SOCIAL_INTENTS, type SocialIntent } from "@/components/socials/_types";

export const dynamic = "force-dynamic";

type Search = Promise<{ intent?: string }>;

function parseIntent(raw: string | undefined): SocialIntent | null {
  if (!raw) return null;
  return (SOCIAL_INTENTS as readonly string[]).includes(raw)
    ? (raw as SocialIntent)
    : null;
}

export default async function SocialsDiscoverPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  const { intent } = await searchParams;
  const initialIntent = parseIntent(intent);
  return <FloatingUniverseClient initialIntent={initialIntent} />;
}
