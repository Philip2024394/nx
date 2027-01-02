// NEX Socials — shared types for the /socials surface.
//
// Sealed 2027-01-02. Ported and simplified from nexapp's
// src/lib/nex/discover/_types.ts to live inside D:/nx.
//
// Product shape (owner-sealed 2027-01-02):
//   • Four social intents: dating · friendship · business · activities
//   • A user can hold multiple intents, with per-intent visibility control
//   • First-meeting preferences: public-venue activities users are open to
//   • Invitation-based connection (not "like") with accept/reject
//
// V1 profiles are mock (see _mock_profiles.ts). V2 will read from the
// canonical NX Supabase project (§8 in CLAUDE.md = yhjbhovxzjpfsdktqenb).

export const SOCIAL_INTENTS = [
  'dating',
  'friendship',
  'business',
  'activities',
] as const;

export type SocialIntent = (typeof SOCIAL_INTENTS)[number];

export const INTENT_LABEL: Record<SocialIntent, string> = {
  dating:     'Dating',
  friendship: 'Friendship',
  business:   'Business',
  activities: 'Activities',
};

// Short tagline per intent. Used on the onboarding intent picker and
// the discover-page intent filter.
export const INTENT_TAGLINE: Record<SocialIntent, string> = {
  dating:     'Meet for dates, relationships, or someone to share life with.',
  friendship: 'Make new friends to explore the city and hang out with.',
  business:   'Meet entrepreneurs, partners, and people in your field.',
  activities: 'Find people who love what you love — sports, music, travel.',
};

// First-meeting activities the owner explicitly endorsed. Public venues
// only per the sealed safety rule — private homes and private massages
// are NOT default first-meeting options. We keep them available as
// optional but labelled so they never appear on the default picker.
export const FIRST_MEETING_ACTIVITIES = [
  'coffee',
  'walk',
  'restaurant',
  'lunch',
  'dinner',
  'drinks',
  'cinema',
  'shopping',
  'spa',
  'dancing',
  'concert',
  'sports',
  'gym',
  'travel',
  'networking',
  'office_meeting',
] as const;

export type FirstMeetingActivity = (typeof FIRST_MEETING_ACTIVITIES)[number];

export const ACTIVITY_LABEL: Record<FirstMeetingActivity, string> = {
  coffee:         'Coffee',
  walk:           'Park walk',
  restaurant:     'Restaurant',
  lunch:          'Lunch',
  dinner:         'Dinner',
  drinks:         'Drinks',
  cinema:         'Cinema',
  shopping:       'Shopping',
  spa:            'Spa',
  dancing:        'Dancing',
  concert:        'Concert',
  sports:         'Sports',
  gym:            'Gym',
  travel:         'Travel',
  networking:     'Networking event',
  office_meeting: 'Business meeting',
};

// Curated default first-meeting options per intent (public venues, safe
// for first meetings). The UI still lets the user add their own, but
// the default picker shows this curated set.
export const INTENT_DEFAULT_ACTIVITIES: Record<SocialIntent, FirstMeetingActivity[]> = {
  dating:     ['coffee', 'walk', 'restaurant', 'dinner', 'cinema', 'dancing', 'spa'],
  friendship: ['coffee', 'walk', 'lunch', 'shopping', 'cinema', 'sports', 'concert'],
  business:   ['coffee', 'lunch', 'restaurant', 'networking', 'office_meeting', 'drinks'],
  activities: ['sports', 'gym', 'concert', 'dancing', 'travel', 'cinema', 'drinks'],
};

// A discoverable profile on the NEX Socials surface. V1 is mock data;
// V2 reads from Supabase (see migration draft 00XX_nex_social.sql).
export type SocialProfile = {
  id:                   string;
  first_name:           string;
  age?:                 number;
  city:                 string;
  occupation?:          string;
  business_info?:       string;
  photo_url:            string;
  gender:               'male' | 'female' | 'other';
  online:               boolean;
  verified:             boolean;
  bio?:                 string;
  interests:            string[];
  languages?:           string[];
  /** Intents this profile is visible on. Owner-sealed: per-intent
   *  visibility is user-controlled. Empty = not participating. */
  social_intents:       SocialIntent[];
  /** Activities this profile is open to for a first meeting. */
  first_meeting:        FirstMeetingActivity[];
  /** Coarse distance in km from the current user (v1: stubbed). */
  distance_km?:         number;
};

export type DiscoveryCategory = 'female' | 'everyone' | 'male';

// Invitation — sent from one profile to another proposing a first meeting.
export type Invitation = {
  id:              string;
  from_profile_id: string;
  to_profile_id:   string;
  message:         string;
  proposed_activity: FirstMeetingActivity;
  intent:          SocialIntent;
  sent_at:         string; // ISO timestamp
  status:          'pending' | 'accepted' | 'declined' | 'expired';
  expires_at:      string; // ISO timestamp
};
