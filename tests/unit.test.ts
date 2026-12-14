import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createCommentSchema,
  createVideoSchema,
  extractHashtags,
  loginSchema,
  markReadSchema,
  matchesKeywordFilter,
  normalizeKeywords,
  profilePatchSchema,
  registerSchema,
  settingsPatchSchema,
} from "../src/lib/domain/schemas";
import { engagementScore, reasonsFor, scoreForViewer, soundUsageSeries, type RankableVideo, type ViewerSignals } from "../src/lib/domain/ranking";
import { encodeCursor, decodeCursor, clampLimit, clampPage } from "../src/lib/pagination";
import { escapeRegex, sanitizeQuery } from "../src/lib/search";
import { commentDTO, publicUser, soundDTO, videoDTO } from "../src/lib/domain/serialize";

const oid = "64b64c2f4f1a2b3c4d5e6f70";
const oid2 = "64b64c2f4f1a2b3c4d5e6f71";

function video(over: Partial<RankableVideo> = {}): RankableVideo {
  return {
    id: oid,
    authorId: oid2,
    hashtags: ["dance"],
    soundId: oid,
    viewCount: 10000,
    likeCount: 1000,
    commentCount: 100,
    shareCount: 50,
    saveCount: 80,
    createdAt: new Date(),
    ...over,
  };
}

const noSignals: ViewerSignals = {
  followingIds: new Set(),
  likedHashtags: new Set(),
  likedSoundIds: new Set(),
  likedAuthorIds: new Set(),
  isLoggedIn: false,
};

describe("schemas", () => {
  it("register accepts valid payload and normalizes", () => {
    const r = registerSchema.parse({ username: " Nova.Moves ", email: " NOVA@Example.Test ", password: "Demo1234!", displayName: "Nova" });
    assert.equal(r.username, "nova.moves");
    assert.equal(r.email, "nova@example.test");
  });
  it("register rejects weak passwords", () => {
    assert.throws(() => registerSchema.parse({ username: "ab", email: "a@b.co", password: "short", displayName: "A" }));
    assert.throws(() => registerSchema.parse({ username: "ab", email: "a@b.co", password: "alllowercase1", displayName: "A" }));
    assert.throws(() => registerSchema.parse({ username: "ab", email: "a@b.co", password: "NoDigitsHere", displayName: "A" }));
  });
  it("register rejects unknown fields (strict)", () => {
    assert.throws(() => registerSchema.parse({ username: "ab", email: "a@b.co", password: "Demo1234!", displayName: "A", role: "admin" }));
  });
  it("login rejects bad email", () => {
    assert.throws(() => loginSchema.parse({ email: "nope", password: "x" }));
  });
  it("createVideo requires duetWithId when isDuet", () => {
    const base = { caption: "hi", soundId: oid, durationSec: 15, hueA: 10, hueB: 20, pattern: "waves" as const, glyph: "♪", isDuet: true };
    assert.throws(() => createVideoSchema.parse(base));
    const ok = createVideoSchema.parse({ ...base, duetWithId: oid2 });
    assert.equal(ok.isDuet, true);
  });
  it("createVideo stitch requires source and a valid segment", () => {
    const base = { caption: "hi", soundId: oid, durationSec: 15, hueA: 10, hueB: 20, pattern: "waves" as const, glyph: "♪", isStitch: true };
    assert.throws(() => createVideoSchema.parse(base)); // no source
    assert.throws(() => createVideoSchema.parse({ ...base, stitchWithId: oid2 })); // no segment
    assert.throws(() => createVideoSchema.parse({ ...base, stitchWithId: oid2, stitchStartSec: 5, stitchEndSec: 5 })); // empty
    assert.throws(() => createVideoSchema.parse({ ...base, stitchWithId: oid2, stitchStartSec: 5, stitchEndSec: 4 })); // reversed
    assert.throws(() => createVideoSchema.parse({ ...base, stitchWithId: oid2, stitchStartSec: 0, stitchEndSec: 16 })); // >15s
    const ok = createVideoSchema.parse({ ...base, stitchWithId: oid2, stitchStartSec: 2, stitchEndSec: 9 });
    assert.equal(ok.isStitch, true);
    assert.equal(ok.stitchStartSec, 2);
  });
  it("createVideo rejects duet+stitch together", () => {
    const base = {
      caption: "hi", soundId: oid, durationSec: 15, hueA: 10, hueB: 20, pattern: "waves" as const, glyph: "♪",
      isDuet: true, duetWithId: oid2, isStitch: true, stitchWithId: oid2, stitchStartSec: 0, stitchEndSec: 5,
    };
    assert.throws(() => createVideoSchema.parse(base));
  });
  it("settings accepts allowStitch and commentFilterKeywords with bounds", () => {
    assert.equal(settingsPatchSchema.parse({ allowStitch: false }).allowStitch, false);
    assert.deepEqual(settingsPatchSchema.parse({ commentFilterKeywords: ["spam"] }).commentFilterKeywords, ["spam"]);
    assert.throws(() => settingsPatchSchema.parse({ commentFilterKeywords: Array(21).fill("x") }));
    assert.throws(() => settingsPatchSchema.parse({ commentFilterKeywords: ["x".repeat(31)] }));
  });
  it("keyword matching is case-insensitive substring; normalize dedupes", () => {
    assert.equal(matchesKeywordFilter("This is SPAMMY stuff", ["spam"]), true);
    assert.equal(matchesKeywordFilter("totally fine comment", ["spam"]), false);
    assert.equal(matchesKeywordFilter("anything", []), false);
    assert.deepEqual(normalizeKeywords([" Spam ", "spam", "", "EGGS"]), ["spam", "eggs"]);
  });
  it("createVideo rejects out-of-range duration and hue", () => {
    const base = { caption: "hi", soundId: oid, durationSec: 15, hueA: 10, hueB: 20, pattern: "waves" as const, glyph: "♪", isDuet: false };
    assert.throws(() => createVideoSchema.parse({ ...base, durationSec: 2 }));
    assert.throws(() => createVideoSchema.parse({ ...base, hueA: 360 }));
    assert.throws(() => createVideoSchema.parse({ ...base, pattern: "nope" }));
  });
  it("comment body bounds", () => {
    assert.throws(() => createCommentSchema.parse({ body: "   " }));
    assert.throws(() => createCommentSchema.parse({ body: "x".repeat(501) }));
    assert.equal(createCommentSchema.parse({ body: "hello" }).body, "hello");
  });
  it("profile PATCH locks identity fields and rejects empty", () => {
    assert.throws(() => profilePatchSchema.parse({}));
    assert.throws(() => profilePatchSchema.parse({ username: "hacked" }));
    assert.throws(() => profilePatchSchema.parse({ followerCount: 999 }));
    assert.equal(profilePatchSchema.parse({ bio: "hi" }).bio, "hi");
  });
  it("settings PATCH rejects unknown keys", () => {
    assert.throws(() => settingsPatchSchema.parse({ isAdmin: true }));
    assert.throws(() => settingsPatchSchema.parse({}));
    assert.equal(settingsPatchSchema.parse({ isPrivate: true }).isPrivate, true);
  });
  it("markRead requires ids or all", () => {
    assert.throws(() => markReadSchema.parse({}));
    assert.equal(markReadSchema.parse({ all: true }).all, true);
    assert.deepEqual(markReadSchema.parse({ ids: [oid] }).ids, [oid]);
  });
  it("extractHashtags dedupes, lowercases, caps at 10", () => {
    assert.deepEqual(extractHashtags("Love #Dance and #DANCE and #foodie!"), ["dance", "foodie"]);
    assert.deepEqual(extractHashtags("no tags here"), []);
    const many = Array.from({ length: 15 }, (_, i) => `#t${i}`).join(" ");
    assert.equal(extractHashtags(many).length, 10);
  });
});

describe("ranking", () => {
  it("engagementScore rewards shares/comments and decays with age", () => {
    const fresh = engagementScore(video());
    const old = engagementScore(video({ createdAt: new Date(Date.now() - 30 * 86_400_000) }));
    assert.ok(fresh > old, `${fresh} > ${old}`);
    const shared = engagementScore(video({ shareCount: 5000 }));
    assert.ok(shared > fresh);
  });
  it("scoreForViewer boosts followed creators and liked hashtags", () => {
    const base = scoreForViewer(video(), noSignals);
    const boosted = scoreForViewer(video(), {
      ...noSignals,
      followingIds: new Set([oid2]),
      likedHashtags: new Set(["dance"]),
      isLoggedIn: true,
    });
    assert.ok(boosted > base + 30);
  });
  it("reasonsFor explains following, hashtag, trending", () => {
    const signals: ViewerSignals = {
      followingIds: new Set([oid2]),
      likedHashtags: new Set(["dance"]),
      likedSoundIds: new Set(),
      likedAuthorIds: new Set(),
      isLoggedIn: true,
    };
    const reasons = reasonsFor(video(), signals);
    assert.ok(reasons.some((r) => r.kind === "following"));
    assert.ok(reasons.some((r) => r.kind === "hashtag"));
    assert.ok(reasons.length <= 3);
  });
  it("reasonsFor falls back for anonymous viewers", () => {
    const reasons = reasonsFor(video({ viewCount: 10, likeCount: 0, commentCount: 0, shareCount: 0 }), noSignals);
    assert.equal(reasons[0].kind, "popular");
  });
  it("soundUsageSeries is deterministic and sums near usage", () => {
    const a = soundUsageSeries(oid, 1400);
    const b = soundUsageSeries(oid, 1400);
    assert.deepEqual(a, b);
    assert.equal(a.length, 14);
    const sum = a.reduce((s, p) => s + p.count, 0);
    assert.ok(Math.abs(sum - 1400) <= 14, `sum=${sum}`);
  });
});

describe("pagination + search safety", () => {
  it("cursor round-trips", () => {
    const c = encodeCursor({ createdAt: new Date().toISOString(), id: oid });
    const d = decodeCursor(c);
    assert.equal(d?.id, oid);
  });
  it("tampered cursor throws", () => {
    assert.throws(() => decodeCursor("!!!not-base64!!!"));
    assert.throws(() => decodeCursor(Buffer.from(JSON.stringify({ createdAt: "x", id: "nope" })).toString("base64url")));
  });
  it("clamps limit and page", () => {
    assert.equal(clampLimit("9999"), 100);
    assert.equal(clampLimit("0"), 1);
    assert.equal(clampLimit(null), 20);
    assert.equal(clampLimit("abc"), 20);
    assert.equal(clampPage("999999"), 10000);
    assert.equal(clampPage("-5"), 1);
  });
  it("escapeRegex neutralizes metacharacters", () => {
    assert.equal(escapeRegex(".*"), "\\.\\*");
    assert.equal(escapeRegex("a+b?"), "a\\+b\\?");
    const rx = new RegExp(escapeRegex(".*"));
    assert.equal(rx.test("anything"), false);
    assert.equal(rx.test(".*"), true);
  });
  it("sanitizeQuery enforces min length and clamps", () => {
    assert.throws(() => sanitizeQuery("a"));
    assert.throws(() => sanitizeQuery("  "));
    assert.equal(sanitizeQuery("  dance  "), "dance");
    assert.equal(sanitizeQuery("x".repeat(150)).length, 100);
  });
});

describe("serialization", () => {
  const user = {
    _id: oid,
    username: "nova.moves",
    displayName: "Nova",
    bio: "hi",
    avatarHue: 340,
    isPrivate: false,
    followerCount: 10,
    followingCount: 5,
    likeCount: 99,
    password: "should-never-leak",
    email: "nova@example.test",
  } as never;

  it("publicUser never emits password or email", () => {
    const dto = publicUser(user);
    const json = JSON.stringify(dto);
    assert.ok(!json.includes("should-never-leak"));
    assert.ok(!json.includes("nova@example.test"));
    assert.equal(dto.username, "nova.moves");
  });

  it("soundDTO maps fields", () => {
    const dto = soundDTO({ _id: oid2, title: "T", artist: "A", durationSec: 30, hue: 10, usageCount: 42 } as never);
    assert.equal(dto.usageCount, 42);
    assert.equal(dto.id, oid2);
  });

  it("videoDTO carries reasons and viewer state", () => {
    const dto = videoDTO(
      {
        _id: oid,
        caption: "hi #dance",
        hashtags: ["dance"],
        durationSec: 15,
        hueA: 1,
        hueB: 2,
        pattern: "waves",
        glyph: "♪",
        isDuet: false,
        duetWithId: null,
        isStitch: false,
        stitchWithId: null,
        stitchStartSec: null,
        stitchEndSec: null,
        isLive: false,
        liveViewers: 0,
        viewCount: 100,
        likeCount: 10,
        commentCount: 2,
        shareCount: 1,
        saveCount: 3,
        engagementScore: 4.5,
        createdAt: new Date(),
      } as never,
      {
        author: user,
        sound: { _id: oid2, title: "T", artist: "A", durationSec: 30, hue: 10, usageCount: 1 } as never,
        likedByMe: true,
        savedByMe: false,
        watchProgressSec: 7,
        reasons: [{ kind: "hashtag", label: "Because you liked #dance" }],
        duetSource: null,
        stitchSource: null,
      },
    );
    assert.equal(dto.isStitch, false);
    assert.equal(dto.stitchWith, null);
    assert.equal(dto.likedByMe, true);
    assert.equal(dto.watchProgressSec, 7);
    assert.equal(dto.reasons[0].kind, "hashtag");
    assert.ok(!JSON.stringify(dto).includes("should-never-leak"));
  });

  it("videoDTO carries stitch attribution and segment", () => {
    const dto = videoDTO(
      {
        _id: oid,
        caption: "stitched",
        hashtags: ["stitch"],
        durationSec: 20,
        hueA: 1,
        hueB: 2,
        pattern: "waves",
        glyph: "♪",
        isDuet: false,
        duetWithId: null,
        isStitch: true,
        stitchWithId: oid2,
        stitchStartSec: 3,
        stitchEndSec: 10,
        isLive: false,
        liveViewers: 0,
        viewCount: 1,
        likeCount: 0,
        commentCount: 0,
        shareCount: 0,
        saveCount: 0,
        engagementScore: 1,
        createdAt: new Date(),
      } as never,
      {
        author: user,
        sound: { _id: oid2, title: "T", artist: "A", durationSec: 30, hue: 10, usageCount: 1 } as never,
        likedByMe: false,
        savedByMe: false,
        watchProgressSec: 0,
        reasons: [],
        duetSource: null,
        stitchSource: {
          video: { _id: oid2, hueA: 100, hueB: 200, pattern: "grid", glyph: "✦" } as never,
          author: { ...(user as unknown as Record<string, unknown>), username: "kai.cooks" } as never,
        },
      },
    );
    assert.equal(dto.isStitch, true);
    assert.equal(dto.stitchWith?.authorUsername, "kai.cooks");
    assert.equal(dto.stitchWith?.startSec, 3);
    assert.equal(dto.stitchWith?.endSec, 10);
  });

  it("commentDTO carries pin and status", () => {
    const dto = commentDTO(
      {
        _id: oid,
        body: "pinned one",
        likeCount: 5,
        isPinned: true,
        status: "visible",
        createdAt: new Date(),
      } as never,
      user,
      { likedByMe: false, replies: [], selfId: oid2 },
    );
    assert.equal(dto.isPinned, true);
    assert.equal(dto.status, "visible");
    const held = commentDTO(
      { _id: oid2, body: "held one", likeCount: 0, isPinned: false, status: "held", createdAt: new Date() } as never,
      user,
      { likedByMe: false, replies: [], selfId: oid },
    );
    assert.equal(held.status, "held");
    assert.equal(held.isPinned, false);
  });
});
