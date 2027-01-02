"use client";

/**
 * SocialsBlockModal — the "Block this user" confirmation popup for
 * Socials-originating chat threads.
 *
 * Owner-sealed semantics (2027-01-02):
 *   • Blocking removes ALL trace of conversation from BOTH sides —
 *     messages, media, reactions, metadata.
 *   • Blocking prevents any future connection attempt between the
 *     two users (either direction) until the block is lifted.
 *   • The trigger button is a small dark-red icon sitting top-right
 *     of the chat header. The confirm button inside the modal uses
 *     a dark-red "heartbeat" pulsing glow so users feel the weight
 *     of the action before tapping.
 *
 * Scope note: this component is UI-only. The actual
 * purge-both-sides operation is a server-authoritative call on the
 * chat / socials backend and is NOT wired here — callers pass an
 * `onConfirmBlock` handler that should dispatch to that endpoint.
 */

import type { ReactNode } from "react";

export function SocialsBlockModal({
  open,
  otherPartyName,
  onCancel,
  onConfirmBlock,
}: {
  open: boolean;
  /** Display name of the user being blocked — e.g. "Sarah". */
  otherPartyName?: string;
  onCancel: () => void;
  /**
   * Fired when the user confirms Block. Implementers should call the
   * server-side purge endpoint here; the modal does NOT auto-close —
   * callers close it when their server round-trip resolves (so users
   * can see a spinner in place of the label if needed).
   */
  onConfirmBlock: () => void;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="socials-block-modal-title"
      className="fixed inset-0 z-50 grid place-items-center px-4"
      style={{ background: "rgba(2,4,12,0.72)", backdropFilter: "blur(4px)" }}
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[320px] rounded-2xl p-4"
        style={{
          background:
            "linear-gradient(180deg, rgba(24,10,16,0.96) 0%, rgba(10,4,8,0.98) 100%)",
          border: "1px solid rgba(220,38,38,0.45)",
          boxShadow:
            "0 20px 50px -20px rgba(220,38,38,0.55), 0 0 0 1px rgba(255,255,255,0.04)",
        }}
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full"
            style={{
              background:
                "linear-gradient(135deg, rgba(220,38,38,0.85) 0%, rgba(127,10,18,0.95) 100%)",
              color: "#FFFFFF",
              boxShadow: "0 8px 20px -6px rgba(220,38,38,0.75)",
            }}
          >
            <BlockIcon size={18} />
          </span>
          <div className="flex-1">
            <div
              id="socials-block-modal-title"
              className="text-[14px] font-black tracking-tight text-white"
            >
              Block {otherPartyName ?? "this user"}?
            </div>
            <div
              className="mt-1 text-[11.5px] leading-snug"
              style={{ color: "rgba(255,255,255,0.80)" }}
            >
              Blocking this user removes any trace of conversation from both
              sides and prevents any future connection.
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-3 py-2.5 text-[12px] font-bold"
            style={{
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.14)",
              color: "rgba(255,255,255,0.88)",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirmBlock}
            className="socials-block-heartbeat rounded-xl px-3 py-2.5 text-[12px] font-black text-white"
            style={{
              background:
                "linear-gradient(135deg, #7F0A12 0%, #3D0408 100%)",
              border: "1px solid rgba(255,80,90,0.6)",
            }}
          >
            Block
          </button>
        </div>
      </div>

      {/* Heartbeat pulse — dark-red outer glow on the Block button.
          Keyframes animate the box-shadow between a tight glow and a
          wider bloom so the button reads as "live" without being
          frantic. `ease-in-out` + 1.4s cycle matches a slow heartbeat. */}
      <style jsx global>{`
        @keyframes socialsBlockHeartbeat {
          0%,
          100% {
            box-shadow:
              0 0 0 0 rgba(220, 38, 38, 0.55),
              0 8px 22px -10px rgba(220, 38, 38, 0.65);
          }
          50% {
            box-shadow:
              0 0 0 6px rgba(220, 38, 38, 0.15),
              0 12px 28px -8px rgba(220, 38, 38, 0.85);
          }
        }
        .socials-block-heartbeat {
          animation: socialsBlockHeartbeat 1.4s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}

/**
 * SocialsBlockButton — the small dark-red icon button that sits
 * top-right of a Socials chat header and opens the confirmation
 * modal. Callers pass the `onClick` to flip their modal state.
 */
export function SocialsBlockButton({
  onClick,
  title = "Block user",
}: {
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={title}
      title={title}
      className="grid h-8 w-8 place-items-center rounded-full transition-transform active:scale-[0.92]"
      style={{
        background:
          "linear-gradient(135deg, rgba(220,38,38,0.85) 0%, rgba(127,10,18,0.95) 100%)",
        color: "#FFFFFF",
        border: "1px solid rgba(255,80,90,0.55)",
        boxShadow:
          "0 4px 12px -4px rgba(220,38,38,0.7), inset 0 1px 0 rgba(255,255,255,0.08)",
      }}
    >
      <BlockIcon size={14} />
    </button>
  );
}

function BlockIcon({ size = 16 }: { size?: number }): ReactNode {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 5.6l12.8 12.8" />
    </svg>
  );
}
