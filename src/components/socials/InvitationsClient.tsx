"use client";

// NEX Socials — InvitationsClient.
//
// V1 reads sent-invitation records from localStorage (the same key
// FloatingUniverseClient writes to when the user sends an invitation).
// This gives the owner an end-to-end loop they can feel on-device
// without any backend: Discover → Select → Send → appears in Inbox.
//
// V2 will replace this with a server-fetched query against Supabase
// (table nex_social_invitation, see migration draft).

import { useEffect, useState } from "react";
import Link from "next/link";
import { MOCK_SOCIAL_PROFILES } from "./_mock_profiles";
import { ACTIVITY_LABEL, INTENT_LABEL, type FirstMeetingActivity, type SocialIntent } from "./_types";

const INVITATION_LS_KEY = "nex-social-invitations-v1";

type SentInvitation = {
  id: string;
  to_profile_id: string;
  to_first_name: string;
  intent: SocialIntent;
  proposed_activity: FirstMeetingActivity;
  sent_at: string;
  status: "pending" | "accepted" | "declined" | "expired";
  expires_at: string;
};

export default function InvitationsClient() {
  const [items, setItems] = useState<SentInvitation[] | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(INVITATION_LS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      setItems(Array.isArray(parsed) ? parsed : []);
    } catch {
      setItems([]);
    }
  }, []);

  const clear = () => {
    try {
      window.localStorage.removeItem(INVITATION_LS_KEY);
    } catch {
      // ignore
    }
    setItems([]);
  };

  return (
    <div
      className="flex min-h-screen flex-col sm:min-h-full"
      style={{
        backgroundImage:
          "radial-gradient(ellipse at top, #FFF4EC 0%, #FFE8D5 35%, #FFDAB8 70%, #FFC898 100%)",
      }}
    >
      <header className="px-5 pt-6 pb-2">
        <Link
          href="/socials"
          className="text-[11.5px] font-bold"
          style={{ color: "#B44100" }}
        >
          ← Back
        </Link>
        <div className="mt-2 flex items-end justify-between gap-3">
          <h1
            className="text-[22px] font-black leading-tight tracking-tight"
            style={{ color: "#141416" }}
          >
            Invitations
          </h1>
          {items && items.length > 0 && (
            <button
              type="button"
              onClick={clear}
              className="text-[11px] font-bold"
              style={{ color: "#6B7280" }}
            >
              Clear all
            </button>
          )}
        </div>
        <p className="mt-1 text-[12.5px]" style={{ color: "#374151" }}>
          Invitations you have sent from this device. V1 preview —
          responses will appear here once the backend is live.
        </p>
      </header>

      <section className="px-4 pt-3">
        {items == null && (
          <p className="px-2 text-[12px]" style={{ color: "#6B7280" }}>
            Loading…
          </p>
        )}

        {items != null && items.length === 0 && (
          <div
            className="rounded-xl p-5 text-center"
            style={{
              background: "rgba(255,255,255,0.88)",
              border: "1px solid rgba(15,17,21,0.06)",
            }}
          >
            <div
              className="text-[13px] font-bold"
              style={{ color: "#141416" }}
            >
              No invitations yet
            </div>
            <div
              className="mt-1 text-[11.5px]"
              style={{ color: "#374151" }}
            >
              Send your first invitation from the Discover screen.
            </div>
            <Link
              href="/socials/discover"
              className="mt-3 inline-flex items-center justify-center rounded-full px-4 py-2 text-[12px] font-black"
              style={{
                background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
                color: "#FFFFFF",
              }}
            >
              Go to Discover
            </Link>
          </div>
        )}

        {items != null && items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {items.map((inv) => {
              const target = MOCK_SOCIAL_PROFILES.find(
                (p) => p.id === inv.to_profile_id,
              );
              return (
                <li
                  key={inv.id}
                  className="flex items-center gap-3 rounded-xl p-3"
                  style={{
                    background: "rgba(255,255,255,0.92)",
                    border: "1px solid rgba(15,17,21,0.06)",
                  }}
                >
                  <span
                    className="grid h-12 w-12 flex-shrink-0 place-items-center overflow-hidden rounded-full"
                    style={{ background: "#F3F4F6", border: "2px solid #FFFFFF" }}
                  >
                    {target?.photo_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={target.photo_url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-[13px] font-black"
                      style={{ color: "#141416" }}
                    >
                      {inv.to_first_name}
                    </div>
                    <div
                      className="truncate text-[11px]"
                      style={{ color: "#374151" }}
                    >
                      {INTENT_LABEL[inv.intent]} · {ACTIVITY_LABEL[inv.proposed_activity]}
                    </div>
                    <div
                      className="truncate text-[10px]"
                      style={{ color: "#6B7280" }}
                    >
                      Sent {new Date(inv.sent_at).toLocaleString()}
                    </div>
                  </div>
                  <span
                    className="flex-shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest"
                    style={{
                      background:
                        inv.status === "accepted"
                          ? "#DCFCE7"
                          : inv.status === "declined"
                            ? "#FEE2E2"
                            : "#FFF4EC",
                      color:
                        inv.status === "accepted"
                          ? "#065F46"
                          : inv.status === "declined"
                            ? "#991B1B"
                            : "#B44100",
                    }}
                  >
                    {inv.status}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
