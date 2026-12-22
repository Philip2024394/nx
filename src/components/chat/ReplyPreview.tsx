'use client';

/**
 * ReplyPreview — quote strip rendered ABOVE a message's body when that
 * message was sent as a reply to another message in the same conversation.
 *
 * The strip uses the denormalised `replyToPreview` on the message record,
 * so it still renders even if the original has since been soft-deleted
 * for everyone — the preview falls back to "Message deleted" in that case.
 */

export interface ReplyPreviewData {
  senderUserId: string;
  bodyPreview: string;
  createdAt: string;
}

export default function ReplyPreview({
  preview,
  targetDeleted,
  authorName,
  onJumpTo,
}: {
  preview: ReplyPreviewData;
  /** Set true when the referenced message has been deleted for everyone. */
  targetDeleted?: boolean;
  /** Display name for the preview's `senderUserId` (resolved by caller). */
  authorName: string;
  /** Optional "jump to original" affordance. The caller is responsible
   *  for the scroll/highlight behaviour. */
  onJumpTo?: () => void;
}) {
  const body = targetDeleted ? 'Message deleted' : preview.bodyPreview;
  const content = (
    <div className="pl-2 border-l-2 border-brand-400/60 bg-brand-50/40 rounded-r px-2 py-1 text-[12px] text-ink-700">
      <div className="font-semibold text-[11px] text-brand-700">{authorName}</div>
      <div className={`${targetDeleted ? 'italic text-ink-500' : ''} truncate`}>{body}</div>
    </div>
  );
  if (onJumpTo) {
    return (
      <button type="button" onClick={onJumpTo} className="block w-full text-left mb-1 focus:outline-none focus:ring-2 focus:ring-brand-500 rounded-r">
        {content}
      </button>
    );
  }
  return <div className="mb-1">{content}</div>;
}
