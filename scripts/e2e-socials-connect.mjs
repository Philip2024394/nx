#!/usr/bin/env node
// Two-session E2E probe for the Socials connect + block workstream.
//
// Drives two independent session cookies (A and B) against the running
// dev server and asserts every step of the
// Discover → Connect → Chat → Block loop documented in
// project_nx_socials_connection_chat_workstream.
//
// Run:   node scripts/e2e-socials-connect.mjs
// Env:   BASE_URL (default http://localhost:3000)

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

/** Crude cookie jar keyed by session. */
function makeJar() {
  const cookies = new Map();
  return {
    headers(extra = {}) {
      const cookie = [...cookies.entries()]
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
      return {
        ...extra,
        origin: BASE,
        ...(cookie ? { cookie } : {}),
      };
    },
    absorb(res) {
      const setCookie =
        res.headers.getSetCookie?.() ?? res.headers.raw?.()["set-cookie"] ?? [];
      const list = Array.isArray(setCookie)
        ? setCookie
        : typeof setCookie === "string"
        ? [setCookie]
        : [];
      for (const line of list) {
        const [kv] = line.split(";");
        const [k, ...rest] = kv.split("=");
        if (!k || rest.length === 0) continue;
        cookies.set(k.trim(), rest.join("=").trim());
      }
    },
  };
}

async function req(jar, method, path, body, extra = {}) {
  const headers = jar.headers({
    "content-type": body ? "application/json" : undefined,
    ...extra,
  });
  // Strip content-type when no body so GETs stay clean.
  if (!body) delete headers["content-type"];
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  jar.absorb(res);
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, body: json };
}

function expect(name, cond, ctx = "") {
  const mark = cond ? "PASS" : "FAIL";
  console.log(`  [${mark}] ${name}${ctx ? " — " + ctx : ""}`);
  if (!cond) process.exitCode = 1;
}

async function main() {
  console.log(`E2E probe against ${BASE}`);

  const A = makeJar();
  const B = makeJar();

  // --- Identity bootstrap ---
  // Next dev quirk: on the FIRST request for a new cookie, the session
  // reader can't see the cookie that middleware is about to mint in the
  // same response, so it serves a "transient-*" user row. The cookie
  // issued by r1 then resolves stably on r2 onward. Burn one warm-up
  // call per jar so the identity we use below is the real one.
  const warmA = await req(A, "GET", "/api/session");
  const warmB = await req(B, "GET", "/api/session");
  expect("session bootstraps A", warmA.status === 200, `status=${warmA.status}`);
  expect("session bootstraps B", warmB.status === 200, `status=${warmB.status}`);
  const idA = await req(A, "GET", "/api/session");
  const idB = await req(B, "GET", "/api/session");
  const userA = idA.body?.user?.id;
  const userB = idB.body?.user?.id;
  expect("distinct user IDs", userA && userB && userA !== userB, `${userA} vs ${userB}`);

  // --- Block-then-connect baseline: no existing state ---
  const resetPrefsA = await req(A, "PUT", "/api/profile/social-preferences", {
    live:     { enabled: false, visible: true,  activities: [], meeting: "public", availability: "open" },
    business: { enabled: false, visible: true,  activities: [], meeting: "public", availability: "open" },
    dating:   { enabled: false, visible: true,  activities: [], meeting: "public", availability: "open" },
    friends:  { enabled: false, visible: true,  activities: [], meeting: "public", availability: "open" },
  });
  expect("A can PUT preferences", resetPrefsA.status === 200);

  // --- B has friends intent disabled → connect should refuse ---
  const denyConnect = await req(A, "POST", "/api/socials/connect", {
    userId: userB,
    intent: "friends",
  });
  expect(
    "connect refused when target intent disabled",
    denyConnect.status === 403 && denyConnect.body?.error === "intent_disabled",
    `status=${denyConnect.status} body=${JSON.stringify(denyConnect.body)}`,
  );

  // --- B enables friends ---
  const enableB = await req(B, "PUT", "/api/profile/social-preferences", {
    live:     { enabled: false, visible: true,  activities: [], meeting: "public", availability: "open" },
    business: { enabled: false, visible: true,  activities: [], meeting: "public", availability: "open" },
    dating:   { enabled: false, visible: true,  activities: [], meeting: "public", availability: "open" },
    friends:  { enabled: true,  visible: true,  activities: ["Coffee and conversation"], meeting: "online", availability: "open" },
  });
  expect("B can enable friends intent", enableB.status === 200);

  // --- A connects to B on friends ---
  const connect1 = await req(A, "POST", "/api/socials/connect", {
    userId: userB,
    intent: "friends",
  });
  expect(
    "connect succeeds when intent enabled",
    connect1.status === 200 && !!connect1.body?.conversationId,
    `status=${connect1.status}`,
  );
  const convoId = connect1.body?.conversationId;
  const opener1 = connect1.body?.openerPreview;
  expect("opener included", typeof opener1 === "string" && opener1.length > 0, opener1 ?? "");

  // --- Idempotency: second connect collapses to the same conversation ---
  const connect2 = await req(A, "POST", "/api/socials/connect", {
    userId: userB,
    intent: "friends",
  });
  expect(
    "connect is idempotent on retry",
    connect2.body?.conversationId === convoId,
    `${connect2.body?.conversationId} vs ${convoId}`,
  );

  // --- B sees the conversation in their messages ---
  const msgsForB = await req(B, "GET", `/api/messages?conversationId=${convoId}`);
  expect(
    "B can read the conversation",
    msgsForB.status === 200 && Array.isArray(msgsForB.body?.messages),
    `status=${msgsForB.status}`,
  );
  const msgCountBeforeReply = msgsForB.body?.messages?.length ?? 0;
  expect(
    "opener present exactly once after idempotent retry",
    msgCountBeforeReply === 1,
    `count=${msgCountBeforeReply}`,
  );

  // --- B replies via the message-scoped reply endpoint. Sealed
  //     2027-01-02: addReplyMessageTransactional now degrades to the
  //     JSON store when the insert_message RPC is absent, matching
  //     its sibling primitives. Re-asserts B (the target) can post
  //     INTO the owner=B / visitor=A conversation without owning it
  //     from /api/messages' perspective. ---
  const openerMsgId = msgsForB.body?.messages?.[0]?.id;
  const reply = await req(B, "POST", `/api/messages/${openerMsgId}/reply`, {
    body: "Hey! Thanks for reaching out.",
  });
  expect(
    "B can reply via /api/messages/:id/reply",
    reply.status === 200 && reply.body?.message?.conversationId === convoId,
    `status=${reply.status} convoId=${reply.body?.message?.conversationId}`,
  );

  // --- A sees both opener + reply in the SAME conversation ---
  const msgsForA = await req(A, "GET", `/api/messages?conversationId=${convoId}`);
  const totalForA = msgsForA.body?.messages?.length ?? 0;
  expect("A sees opener + reply", totalForA === 2, `count=${totalForA}`);

  // --- A follows up (proves conversation reuse + gives the block
  //     test ≥2 messages to purge) ---
  const followup = await req(A, "POST", "/api/messages", {
    ownerUserId: userB,
    body: "And a follow-up before the block test.",
  });
  expect(
    "A can post a follow-up into the same conversation",
    followup.status === 200 && followup.body?.conversation?.id === convoId,
    `status=${followup.status} convoId=${followup.body?.conversation?.id}`,
  );

  // --- B blocks A ---
  const block = await req(B, "POST", "/api/socials/block", { userId: userA });
  expect(
    "B can block A",
    block.status === 200 && block.body?.ok === true,
    `status=${block.status} body=${JSON.stringify(block.body)}`,
  );
  expect(
    "block purged conversation",
    (block.body?.purgedConversations ?? 0) >= 1,
    `purgedConvos=${block.body?.purgedConversations}`,
  );
  expect(
    "block purged messages",
    (block.body?.purgedMessages ?? 0) >= 2,
    `purgedMsgs=${block.body?.purgedMessages}`,
  );

  // --- A can no longer see the conversation ---
  const postBlockA = await req(A, "GET", `/api/messages?conversationId=${convoId}`);
  expect(
    "conversation is gone for A after block",
    postBlockA.status === 404 || postBlockA.status === 403,
    `status=${postBlockA.status}`,
  );

  // --- A cannot re-connect ---
  const reconnect = await req(A, "POST", "/api/socials/connect", {
    userId: userB,
    intent: "friends",
  });
  expect(
    "A cannot re-connect after block",
    reconnect.status === 403 && reconnect.body?.error === "blocked",
    `status=${reconnect.status} body=${JSON.stringify(reconnect.body)}`,
  );

  // --- A cannot first-contact via /api/messages ---
  const firstContact = await req(A, "POST", "/api/messages", {
    ownerUserId: userB,
    body: "can we talk?",
  });
  expect(
    "A cannot first-contact via /api/messages after block",
    firstContact.status === 403 && firstContact.body?.error === "blocked",
    `status=${firstContact.status} body=${JSON.stringify(firstContact.body)}`,
  );

  console.log("\nDone.");
}

main().catch((err) => {
  console.error("Probe crashed:", err);
  process.exit(2);
});
