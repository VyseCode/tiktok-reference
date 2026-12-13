import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Notification, Sound, User, Video, type SoundDoc, type UserDoc, type VideoDoc } from "@/lib/models";
import { badRequest, notFound } from "@/lib/errors";
import { clampLimit, cursorFilter, decodeCursor, nextCursorOf } from "@/lib/pagination";
import { sanitizeQuery, searchRegex } from "@/lib/search";
import { soundUsageSeries } from "./ranking";
import { notificationDTO, publicUser, soundDTO } from "./serialize";
import { followingSet } from "./users-service";
import type { NotificationDTO, SoundDTO } from "./types";

type LeanUser = UserDoc & { _id: unknown };
type LeanSound = SoundDoc & { _id: unknown };
type LeanVideo = VideoDoc & { _id: unknown };

export async function listSounds(
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ sounds: SoundDTO[]; nextCursor: string | null }> {
  await connectDB();
  const limit = clampLimit(limitRaw, 20, 50);
  const cursor = decodeCursor(cursorRaw);
  const filter: Record<string, unknown> = {};
  if (cursor) {
    const at = new Date(cursor.createdAt);
    filter.$or = [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: cursor.id } }];
  }
  const rows = await Sound.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean<LeanSound[]>();
  const nextCursor = nextCursorOf(rows, limit);
  return { sounds: rows.slice(0, limit).map(soundDTO), nextCursor };
}

export async function getSoundDetail(id: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(id)) throw notFound("Sound not found.");
  const sound = await Sound.findById(id).lean<LeanSound | null>();
  if (!sound) throw notFound("Sound not found.");
  const videos = await Video.find({ soundId: id, isLive: false })
    .sort({ engagementScore: -1, createdAt: -1 })
    .limit(48)
    .lean<LeanVideo[]>();
  const authorIds = [...new Set(videos.map((v) => String(v.authorId)))];
  const privates = authorIds.length
    ? await User.find({ _id: { $in: authorIds }, isPrivate: true }).select("_id").lean()
    : [];
  const privateSet = new Set(privates.map((u) => String(u._id)));
  const visibleVideos = videos.filter((v) => !privateSet.has(String(v.authorId))).slice(0, 24);
  return {
    sound: soundDTO(sound),
    usageSeries: soundUsageSeries(id, sound.usageCount ?? 0),
    videoIds: visibleVideos.map((v) => String(v._id)),
    videos: visibleVideos.map((v) => ({
      id: String(v._id),
      caption: v.caption,
      hueA: v.hueA ?? 340,
      hueB: v.hueB ?? 200,
      pattern: v.pattern ?? "waves",
      glyph: v.glyph ?? "♪",
      viewCount: v.viewCount ?? 0,
      likeCount: v.likeCount ?? 0,
    })),
  };
}

export type SearchResults = {
  users: ReturnType<typeof publicUser>[];
  videos: Array<{ id: string; caption: string; hueA: number; hueB: number; pattern: string; glyph: string; viewCount: number; likeCount: number; authorUsername: string }>;
  hashtags: Array<{ tag: string; videoCount: number }>;
};

export async function searchAll(
  rawQ: string | null,
  type: "all" | "users" | "videos" | "hashtags",
  viewerId: string | null,
): Promise<SearchResults> {
  await connectDB();
  const q = sanitizeQuery(rawQ);
  const rx = searchRegex(q);
  const following = await followingSet(viewerId);
  const out: SearchResults = { users: [], videos: [], hashtags: [] };

  if (type === "all" || type === "users") {
    const users = await User.find({
      $or: [{ username: rx }, { displayName: rx }],
    })
      .sort({ followerCount: -1 })
      .limit(10)
      .lean<LeanUser[]>();
    out.users = users.map((u) => publicUser(u, { followingIds: following, selfId: viewerId }));
  }
  if (type === "all" || type === "videos") {
    const tag = q.replace(/^#/, "").toLowerCase();
    const videos = await Video.find({
      isLive: false,
      $or: [{ caption: rx }, { hashtags: tag }],
    })
      .sort({ engagementScore: -1, createdAt: -1 })
      .limit(24)
      .lean<LeanVideo[]>();
    const privates = videos.length
      ? await User.find({ _id: { $in: [...new Set(videos.map((v) => String(v.authorId)))] }, isPrivate: true }).select("_id").lean()
      : [];
    const privateSet = new Set(privates.map((u) => String(u._id)));
    const visibleVideos = videos.filter((v) => !privateSet.has(String(v.authorId)) || String(v.authorId) === viewerId).slice(0, 12);
    const authorIds = [...new Set(videos.map((v) => String(v.authorId)))];
    const authors = authorIds.length
      ? await User.find({ _id: { $in: authorIds } }).select("username").lean<LeanUser[]>()
      : [];
    const byId = new Map(authors.map((a) => [String(a._id), a.username]));
    out.videos = visibleVideos.map((v) => ({
      id: String(v._id),
      caption: v.caption,
      hueA: v.hueA ?? 340,
      hueB: v.hueB ?? 200,
      pattern: v.pattern ?? "waves",
      glyph: v.glyph ?? "♪",
      viewCount: v.viewCount ?? 0,
      likeCount: v.likeCount ?? 0,
      authorUsername: byId.get(String(v.authorId)) ?? "unknown",
    }));
  }
  if (type === "all" || type === "hashtags") {
    const tagRx = searchRegex(q.replace(/^#/, ""));
    const rows = await Video.aggregate<{ _id: string; count: number }>([
      { $match: { isLive: false } },
      { $unwind: "$hashtags" },
      { $match: { hashtags: tagRx } },
      { $group: { _id: "$hashtags", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]);
    out.hashtags = rows.map((r) => ({ tag: r._id, videoCount: r.count }));
  }
  return out;
}

export async function trendingHashtags(limit = 8): Promise<Array<{ tag: string; videoCount: number }>> {
  await connectDB();
  const rows = await Video.aggregate<{ _id: string; count: number }>([
    { $match: { isLive: false } },
    { $unwind: "$hashtags" },
    { $group: { _id: "$hashtags", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({ tag: r._id, videoCount: r.count }));
}

export async function listNotifications(
  meId: string,
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ notifications: NotificationDTO[]; unreadCount: number; nextCursor: string | null }> {
  await connectDB();
  const limit = clampLimit(limitRaw, 20, 50);
  const cursor = decodeCursor(cursorRaw);
  const [rows, unreadCount] = await Promise.all([
    Notification.find({ userId: meId, ...cursorFilter(cursor) })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean(),
    Notification.countDocuments({ userId: meId, isRead: false }),
  ]);
  const nextCursor = nextCursorOf(rows, limit);
  const page = rows.slice(0, limit);
  const actorIds = [...new Set(page.map((n) => String(n.actorId)))];
  const actors = actorIds.length
    ? await User.find({ _id: { $in: actorIds } }).lean<LeanUser[]>()
    : [];
  const byId = new Map(actors.map((a) => [String(a._id), a]));
  const notifications = page
    .map((n) => {
      const actor = byId.get(String(n.actorId));
      return actor ? notificationDTO(n, actor) : null;
    })
    .filter((n): n is NotificationDTO => Boolean(n));
  return { notifications, unreadCount, nextCursor };
}

export async function markNotificationsRead(
  meId: string,
  input: { ids?: string[]; all?: boolean },
): Promise<{ updated: number; unreadCount: number }> {
  await connectDB();
  if (!input.all && (!input.ids || input.ids.length === 0)) {
    throw badRequest("Provide ids or all:true.");
  }
  const filter: Record<string, unknown> = input.all
    ? { userId: meId, isRead: false }
    : { userId: meId, _id: { $in: input.ids }, isRead: false };
  const res = await Notification.updateMany(filter, { $set: { isRead: true } });
  const unreadCount = await Notification.countDocuments({ userId: meId, isRead: false });
  return { updated: res.modifiedCount ?? 0, unreadCount };
}
