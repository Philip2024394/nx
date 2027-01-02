/**
 * chatOpeners — per-intent opener messages for the "Chat first" flow.
 *
 * Owner directive 2027-01-02:
 *   When two users connect and at least one of them has "Chat first"
 *   as their meeting preference, NEX opens a chat between them and
 *   seeds it with the FIRST message — so neither side has to cold-
 *   open. The opener is randomised from a per-intent list so NEX
 *   doesn't feel scripted.
 *
 * Tone targets:
 *   · dating   → relaxed, curious, never transactional.
 *   · friends  → casual, low-pressure, conversational.
 *   · business → focused, professional, time-respecting.
 *
 * Non-immediate-repeat rule:
 *   `pickOpener` keeps a module-scoped "last index used" per intent so
 *   the same line never fires twice in a row within the same session.
 *   After a browser reload the history resets — that's fine; the
 *   intent is to avoid the "NEX always says this" feel inside one
 *   session, not to guarantee lifetime uniqueness.
 */

export type OpenerIntent = "dating" | "friends" | "business";

export const CHAT_OPENERS: Record<OpenerIntent, readonly string[]> = {
  dating: [
    "Hey — thanks for connecting. How are you?",
    "Hey, great to chat and get to know a bit about each other before we meet.",
    "Profile looks great — tell me a little about you and where you're from?",
    "Really nice to connect. What's made you smile today?",
    "Thanks for the connection. What are you normally up to on a weekend?",
    "Hey! How's your day going so far?",
    "Nice to meet you — what kind of things do you enjoy doing?",
  ],
  friends: [
    "Hey! Nice to connect. What are you up to this week?",
    "Thanks for the connect — anything good planned?",
    "Hey — what brings you to NEX?",
    "Hi! Always good to meet new people. What's your thing?",
    "Hey, how's your day going?",
    "Nice to connect. What sort of stuff do you usually get into?",
  ],
  business: [
    "Hi — thanks for connecting. What are you working on right now?",
    "Good to connect. What kind of collaboration are you open to?",
    "Thanks for the connect. Are you based locally or further afield?",
    "Hi — what does your business focus on these days?",
    "Good to meet you. What's the biggest thing on your plate right now?",
    "Thanks for connecting — where are you based?",
  ],
};

// Module-scoped session history: last opener index used per intent.
// Cleared on reload. `null` = no opener picked yet this session.
const lastIndex: Record<OpenerIntent, number | null> = {
  dating: null,
  friends: null,
  business: null,
};

/**
 * Pick a random opener for the given intent. Guarantees the chosen
 * line is not the same one that was used immediately before (within
 * this session) unless the list has only one entry.
 *
 * Callers should treat the return value as a new chat seed, NOT as
 * a user-authored message — the discovery/chat surface is expected
 * to display it as the first message from the initiating party.
 */
export function pickOpener(intent: OpenerIntent): string {
  const list = CHAT_OPENERS[intent];
  if (list.length === 0) return "";
  if (list.length === 1) return list[0] ?? "";

  const previous = lastIndex[intent];
  let next = Math.floor(Math.random() * list.length);
  if (previous !== null && next === previous) {
    // Deterministic step to the next index on collision — avoids
    // an infinite loop and still reads as random to the user.
    next = (next + 1) % list.length;
  }
  lastIndex[intent] = next;
  return list[next] ?? "";
}
