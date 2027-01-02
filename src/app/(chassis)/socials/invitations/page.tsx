// NEX Socials — /socials/invitations.
//
// Sealed 2027-01-02. The invitation inbox. V1 reads invitations sent
// by the current device from localStorage (the FloatingUniverseClient
// writes there on "Send Invitation"). V2 will read from Supabase and
// paint both sent and received invitations, with accept/decline
// primary actions flipping the status and opening the NX Chat thread.

import InvitationsClient from "@/components/socials/InvitationsClient";

export const dynamic = "force-dynamic";

export default function SocialsInvitationsPage() {
  return <InvitationsClient />;
}
