"use client";

/**
 * SocialsChatHeaderWrapper
 *
 * Renders the Socials-originated chat header addition — a small
 * dark-red Block button top-right — above the wrapped chat UI. When
 * the user confirms the block, it POSTs to /api/socials/block and
 * routes the user back to /socials (the purge removes this very
 * conversation, so staying on the page would 404).
 *
 * Mounted by `/chat/[conversationId]/page.tsx` when the conversation
 * carries a Socials origin sidecar. When no origin is present, the
 * wrapper renders its children unchanged.
 *
 * Owner-sealed doctrine §6b (project_nex_profile_social_architecture
 * _2027-01-02): "every chat thread that originated from a Socials
 * connection carries a small dark-red icon button in the top-right
 * of the chat header."
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  SocialsBlockButton,
  SocialsBlockModal,
} from "@/components/socials/SocialsBlockModal";

export function SocialsChatHeaderWrapper({
  origin,
  otherPartyUserId,
  otherPartyName,
  children,
}: {
  origin: { intent: "dating" | "friends" | "business" } | null;
  otherPartyUserId: string | null;
  otherPartyName?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Non-Socials conversations render untouched.
  if (!origin || !otherPartyUserId) return <>{children}</>;

  async function confirmBlock() {
    if (busy || !otherPartyUserId) return;
    setBusy(true);
    try {
      await fetch("/api/socials/block", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ userId: otherPartyUserId }),
      });
    } catch {
      /* server error — the user will either see the conversation
         disappear on the next navigation or they can retry */
    } finally {
      setBusy(false);
      setOpen(false);
      // The purge deleted this conversation; send the user back to
      // the Socials landing rather than leaving them on a ghost page.
      router.push("/socials");
    }
  }

  return (
    <div className="relative">
      <div className="absolute right-3 top-3 z-40">
        <SocialsBlockButton
          onClick={() => setOpen(true)}
          title={`Block ${otherPartyName ?? "this user"}`}
        />
      </div>
      {children}
      <SocialsBlockModal
        open={open}
        otherPartyName={otherPartyName}
        onCancel={() => setOpen(false)}
        onConfirmBlock={() => void confirmBlock()}
      />
    </div>
  );
}
