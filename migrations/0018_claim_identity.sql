-- NEX migration 0018 — Claim identity: recoverable handle fields.
--
-- STATUS: AUTHORED, NOT APPLIED. Do not run without explicit owner authorisation.
--
-- Scope: extend users with the recoverable-handle fields required by Hire v1
-- guest continuity (CREATOR-SERVICES-FINAL-RECONCILIATION §3):
--   * email_hash — lowercase-trimmed-email → sha256. Used for duplicate
--     detection and recovery lookup without storing plaintext at rest.
--   * email_verified_at — set when OTP verification completes. Hire gate.
--
-- Plaintext email, when stored, lives in a separate table user_private_contact
-- with stricter RLS, so a leak of the users table does not leak contact PII.
--
-- The OTP delivery mechanism is a separate concern (blocked on provider
-- choice S-15). This migration only establishes the schema.
--
-- Depends on: 0001_init.sql (users).
--
-- Governance: not applied by this file. Supabase Auth is not enabled by this
-- migration. HMAC cookie session continues to operate.

create extension if not exists pgcrypto;

alter table if exists users
  add column if not exists email_hash text,
  add column if not exists email_verified_at timestamptz;

create unique index if not exists idx_users_email_hash
  on users (email_hash)
  where email_hash is not null;

-- =============================================================================
-- Private contact table
-- =============================================================================

create table if not exists user_private_contact (
  user_id uuid primary key references users(id) on delete cascade,
  email_cipher bytea,              -- optional symmetric-encrypted email
  email_plaintext text,            -- plaintext email, if the owner chooses
                                    -- plaintext at rest; one of the two columns
                                    -- is used, not both
  phone_plaintext text,            -- reserved for future (not used in Hire v1)
  updated_at timestamptz not null default now()
);

comment on table user_private_contact is
  'Contact PII (email, phone) separated from the main users table so that a '
  'leak of users does not leak contact PII. RLS is stricter here (see 0022).';

-- =============================================================================
-- OTP challenge table (schema only — no delivery wired)
-- =============================================================================
--
-- Each challenge represents one OTP send attempt. verified_at marks a
-- successful proof. Expired challenges are reaped by a scheduled job.

create table if not exists email_otp_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  email_hash text not null,
  code_hash text not null,         -- sha256 of the 6-digit code
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  verified_at timestamptz,
  attempts int not null default 0,
  max_attempts int not null default 5
);

create index if not exists idx_email_otp_user
  on email_otp_challenges (user_id, issued_at desc);

create index if not exists idx_email_otp_expiry
  on email_otp_challenges (expires_at)
  where verified_at is null;
