import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  Comment,
  CommentLike,
  Like,
  Notification,
  Save,
  Sound,
  User,
  Video,
  Watch,
  type CommentDoc,
  type CommentLikeDoc,
  type LikeDoc,
  type SaveDoc,
  type SoundDoc,
  type UserDoc,
  type VideoDoc,
  type WatchDoc,
} from "@/lib/models";
import { badRequest, forbidden, notFound } from "@/lib/errors";
import { publish } from "@/lib/events";
import { clampLimit, cursorFilter, decodeCursor, nextCursorOf } from "@/lib/pagination";
import { mediaAdapter } from "@/lib/adapters/media";
import { extractHashtags, matchesKeywordFilter, MAX_STITCH_SEGMENT_SEC, type createVideoSchema } from "./schemas";
import { engagementScore, reasonsFor, scoreForViewer, type ViewerSignals } from "./ranking";
import { commentDTO, videoDTO, type VideoHydration } from "./serialize";
import { followingSet } from "./users-service";
import type { CommentDTO, PageMeta, VideoDTO } from "./types";
import { z } from "zod";

type LeanUser = UserDoc & { _id: unknown };
type LeanVideo = VideoDoc & { _id: unknown };
type LeanSound = SoundDoc & { _id: unknown };
type LeanLike = LikeDoc & { _id: unknown };
type LeanSave = SaveDoc & { _id: unknown };
type LeanWatch = WatchDoc & { _id: unknown };
type LeanComment = CommentDoc & { _id: unknown };
type LeanCommentLike = CommentLikeDoc & { _id: unknown };

const USER_FIELDS = "username displayName bio avatarHue isPrivate followerCount followingCount likeCount";
const SOUND_FIELDS = "title artist durationSec hue usageCount";

/** Batched hydration: authors + sounds + viewer state in ≤4 extra queries. */
async function hydrateVideos(
  videos: LeanVideo[],
  viewerId: string | null,
  signals: ViewerSignals,
): Promise<VideoDTO[]> {
  if (videos.length === 0) return [];
  const authorIds = [...new Set(videos.map((v) => String(v.authorId)))];
  const soundIds = [...new Set(videos.map((v) => String(v.soundId)))];
  const duetIds = videos.filter((v) => v.duetWithId).map((v) => String(v.duetWithId));
  const stitchIds = videos.filter((v) => v.stitchWithId).map((v) => String(v.stitchWithId));
  const sourceIds = [...new Set([...duetIds, ...stitchIds])];
  const [authors, sounds, sources] = await Promise.all([
    User.find({ _id: { $in: authorIds } }).select(USER_FIELDS).lean<LeanUser[]>(),
    Sound.find({ _id: { $in: soundIds } }).select(SOUND_FIELDS).lean<LeanSound[]>(),
    sourceIds.length ? Video.find({ _id: { $in: sourceIds } }).select("authorId hueA hueB pattern glyph").lean<LeanVideo[]>() : Promise.resolve([] as LeanVideo[]),
  ]);
  // Source authors (duet/stitch) may not be among the page authors — fetch them too.
  const knownAuthorIds = new Set(authors.map((a) => String(a._id)));
  const missingSourceAuthorIds = [...new Set(sources.map((s) => String(s.authorId)))].filter((id) => !knownAuthorIds.has(id));
  if (missingSourceAuthorIds.length) {
    const extra = await User.find({ _id: { $in: missingSourceAuthorIds } }).select(USER_FIELDS).lean<LeanUser[]>();
    authors.push(...extra);
  }
  const authorById = new Map(authors.map((a) => [String(a._id), a]));
  // Privacy: a private creator's videos are visible only to themselves.
  const visible = videos.filter((v) => {
    const a = authorById.get(String(v.authorId));
    return !a?.isPrivate || String(v.authorId) === viewerId;
  });
  if (visible.length !== videos.length) {
    return hydrateVideos(visible, viewerId, signals);
  }
  const soundById = new Map(sounds.map((s) => [String(s._id), s]));
  const duetById = new Map(sources.map((d) => [String(d._id), d]));

  let liked = new Set<string>();
  let saved = new Set<string>();
  let watched = new Map<string, number>();
  if (viewerId) {
    const videoIds = videos.map((v) => String(v._id));
    const [likes, saves, watches] = await Promise.all([
      Like.find({ userId: viewerId, videoId: { $in: videoIds } }).select("videoId").lean<LeanLike[]>(),
      Save.find({ userId: viewerId, videoId: { $in: videoIds } }).select("videoId").lean<LeanSave[]>(),
      Watch.find({ userId: viewerId, videoId: { $in: videoIds } }).select("videoId progressSec").lean<LeanWatch[]>(),
    ]);
    liked = new Set(likes.map((l) => String(l.videoId)));
    saved = new Set(saves.map((s) => String(s.videoId)));
    watched = new Map(watches.map((w) => [String(w.videoId), w.progressSec ?? 0]));
  }

  return videos.map((v) => {
    const author = authorById.get(String(v.authorId));
    const sound = soundById.get(String(v.soundId));
    if (!author || !sound) throw notFound("Video data unavailable.");
    const duetVideo = v.duetWithId ? duetById.get(String(v.duetWithId)) : undefined;
    const duetAuthor = duetVideo ? authorById.get(String(duetVideo.authorId)) : undefined;
    const stitchVideo = v.stitchWithId ? duetById.get(String(v.stitchWithId)) : undefined;
    const stitchAuthor = stitchVideo ? authorById.get(String(stitchVideo.authorId)) : undefined;
    const hydration: VideoHydration = {
      author,
      sound,
      likedByMe: liked.has(String(v._id)),
      savedByMe: saved.has(String(v._id)),
      watchProgressSec: watched.get(String(v._id)) ?? 0,
      reasons: reasonsFor(
        {
          id: String(v._id),
          authorId: String(v.authorId),
          hashtags: v.hashtags ?? [],
          soundId: String(v.soundId),
          viewCount: v.viewCount ?? 0,
          likeCount: v.likeCount ?? 0,
          commentCount: v.commentCount ?? 0,
          shareCount: v.shareCount ?? 0,
          saveCount: v.saveCount ?? 0,
          createdAt: v.createdAt instanceof Date ? v.createdAt : new Date(v.createdAt),
        },
        signals,
      ),
      duetSource: duetVideo && duetAuthor ? { video: duetVideo, author: duetAuthor } : null,
      stitchSource: stitchVideo && stitchAuthor ? { video: stitchVideo, author: stitchAuthor } : null,
    };
    return videoDTO(v, hydration);
  });
}

async function viewerSignals(viewerId: string | null): Promise<ViewerSignals> {
  const empty: ViewerSignals = {
    followingIds: new Set(),
    likedHashtags: new Set(),
    likedSoundIds: new Set(),
    likedAuthorIds: new Set(),
    isLoggedIn: false,
  };
  if (!viewerId) return empty;
  const [following, likes] = await Promise.all([
    followingSet(viewerId),
    Like.find({ userId: viewerId }).select("videoId").limit(200).lean<LeanLike[]>(),
  ]);
  const likedVideoIds = likes.map((l) => String(l.videoId));
  const likedVideos = likedVideoIds.length
    ? await Video.find({ _id: { $in: likedVideoIds } }).select("authorId hashtags soundId").lean<LeanVideo[]>()
    : [];
  return {
    followingIds: following,
    likedHashtags: new Set(likedVideos.flatMap((v) => v.hashtags ?? [])),
    likedSoundIds: new Set(likedVideos.map((v) => String(v.soundId))),
    likedAuthorIds: new Set(likedVideos.map((v) => String(v.authorId))),
    isLoggedIn: true,
  };
}

export async function getFeed(
  viewerId: string | null,
  tab: "foryou" | "following",
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ videos: VideoDTO[]; meta: PageMeta }> {
  await connectDB();
  const limit = clampLimit(limitRaw, 10, 50);
  const cursor = decodeCursor(cursorRaw);
  const signals = await viewerSignals(viewerId);

  if (tab === "following") {
    if (!viewerId) return { videos: [], meta: { nextCursor: null, limit } };
    const following = await followingSet(viewerId);
    if (following.size === 0) return { videos: [], meta: { nextCursor: null, limit } };
    const rows = await Video.find({ authorId: { $in: [...following] }, isLive: false, ...cursorFilter(cursor) })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean<LeanVideo[]>();
    const nextCursor = nextCursorOf(rows, limit);
    return { videos: await hydrateVideos(rows.slice(0, limit), viewerId, signals), meta: { nextCursor, limit } };
  }

  // For You: rank by viewer-adjusted engagement score. Fetch a bounded
  // candidate window (newest 300) then sort in memory — bounded and indexed.
  // The cursor is the (createdAt,_id) of the OLDEST candidate in the window,
  // so the next page continues strictly older — pages never overlap.
  const candidates = await Video.find({ isLive: false, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(Math.min(limit * 6, 300))
    .lean<LeanVideo[]>();
  const now = new Date();
  const scored = candidates
    .map((v) => ({
      v,
      score: scoreForViewer(
        {
          id: String(v._id),
          authorId: String(v.authorId),
          hashtags: v.hashtags ?? [],
          soundId: String(v.soundId),
          viewCount: v.viewCount ?? 0,
          likeCount: v.likeCount ?? 0,
          commentCount: v.commentCount ?? 0,
          shareCount: v.shareCount ?? 0,
          saveCount: v.saveCount ?? 0,
          createdAt: v.createdAt instanceof Date ? v.createdAt : new Date(v.createdAt),
        },
        signals,
        now,
      ),
    }))
    .sort((a, b) => b.score - a.score || String(b.v._id).localeCompare(String(a.v._id)));
  const page = scored.slice(0, limit);
  const oldest = candidates[candidates.length - 1];
  const hasMore = candidates.length >= Math.min(limit * 6, 300) && Boolean(oldest);
  const nextCursor = hasMore && oldest ? encodeCursorFor(oldest) : null;
  return { videos: await hydrateVideos(page.map((p) => p.v), viewerId, signals), meta: { nextCursor, limit } };
}

function encodeCursorFor(v: LeanVideo): string {
  const createdAt = v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt);
  return Buffer.from(JSON.stringify({ createdAt, id: String(v._id) }), "utf8").toString("base64url");
}

export async function getVideoById(id: string, viewerId: string | null): Promise<VideoDTO> {
  await connectDB();
  if (!Types.ObjectId.isValid(id)) throw notFound("Video not found.");
  const video = await Video.findById(id).lean<LeanVideo | null>();
  if (!video) throw notFound("Video not found.");
  const author = await User.findById(video.authorId).select(USER_FIELDS).lean<LeanUser | null>();
  if (author?.isPrivate && viewerId !== String(video.authorId)) throw notFound("Video not found.");
  const signals = await viewerSignals(viewerId);
  const [dto] = await hydrateVideos([video], viewerId, signals);
  return dto;
}

export async function createVideo(
  authorId: string,
  input: z.infer<typeof createVideoSchema>,
): Promise<VideoDTO> {
  await connectDB();
  const sound = await Sound.findById(input.soundId).select("_id").lean();
  if (!sound) throw badRequest("Unknown sound.");
  let duetSource: LeanVideo | null = null;
  if (input.isDuet) {
    if (!input.duetWithId) throw badRequest("Duet needs a source video.");
    duetSource = await Video.findById(input.duetWithId).lean<LeanVideo | null>();
    if (!duetSource) throw badRequest("Duet source not found.");
    const sourceAuthor = await User.findById(duetSource.authorId).select("allowDuet isPrivate").lean();
    if (!sourceAuthor || sourceAuthor.isPrivate || !sourceAuthor.allowDuet) {
      throw badRequest("This creator does not allow duets.");
    }
  }
  let stitchSource: LeanVideo | null = null;
  if (input.isStitch) {
    if (!input.stitchWithId) throw badRequest("Stitch needs a source video.");
    if (input.stitchStartSec === undefined || input.stitchEndSec === undefined) {
      throw badRequest("Stitch needs a segment (stitchStartSec and stitchEndSec).");
    }
    stitchSource = await Video.findById(input.stitchWithId).lean<LeanVideo | null>();
    if (!stitchSource) throw badRequest("Stitch source not found.");
    const sourceAuthor = await User.findById(stitchSource.authorId).select("allowStitch isPrivate").lean();
    // allowStitch defaults true; legacy rows seeded before the field existed read as undefined.
    if (!sourceAuthor || sourceAuthor.isPrivate || sourceAuthor.allowStitch === false) {
      throw badRequest("This creator does not allow stitches.");
    }
    const start = input.stitchStartSec;
    const end = input.stitchEndSec;
    if (!(end > start)) throw badRequest("Stitch segment must be non-empty (end after start).");
    if (end - start > MAX_STITCH_SEGMENT_SEC) {
      throw badRequest(`Stitch segment may be at most ${MAX_STITCH_SEGMENT_SEC} seconds.`);
    }
    if (start < 0 || end > stitchSource.durationSec) {
      throw badRequest("Stitch segment is outside the source video.");
    }
  }
  const media = mediaAdapter.create({
    hueA: input.hueA,
    hueB: input.hueB,
    pattern: input.pattern,
    glyph: input.glyph,
    durationSec: input.durationSec,
  });
  const hashtags = extractHashtags(input.caption);
  const created = await Video.create({
    authorId,
    caption: input.caption,
    hashtags,
    soundId: input.soundId,
    durationSec: media.durationSec,
    hueA: media.hueA,
    hueB: media.hueB,
    pattern: media.pattern,
    glyph: media.glyph,
    isDuet: input.isDuet,
    duetWithId: input.isDuet ? input.duetWithId : null,
    isStitch: input.isStitch,
    stitchWithId: input.isStitch ? input.stitchWithId : null,
    stitchStartSec: input.isStitch ? input.stitchStartSec : null,
    stitchEndSec: input.isStitch ? input.stitchEndSec : null,
    engagementScore: 1,
  });
  await Sound.updateOne({ _id: input.soundId }, { $inc: { usageCount: 1 } });
  if (input.isDuet && duetSource && String(duetSource.authorId) !== authorId) {
    const me = await User.findById(authorId).select("displayName").lean();
    await Notification.create({
      userId: duetSource.authorId,
      actorId: authorId,
      type: "duet",
      videoId: created._id,
      message: `${me?.displayName ?? "Someone"} dueted your video.`,
    });
  }
  if (input.isStitch && stitchSource && String(stitchSource.authorId) !== authorId) {
    const me = await User.findById(authorId).select("displayName").lean();
    await Notification.create({
      userId: stitchSource.authorId,
      actorId: authorId,
      type: "stitch",
      videoId: created._id,
      message: `${me?.displayName ?? "Someone"} stitched your video.`,
    });
  }
  publish({
    type: "video.created",
    entity: { id: String(created._id), authorId },
    version: 1,
    clientMutationId: input.clientMutationId,
  });
  return getVideoById(String(created._id), authorId);
}

export async function deleteVideo(meId: string, videoId: string): Promise<void> {
  await connectDB();
  const video = await Video.findById(videoId).select("authorId soundId").lean();
  // Ownership hiding: non-owners get 404, never 403.
  if (!video || String(video.authorId) !== meId) throw notFound("Video not found.");
  await Video.deleteOne({ _id: videoId });
  await Sound.updateOne({ _id: video.soundId }, { $inc: { usageCount: -1 } });
  await Promise.all([
    Like.deleteMany({ videoId }),
    Save.deleteMany({ videoId }),
    Comment.deleteMany({ videoId }),
    Watch.deleteMany({ videoId }),
    Notification.deleteMany({ videoId }),
  ]);
  publish({ type: "video.deleted", entity: { id: videoId }, version: 1 });
}

async function loadVisibleVideo(videoId: string, viewerId: string | null): Promise<LeanVideo> {
  const video = await Video.findById(videoId).lean<LeanVideo | null>();
  if (!video) throw notFound("Video not found.");
  const author = await User.findById(video.authorId).select("isPrivate").lean();
  if (author?.isPrivate && viewerId !== String(video.authorId)) throw notFound("Video not found.");
  return video;
}

export async function toggleLike(
  meId: string,
  videoId: string,
): Promise<{ liked: boolean; likeCount: number }> {
  await connectDB();
  const video = await loadVisibleVideo(videoId, meId);
  const existing = await Like.findOne({ userId: meId, videoId }).select("_id").lean();
  let liked: boolean;
  if (existing) {
    await Like.deleteOne({ _id: existing._id });
    await Video.updateOne({ _id: videoId }, { $inc: { likeCount: -1 } });
    await User.updateOne({ _id: video.authorId }, { $inc: { likeCount: -1 } });
    liked = false;
  } else {
    await Like.create({ userId: meId, videoId });
    await Video.updateOne({ _id: videoId }, { $inc: { likeCount: 1 } });
    await User.updateOne({ _id: video.authorId }, { $inc: { likeCount: 1 } });
    liked = true;
    if (String(video.authorId) !== meId) {
      const author = await User.findById(video.authorId).select("notifyLikes").lean();
      const me = await User.findById(meId).select("displayName").lean();
      if (author?.notifyLikes) {
        await Notification.create({
          userId: video.authorId,
          actorId: meId,
          type: "like",
          videoId,
          message: `${me?.displayName ?? "Someone"} liked your video.`,
        });
      }
    }
  }
  const updated = await Video.findById(videoId).select("likeCount").lean();
  const score = await recomputeScore(videoId);
  publish({ type: liked ? "video.liked" : "video.unliked", entity: { id: videoId, score }, version: 1 });
  return { liked, likeCount: updated?.likeCount ?? 0 };
}

export async function toggleSave(meId: string, videoId: string): Promise<{ saved: boolean; saveCount: number }> {
  await connectDB();
  await loadVisibleVideo(videoId, meId);
  const existing = await Save.findOne({ userId: meId, videoId }).select("_id").lean();
  let saved: boolean;
  if (existing) {
    await Save.deleteOne({ _id: existing._id });
    await Video.updateOne({ _id: videoId }, { $inc: { saveCount: -1 } });
    saved = false;
  } else {
    await Save.create({ userId: meId, videoId });
    await Video.updateOne({ _id: videoId }, { $inc: { saveCount: 1 } });
    saved = true;
  }
  const updated = await Video.findById(videoId).select("saveCount").lean();
  await recomputeScore(videoId);
  return { saved, saveCount: updated?.saveCount ?? 0 };
}

export async function shareVideo(meId: string, videoId: string): Promise<{ shareCount: number }> {
  await connectDB();
  const video = await loadVisibleVideo(videoId, meId);
  await Video.updateOne({ _id: videoId }, { $inc: { shareCount: 1 } });
  if (String(video.authorId) !== meId) {
    const me = await User.findById(meId).select("displayName").lean();
    await Notification.create({
      userId: video.authorId,
      actorId: meId,
      type: "share",
      videoId,
      message: `${me?.displayName ?? "Someone"} shared your video.`,
    });
  }
  const updated = await Video.findById(videoId).select("shareCount").lean();
  await recomputeScore(videoId);
  publish({ type: "video.shared", entity: { id: videoId }, version: 1 });
  return { shareCount: updated?.shareCount ?? 0 };
}

export async function recordWatch(
  meId: string,
  videoId: string,
  progressSec: number,
  completed: boolean,
): Promise<{ progressSec: number; completed: boolean }> {
  await connectDB();
  const video = await loadVisibleVideo(videoId, meId);
  const capped = Math.min(progressSec, video.durationSec);
  await Watch.updateOne(
    { userId: meId, videoId },
    { $set: { progressSec: capped, completed } },
    { upsert: true },
  );
  if (completed) {
    await Video.updateOne({ _id: videoId }, { $inc: { viewCount: 1 } });
    await recomputeScore(videoId);
  }
  return { progressSec: capped, completed };
}

async function recomputeScore(videoId: string): Promise<number> {
  const video = await Video.findById(videoId)
    .select("viewCount likeCount commentCount shareCount saveCount createdAt")
    .lean();
  if (!video) return 0;
  const score = engagementScore({
    id: videoId,
    authorId: "",
    hashtags: [],
    soundId: "",
    viewCount: video.viewCount ?? 0,
    likeCount: video.likeCount ?? 0,
    commentCount: video.commentCount ?? 0,
    shareCount: video.shareCount ?? 0,
    saveCount: video.saveCount ?? 0,
    createdAt: video.createdAt instanceof Date ? video.createdAt : new Date(video.createdAt),
  });
  await Video.updateOne({ _id: videoId }, { $set: { engagementScore: score } });
  return score;
}

export async function listComments(
  videoId: string,
  viewerId: string | null,
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ comments: CommentDTO[]; meta: PageMeta }> {
  await connectDB();
  const video = await loadVisibleVideo(videoId, viewerId);
  const isOwner = viewerId !== null && String(video.authorId) === viewerId;
  const limit = clampLimit(limitRaw, 20, 50);
  const cursor = decodeCursor(cursorRaw);
  // Held comments are visible only to the video owner (review queue) and to
  // their own author. Everyone else sees visible comments only.
  const statusFilter: Record<string, unknown> = isOwner
    ? {}
    : viewerId
      ? { $or: [{ status: "visible" }, { status: "held", authorId: viewerId }] }
      : { status: "visible" };
  const filter: Record<string, unknown> = { videoId, parentId: null, ...statusFilter, ...cursorFilter(cursor) };
  const rows = await Comment.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean<LeanComment[]>();
  const nextCursor = nextCursorOf(rows, limit);
  const page = rows.slice(0, limit);
  // Pinned comment floats to the top of the first page (it is always visible).
  if (!cursor) {
    const pinned = await Comment.findOne({ videoId, parentId: null, isPinned: true, status: "visible" })
      .lean<LeanComment | null>();
    if (pinned && !page.some((c) => String(c._id) === String(pinned._id))) {
      page.unshift(pinned);
    } else if (pinned) {
      page.sort((a, b) => (String(a._id) === String(pinned._id) ? -1 : String(b._id) === String(pinned._id) ? 1 : 0));
    }
  }
  return { comments: await hydrateComments(page, viewerId), meta: { nextCursor, limit } };
}

async function hydrateComments(
  tops: Array<CommentDoc & { _id: unknown }>,
  viewerId: string | null,
): Promise<CommentDTO[]> {
  if (tops.length === 0) return [];
  const topIds = tops.map((c) => String(c._id));
  const replies = await Comment.find({ parentId: { $in: topIds }, status: "visible" })
    .sort({ createdAt: 1, _id: 1 })
    .limit(500)
    .lean<LeanComment[]>();
  const all = [...tops, ...replies];
  const authorIds = [...new Set(all.map((c) => String(c.authorId)))];
  const authors = await User.find({ _id: { $in: authorIds } }).select("username displayName bio avatarHue isPrivate followerCount followingCount likeCount").lean<LeanUser[]>();
  const authorById = new Map(authors.map((a) => [String(a._id), a]));
  let likedIds = new Set<string>();
  if (viewerId) {
    const likes = await CommentLike.find({ userId: viewerId, commentId: { $in: all.map((c) => String(c._id)) } }).select("commentId").lean<LeanCommentLike[]>();
    likedIds = new Set(likes.map((l) => String(l.commentId)));
  }
  const replyByParent = new Map<string, CommentDTO[]>();
  for (const r of replies) {
    const author = authorById.get(String(r.authorId));
    if (!author) continue;
    const dto = commentDTO(r, author, { likedByMe: likedIds.has(String(r._id)), replies: [], selfId: viewerId });
    const key = String(r.parentId);
    replyByParent.set(key, [...(replyByParent.get(key) ?? []), dto]);
  }
  return tops.map((c) => {
    const author = authorById.get(String(c.authorId));
    if (!author) throw notFound("Comment author unavailable.");
    return commentDTO(c, author, {
      likedByMe: likedIds.has(String(c._id)),
      replies: replyByParent.get(String(c._id)) ?? [],
      selfId: viewerId,
    });
  });
}

export async function createComment(
  meId: string,
  videoId: string,
  body: string,
  parentId: string | null,
): Promise<CommentDTO> {
  await connectDB();
  const video = await loadVisibleVideo(videoId, meId);
  const author = await User.findById(video.authorId).select("allowComments notifyComments commentFilterKeywords").lean();
  if (!author?.allowComments && String(video.authorId) !== meId) {
    throw forbidden("Comments are turned off for this video.");
  }
  if (parentId) {
    const parent = await Comment.findOne({ _id: parentId, videoId }).select("_id").lean();
    if (!parent) throw badRequest("Reply target not found on this video.");
  }
  // Keyword moderation: a comment matching the video owner's filter keywords
  // is held for review (invisible publicly, excluded from commentCount) unless
  // the commenter is the owner themselves.
  const keywords = author?.commentFilterKeywords ?? [];
  const held = String(video.authorId) !== meId && matchesKeywordFilter(body, keywords);
  const created = await Comment.create({
    videoId,
    authorId: meId,
    parentId,
    body,
    status: held ? "held" : "visible",
    heldReason: held ? "Matched a filter keyword" : null,
  });
  if (!held) {
    await Video.updateOne({ _id: videoId }, { $inc: { commentCount: 1 } });
    await recomputeScore(videoId);
  }

  const me = await User.findById(meId).select("displayName username").lean();
  const notifications: Array<Record<string, unknown>> = [];
  if (!held && String(video.authorId) !== meId && author?.notifyComments) {
    notifications.push({
      userId: video.authorId,
      actorId: meId,
      type: "comment",
      videoId,
      commentId: created._id,
      message: `${me?.displayName ?? "Someone"} commented: “${body.slice(0, 60)}”`,
    });
  }
  const mentions = [...new Set((body.match(/@([a-z0-9_.]{2,24})/gi) ?? []).map((m) => m.slice(1).toLowerCase()))];
  if (!held && mentions.length > 0 && author?.notifyComments) {
    const mentioned = await User.find({ username: { $in: mentions }, _id: { $ne: meId } }).select("_id").lean();
    for (const u of mentioned) {
      if (String(u._id) === String(video.authorId)) continue;
      notifications.push({
        userId: u._id,
        actorId: meId,
        type: "mention",
        videoId,
        commentId: created._id,
        message: `${me?.displayName ?? "Someone"} mentioned you.`,
      });
    }
  }
  if (notifications.length) await Notification.insertMany(notifications);
  publish({ type: "comment.created", entity: { id: String(created._id), videoId }, version: 1 });

  const hydrated = await hydrateComments([created.toObject() as CommentDoc & { _id: unknown }], meId);
  return hydrated[0];
}

/** Load a comment and enforce video-owner-only moderation (ownership hiding). */
async function loadOwnedComment(meId: string, commentId: string): Promise<LeanComment> {
  const comment = await Comment.findById(commentId).lean<LeanComment | null>();
  if (!comment) throw notFound("Comment not found.");
  const video = await Video.findById(comment.videoId).select("authorId").lean();
  if (!video || String(video.authorId) !== meId) throw notFound("Comment not found.");
  return comment;
}

export async function pinComment(meId: string, commentId: string): Promise<CommentDTO> {
  await connectDB();
  const comment = await loadOwnedComment(meId, commentId);
  if (comment.parentId) throw badRequest("Only top-level comments can be pinned.");
  if (comment.status === "held") throw badRequest("Approve this comment before pinning it.");
  // At most one pinned top-level comment per video: unpin the previous one.
  await Comment.updateMany({ videoId: comment.videoId, isPinned: true }, { $set: { isPinned: false } });
  await Comment.updateOne({ _id: commentId }, { $set: { isPinned: true } });
  publish({ type: "comment.pinned", entity: { id: commentId, videoId: String(comment.videoId) }, version: 1 });
  const updated = await Comment.findById(commentId).lean<LeanComment | null>();
  if (!updated) throw notFound("Comment not found.");
  const [dto] = await hydrateComments([updated], meId);
  return dto;
}

export async function unpinComment(meId: string, commentId: string): Promise<CommentDTO> {
  await connectDB();
  const comment = await loadOwnedComment(meId, commentId);
  await Comment.updateOne({ _id: commentId }, { $set: { isPinned: false } });
  publish({ type: "comment.unpinned", entity: { id: commentId, videoId: String(comment.videoId) }, version: 1 });
  const updated = await Comment.findById(commentId).lean<LeanComment | null>();
  if (!updated) throw notFound("Comment not found.");
  const [dto] = await hydrateComments([updated], meId);
  return dto;
}

export async function approveComment(meId: string, commentId: string): Promise<CommentDTO> {
  await connectDB();
  const comment = await loadOwnedComment(meId, commentId);
  if (comment.status !== "held") throw badRequest("This comment is not awaiting review.");
  await Comment.updateOne({ _id: commentId }, { $set: { status: "visible", heldReason: null } });
  await Video.updateOne({ _id: comment.videoId }, { $inc: { commentCount: 1 } });
  await recomputeScore(String(comment.videoId));
  publish({ type: "comment.approved", entity: { id: commentId, videoId: String(comment.videoId) }, version: 1 });
  const updated = await Comment.findById(commentId).lean<LeanComment | null>();
  if (!updated) throw notFound("Comment not found.");
  const [dto] = await hydrateComments([updated], meId);
  return dto;
}

export async function toggleCommentLike(
  meId: string,
  commentId: string,
): Promise<{ liked: boolean; likeCount: number }> {
  await connectDB();
  const comment = await Comment.findById(commentId).select("_id videoId").lean();
  if (!comment) throw notFound("Comment not found.");
  await loadVisibleVideo(String(comment.videoId), meId);
  const existing = await CommentLike.findOne({ userId: meId, commentId }).select("_id").lean();
  let liked: boolean;
  if (existing) {
    await CommentLike.deleteOne({ _id: existing._id });
    await Comment.updateOne({ _id: commentId }, { $inc: { likeCount: -1 } });
    liked = false;
  } else {
    await CommentLike.create({ userId: meId, commentId });
    await Comment.updateOne({ _id: commentId }, { $inc: { likeCount: 1 } });
    liked = true;
  }
  const updated = await Comment.findById(commentId).select("likeCount").lean();
  return { liked, likeCount: updated?.likeCount ?? 0 };
}

export async function deleteComment(meId: string, commentId: string): Promise<void> {
  await connectDB();
  const comment = await Comment.findById(commentId).lean();
  if (!comment) throw notFound("Comment not found.");
  const video = await Video.findById(comment.videoId).select("authorId").lean();
  const isAuthor = String(comment.authorId) === meId;
  const isVideoOwner = video ? String(video.authorId) === meId : false;
  if (!isAuthor && !isVideoOwner) throw notFound("Comment not found.");
  const replies = await Comment.countDocuments({ parentId: commentId, status: "visible" });
  const selfCount = comment.status === "held" ? 0 : 1;
  await Comment.deleteOne({ _id: commentId });
  await Comment.deleteMany({ parentId: commentId });
  await CommentLike.deleteMany({ commentId });
  await Video.updateOne({ _id: comment.videoId }, { $inc: { commentCount: -(selfCount + replies) } });
  publish({ type: "comment.deleted", entity: { id: commentId }, version: 1 });
}

export async function listUserVideos(
  username: string,
  viewerId: string | null,
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ videos: VideoDTO[]; meta: PageMeta }> {
  await connectDB();
  const owner = await User.findOne({ username: username.toLowerCase() }).select("_id isPrivate").lean();
  if (!owner) throw notFound("User not found.");
  if (owner.isPrivate && viewerId !== String(owner._id)) throw notFound("User not found.");
  const limit = clampLimit(limitRaw, 20, 50);
  const cursor = decodeCursor(cursorRaw);
  const rows = await Video.find({ authorId: owner._id, isLive: false, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean<LeanVideo[]>();
  const nextCursor = nextCursorOf(rows, limit);
  const signals = await viewerSignals(viewerId);
  return { videos: await hydrateVideos(rows.slice(0, limit), viewerId, signals), meta: { nextCursor, limit } };
}

export async function listMyCollection(
  meId: string,
  kind: "liked" | "saved",
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ videos: VideoDTO[]; meta: PageMeta }> {
  await connectDB();
  const limit = clampLimit(limitRaw, 20, 50);
  const cursor = decodeCursor(cursorRaw);
  const Model = kind === "liked" ? Like : Save;
  const rows = await Model.find({ userId: meId, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean<Array<LeanLike | LeanSave>>();
  const nextCursor = nextCursorOf(rows, limit);
  const page = rows.slice(0, limit);
  const videoIds = page.map((r) => String(r.videoId));
  const videos = videoIds.length
    ? await Video.find({ _id: { $in: videoIds }, isLive: false }).lean<LeanVideo[]>()
    : [];
  const byId = new Map(videos.map((v) => [String(v._id), v]));
  const ordered = videoIds.map((id) => byId.get(id)).filter((v): v is LeanVideo => Boolean(v));
  const signals = await viewerSignals(meId);
  return { videos: await hydrateVideos(ordered, meId, signals), meta: { nextCursor, limit } };
}

export async function listLive(): Promise<VideoDTO[]> {
  await connectDB();
  const rows = await Video.find({ isLive: true }).sort({ liveViewers: -1 }).limit(24).lean<LeanVideo[]>();
  const signals: ViewerSignals = {
    followingIds: new Set(),
    likedHashtags: new Set(),
    likedSoundIds: new Set(),
    likedAuthorIds: new Set(),
    isLoggedIn: false,
  };
  return hydrateVideos(rows, null, signals);
}

export async function listHistory(
  meId: string,
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ videos: VideoDTO[]; meta: PageMeta }> {
  await connectDB();
  const limit = clampLimit(limitRaw, 20, 50);
  const cursor = decodeCursor(cursorRaw);
  // Watch uses updatedAt as its activity clock; cursor over updatedAt.
  const filter: Record<string, unknown> = { userId: meId };
  if (cursor) {
    const at = new Date(cursor.createdAt);
    filter.$or = [{ updatedAt: { $lt: at } }, { updatedAt: at, _id: { $lt: cursor.id } }];
  }
  const rows = await Watch.find(filter).sort({ updatedAt: -1, _id: -1 }).limit(limit + 1).lean<LeanWatch[]>();
  let nextCursor: string | null = null;
  if (rows.length > limit) {
    const last = rows[limit - 1];
    const at = last.updatedAt instanceof Date ? last.updatedAt.toISOString() : String(last.updatedAt);
    nextCursor = Buffer.from(JSON.stringify({ createdAt: at, id: String(last._id) }), "utf8").toString("base64url");
  }
  const page = rows.slice(0, limit);
  const videoIds = page.map((r) => String(r.videoId));
  const videos = videoIds.length ? await Video.find({ _id: { $in: videoIds }, isLive: false }).lean<LeanVideo[]>() : [];
  const byId = new Map(videos.map((v) => [String(v._id), v]));
  const ordered = videoIds.map((id) => byId.get(id)).filter((v): v is LeanVideo => Boolean(v));
  const signals = await viewerSignals(meId);
  return { videos: await hydrateVideos(ordered, meId, signals), meta: { nextCursor, limit } };
}

export async function clearHistory(meId: string): Promise<{ cleared: number }> {
  await connectDB();
  const res = await Watch.deleteMany({ userId: meId });
  return { cleared: res.deletedCount ?? 0 };
}

export async function creatorAnalytics(meId: string) {
  await connectDB();
  const me = await User.findById(meId).select("followerCount followingCount likeCount").lean();
  if (!me) throw notFound("User not found.");
  const videos = await Video.find({ authorId: meId, isLive: false })
    .select("caption viewCount likeCount commentCount shareCount saveCount createdAt hashtags")
    .sort({ viewCount: -1 })
    .limit(50)
    .lean<LeanVideo[]>();
  const totals = videos.reduce(
    (acc, v) => ({
      views: acc.views + (v.viewCount ?? 0),
      likes: acc.likes + (v.likeCount ?? 0),
      comments: acc.comments + (v.commentCount ?? 0),
      shares: acc.shares + (v.shareCount ?? 0),
      saves: acc.saves + (v.saveCount ?? 0),
    }),
    { views: 0, likes: 0, comments: 0, shares: 0, saves: 0 },
  );
  // 14-day views series: distribute each video's views across days since its
  // creation with a deterministic decay (seeded world, no event log).
  const days = 14;
  const series: { date: string; views: number }[] = [];
  const today = new Date();
  for (let d = days - 1; d >= 0; d--) {
    const date = new Date(today);
    date.setDate(today.getDate() - d);
    series.push({ date: date.toISOString().slice(0, 10), views: 0 });
  }
  for (const v of videos) {
    const created = v.createdAt instanceof Date ? v.createdAt : new Date(v.createdAt);
    const ageDays = Math.min(days - 1, Math.max(0, Math.floor((today.getTime() - created.getTime()) / 86_400_000)));
    let remaining = v.viewCount ?? 0;
    for (let d = ageDays; d >= 0 && remaining > 0; d--) {
      const share = d === 0 ? remaining : Math.round(remaining * 0.18);
      series[days - 1 - d].views += share;
      remaining -= share;
    }
  }
  const topHashtags = new Map<string, number>();
  for (const v of videos) for (const t of v.hashtags ?? []) topHashtags.set(t, (topHashtags.get(t) ?? 0) + 1);
  return {
    totals,
    followers: me.followerCount ?? 0,
    following: me.followingCount ?? 0,
    totalLikes: me.likeCount ?? 0,
    videoCount: videos.length,
    series,
    topVideos: videos.slice(0, 5).map((v) => ({
      id: String(v._id),
      caption: v.caption,
      viewCount: v.viewCount ?? 0,
      likeCount: v.likeCount ?? 0,
      shareCount: v.shareCount ?? 0,
    })),
    topHashtags: [...topHashtags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tag, count]) => ({ tag, count })),
  };
}

export { engagementScore };
export type { ViewerSignals };
