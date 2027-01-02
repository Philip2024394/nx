-- 0059_nex_social_rollback.sql
-- Reverses 0059_nex_social.sql (review-only; apply only if the
-- forward migration has been applied and needs unwinding).

drop index if exists nex_social_report_open_idx;
drop table if exists nex_social_report;

drop table if exists nex_social_block;

drop index if exists nex_social_invitation_expires_idx;
drop index if exists nex_social_invitation_from_idx;
drop index if exists nex_social_invitation_to_idx;
drop table if exists nex_social_invitation;

drop table if exists nex_social_first_meeting_pref;
drop table if exists nex_social_profile_intent;

drop index if exists nex_social_profile_verified_idx;
drop index if exists nex_social_profile_gender_idx;
drop index if exists nex_social_profile_city_idx;
drop table if exists nex_social_profile;

drop type if exists nex_social_invitation_status;
drop type if exists nex_social_gender;
drop type if exists nex_social_intent;
