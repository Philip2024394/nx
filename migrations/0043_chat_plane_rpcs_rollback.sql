-- =====================================================================
-- Migration 0043 ROLLBACK — Chat-plane RPCs
-- =====================================================================
-- Status: REVIEW ONLY. NOT APPLIED.
--
-- Reverses migrations/0043_chat_plane_rpcs.sql.
--
-- NON-DESTRUCTIVE
-- ----------------
-- Dropping these functions does not affect existing conversations,
-- messages or reactions. However, src/lib/chat/transactional.ts
-- wrappers that call these RPCs will fail when invoked. Ensure the
-- application layer's dispatcher falls back to JSON before applying
-- this rollback.
-- =====================================================================

begin;

-- REVIEW ONLY — do not apply without owner authorisation naming this file.
drop function if exists mark_conversation_read(text, uuid, timestamptz);
drop function if exists update_conversation_status(text, uuid, text, timestamptz);
drop function if exists add_message_reaction(text, uuid, text, timestamptz);
drop function if exists remove_message_reaction(text, uuid, text);

commit;

-- END OF 0043_chat_plane_rpcs_rollback.sql
