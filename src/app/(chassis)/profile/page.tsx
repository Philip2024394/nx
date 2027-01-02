// /profile — My Profile with three tabs (Profile / Socials / Shop).
//
// Owner-sealed 2027-01-02 (project_nex_profile_social_architecture).
// ONE identity, not four. Each tab has its own avatar so the user can
// present differently per context without duplicating accounts.
//
//   · Profile tab — main identity (avatar, name, about) plus
//     auto-setup checkboxes for Live feed and Creator feed.
//   · Socials tab — Social Preferences: 4 intents each independently
//     enabled + own visibility + activity prefs + meeting prefs +
//     invitation availability.
//   · Shop tab — shop-facing avatar + link to existing /me/shop.
//
// v1 persistence: localStorage `nex-profile-v1`. Supabase wiring is a
// separate, owner-gated workstream.

import ProfileClient from "@/components/profile/ProfileClient";

export const dynamic = "force-dynamic";

export default function ProfilePage() {
  return <ProfileClient />;
}
