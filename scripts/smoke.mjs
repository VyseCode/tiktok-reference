#!/usr/bin/env node
/** HTTP smoke matrix for Pulse. Cookie-jar fetch; exits non-zero on first failure. */
const BASE = process.env.BASE_URL || "http://127.0.0.1:4006";

let cookie = "";
let passed = 0;

function assert(cond, label, extra = "") {
  if (!cond) {
    console.error(`FAIL: ${label} ${extra}`);
    process.exit(1);
  }
  passed++;
  console.log(`ok ${passed} - ${label}`);
}

async function req(method, path, body, useCookie = true) {
  const headers = { "Content-Type": "application/json" };
  if (useCookie && cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) {
    const m = setCookie.match(/pulse_session=([^;]+)/);
    if (m) cookie = `pulse_session=${m[1]}`;
    if (/pulse_session=;/.test(setCookie) || /pulse_session=\s*;/i.test(setCookie)) cookie = "";
  }
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* keep null */ }
  return { status: res.status, json, text, headers: res.headers };
}

function assertNoLeak(text, label) {
  for (const needle of ["passwordHash", "JWT_SECRET", "MONGODB_URI", "bcrypt", "at Mongo", "node_modules"]) {
    assert(!text.includes(needle), `${label}: no leakage of ${needle}`);
  }
}

async function main() {
  // health
  let r = await req("GET", "/api/health", undefined, false);
  assert(r.status === 200 && r.json?.ok === true, "health 200");

  // me unauthenticated -> 200 {user:null}
  r = await req("GET", "/api/auth/me", undefined, false);
  assert(r.status === 200 && r.json.data.user === null, "me unauthenticated returns null user");

  // feed public
  r = await req("GET", "/api/feed?tab=foryou&limit=5", undefined, false);
  assert(r.status === 200 && Array.isArray(r.json.data.videos) && r.json.data.videos.length > 0, "foryou feed public");
  const firstVideo = r.json.data.videos[0];
  assert(firstVideo.author?.username, "feed video has author");
  assert(Array.isArray(firstVideo.reasons), "feed video has reasons (why panel)");
  assertNoLeak(r.text, "feed");

  // following logged out -> empty
  r = await req("GET", "/api/feed?tab=following", undefined, false);
  assert(r.status === 200 && r.json.data.videos.length === 0, "following feed empty when logged out");

  // tampered cursor -> 400
  r = await req("GET", "/api/feed?tab=foryou&cursor=garbage!!", undefined, false);
  assert(r.status === 400, "tampered cursor 400", `got ${r.status}`);

  // limit clamp: limit=9999 still 200 and <=100 items
  r = await req("GET", "/api/feed?tab=foryou&limit=9999", undefined, false);
  assert(r.status === 200 && r.json.data.videos.length <= 100, "limit clamped");

  // cursor walk: page 2 disjoint from page 1
  const page1 = await req("GET", "/api/feed?tab=foryou&limit=3", undefined, false);
  const cursor = page1.json.meta?.nextCursor;
  if (cursor) {
    const page2 = await req("GET", `/api/feed?tab=foryou&limit=3&cursor=${encodeURIComponent(cursor)}`, undefined, false);
    const ids1 = new Set(page1.json.data.videos.map((v) => v.id));
    const overlap = page2.json.data.videos.filter((v) => ids1.has(v.id));
    assert(page2.status === 200 && overlap.length === 0, "cursor walk page2 disjoint");
  } else {
    assert(true, "cursor walk skipped (single page)");
  }

  // search safety
  r = await req("GET", "/api/search?q=.*&type=all", undefined, false);
  assert(r.status === 200, "search .* does not error");
  const totalHits = (r.json.data.users?.length ?? 0) + (r.json.data.videos?.length ?? 0);
  assert(totalHits === 0, "search .* matches nothing (escaped)", `hits=${totalHits}`);
  r = await req("GET", "/api/search?q=a&type=all", undefined, false);
  assert(r.status === 400, "search <2 chars 400");
  r = await req("GET", "/api/search?q=nova&type=users", undefined, false);
  assert(r.status === 200 && r.json.data.users.some((u) => u.username === "nova.moves"), "search users finds nova");

  // sounds
  r = await req("GET", "/api/sounds?limit=3", undefined, false);
  assert(r.status === 200 && r.json.data.sounds.length > 0, "sounds list");
  const soundId = r.json.data.sounds[0].id;
  r = await req("GET", `/api/sounds/${soundId}`, undefined, false);
  assert(r.status === 200 && Array.isArray(r.json.data.usageSeries) && r.json.data.usageSeries.length === 14, "sound detail has 14-day usage series");
  r = await req("GET", "/api/sounds/64b64c2f4f1a2b3c4d5e6f99", undefined, false);
  assert(r.status === 404, "unknown sound 404");

  // live
  r = await req("GET", "/api/live", undefined, false);
  assert(r.status === 200 && r.json.data.videos.length > 0 && r.json.data.videos.every((v) => v.isLive), "live rooms seeded");

  // discover + suggestions
  r = await req("GET", "/api/discover", undefined, false);
  assert(r.status === 200 && r.json.data.hashtags.length > 0, "trending hashtags");
  r = await req("GET", "/api/suggestions", undefined, false);
  assert(r.status === 200 && Array.isArray(r.json.data.users), "suggestions");

  // profile
  r = await req("GET", "/api/users/nova.moves", undefined, false);
  assert(r.status === 200 && r.json.data.user.username === "nova.moves", "profile nova");
  r = await req("GET", "/api/users/nova.moves/videos?limit=3", undefined, false);
  assert(r.status === 200 && r.json.data.videos.length > 0, "profile videos");
  r = await req("GET", "/api/users/does-not-exist-xyz", undefined, false);
  assert(r.status === 404, "unknown profile 404");

  // auth failures
  r = await req("POST", "/api/auth/login", { email: "nova@example.test", password: "WrongPass1!" }, false);
  assert(r.status === 401, "wrong password 401");
  r = await req("POST", "/api/auth/register", { username: "nova.moves", email: "nova@example.test", password: "Demo1234!", displayName: "Dup" }, false);
  assert(r.status === 409, "duplicate register 409", `got ${r.status}`);
  r = await req("POST", "/api/auth/register", { username: "weakuser", email: "weak@example.test", password: "weak", displayName: "Weak" }, false);
  assert(r.status === 400, "weak password 400");

  // mutations require auth
  r = await req("POST", `/api/videos/${firstVideo.id}/like`, undefined, false);
  assert(r.status === 401, "like unauthenticated 401");

  // login as nova
  r = await req("POST", "/api/auth/login", { email: "nova@example.test", password: "Demo1234!" }, false);
  assert(r.status === 200 && r.json.data.user.username === "nova.moves", "login nova");
  assert(cookie.startsWith("pulse_session="), "session cookie set");
  assertNoLeak(r.text, "login");

  r = await req("GET", "/api/auth/me");
  assert(r.status === 200 && r.json.data.user?.username === "nova.moves", "me after login");

  // tampered cookie -> me null
  const goodCookie = cookie;
  cookie = "pulse_session=tampered.token.value";
  r = await req("GET", "/api/auth/me");
  assert(r.status === 200 && r.json.data.user === null, "tampered token -> null user");
  cookie = goodCookie;

  // create video (simulated)
  const caption = `Smoke test video ${Date.now()} #smoketest #pulse`;
  r = await req("POST", "/api/videos", {
    caption,
    soundId,
    durationSec: 12,
    hueA: 200,
    hueB: 320,
    pattern: "waves",
    glyph: "♪",
    isDuet: false,
  });
  assert(r.status === 201, "create video 201", `got ${r.status} ${r.text.slice(0, 200)}`);
  const myVideo = r.json.data.video;
  assert(myVideo.hashtags.includes("smoketest"), "hashtags extracted");
  assert(myVideo.author.username === "nova.moves", "video author is me");

  // create duet of first feed video
  r = await req("POST", "/api/videos", {
    caption: "Smoke duet #duet",
    soundId,
    durationSec: 10,
    hueA: 100,
    hueB: 260,
    pattern: "pulse",
    glyph: "✦",
    isDuet: true,
    duetWithId: firstVideo.id,
  });
  assert(r.status === 201 && r.json.data.video.isDuet === true, "create duet 201");
  const duetId = r.json.data.video.id;

  // like / unlike
  r = await req("POST", `/api/videos/${firstVideo.id}/like`);
  assert(r.status === 200 && typeof r.json.data.liked === "boolean", "like toggles");
  const likedNow = r.json.data.liked;
  r = await req("POST", `/api/videos/${firstVideo.id}/like`);
  assert(r.status === 200 && r.json.data.liked === !likedNow, "unlike toggles back");

  // save (toggle-aware so smoke is re-runnable against a seeded DB)
  r = await req("POST", `/api/videos/${firstVideo.id}/save`);
  assert(r.status === 200 && typeof r.json.data.saved === "boolean", "save toggles");
  if (!r.json.data.saved) {
    r = await req("POST", `/api/videos/${firstVideo.id}/save`);
    assert(r.status === 200 && r.json.data.saved === true, "save video");
  }

  // share increments
  const before = firstVideo.shareCount;
  r = await req("POST", `/api/videos/${firstVideo.id}/share`);
  assert(r.status === 200 && r.json.data.shareCount === before + 1, "share increments", `got ${r.json.data.shareCount} want ${before + 1}`);

  // watch progress + history
  r = await req("POST", `/api/videos/${firstVideo.id}/view`, { progressSec: 5, completed: false });
  assert(r.status === 200, "record watch progress");
  r = await req("GET", "/api/me/history?limit=5");
  assert(r.status === 200 && r.json.data.videos.length > 0, "history lists watched");
  assert(r.json.data.videos.some((v) => v.id === firstVideo.id), "history contains watched video");

  // comments: post, reply, like, delete
  r = await req("POST", `/api/videos/${myVideo.id}/comments`, { body: "Smoke comment from nova" });
  assert(r.status === 201, "post comment 201", `got ${r.status}`);
  const commentId = r.json.data.comment.id;
  r = await req("POST", `/api/videos/${myVideo.id}/comments`, { body: "Replying to myself", parentId: commentId });
  assert(r.status === 201, "post reply 201");
  r = await req("GET", `/api/videos/${myVideo.id}/comments`);
  assert(r.status === 200 && r.json.data.comments.length >= 1, "list comments");
  assert(r.json.data.comments[0].replies.length >= 1, "reply nested under parent");
  r = await req("POST", `/api/comments/${commentId}/like`);
  assert(r.status === 200 && r.json.data.liked === true, "like comment");
  r = await req("POST", `/api/videos/${myVideo.id}/comments`, { body: "   " });
  assert(r.status === 400, "empty comment 400");
  r = await req("DELETE", `/api/comments/${commentId}`);
  assert(r.status === 200, "delete own comment");

  // follow / unfollow kai
  r = await req("GET", "/api/users/kai.cooks", undefined, false);
  r = await req("POST", `/api/users/kai.cooks/follow`);
  assert(r.status === 200 && typeof r.json.data.following === "boolean", "follow toggles");
  const followingKai = r.json.data.following;
  r = await req("GET", "/api/feed?tab=following&limit=5");
  assert(r.status === 200, "following feed after follow");
  if (followingKai) {
    assert(r.json.data.videos.some((v) => v.author.username === "kai.cooks"), "following feed contains kai");
  }
  r = await req("POST", `/api/users/nova.moves/follow`);
  assert(r.status === 400, "self-follow 400");

  // notifications
  r = await req("GET", "/api/notifications?limit=5");
  assert(r.status === 200 && Array.isArray(r.json.data.notifications), "notifications list");
  assert(typeof r.json.data.unreadCount === "number", "unread count present");
  r = await req("POST", "/api/notifications/read", { all: true });
  assert(r.status === 200 && r.json.data.unreadCount === 0, "mark all read");

  // profile patch + settings
  r = await req("PATCH", "/api/me/profile", { bio: "Smoke bio update" });
  assert(r.status === 200 && r.json.data.user.bio === "Smoke bio update", "patch profile");
  r = await req("PATCH", "/api/me/profile", { followerCount: 999999 });
  assert(r.status === 400, "patch locked field 400");
  r = await req("PATCH", "/api/me/settings", { allowComments: false });
  assert(r.status === 200 && r.json.data.settings.allowComments === false, "patch settings");
  r = await req("PATCH", "/api/me/settings", { allowComments: true });
  assert(r.status === 200, "restore settings");

  // analytics
  r = await req("GET", "/api/me/analytics");
  assert(r.status === 200 && r.json.data.analytics.totals.views >= 0 && r.json.data.analytics.series.length === 14, "creator analytics");

  // liked/saved collections
  r = await req("GET", "/api/me/saved?limit=5");
  assert(r.status === 200 && r.json.data.videos.some((v) => v.id === firstVideo.id), "saved collection contains video");

  // delete duet (own) then 404 on read
  r = await req("DELETE", `/api/videos/${duetId}`);
  assert(r.status === 200, "delete own duet");
  r = await req("GET", `/api/videos/${duetId}`, undefined, false);
  assert(r.status === 404, "deleted video 404");

  // non-owner delete -> 404 (ownership hiding)
  r = await req("DELETE", `/api/videos/${firstVideo.id}`);
  assert(r.status === 404, "non-owner delete hidden as 404", `got ${r.status}`);

  // logout then reuse cookie -> me null (cookie cleared by server)
  r = await req("POST", "/api/auth/logout", {});
  assert(r.status === 200, "logout 200");
  r = await req("GET", "/api/auth/me");
  assert(r.json.data.user === null, "me null after logout");

  console.log(`\nSMOKE PASSED: ${passed} assertions`);
}

main().catch((e) => {
  console.error("SMOKE ERROR:", e);
  process.exit(1);
});
