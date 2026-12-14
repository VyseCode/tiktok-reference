import type { CommentDoc, NotificationDoc, SoundDoc, UserDoc, VideoDoc } from "@/lib/models";
import type { CommentDTO, NotificationDTO, PublicUser, SoundDTO, VideoDTO, VideoReason } from "./types";

type LeanUser = UserDoc & { _id: unknown };
type LeanVideo = VideoDoc & { _id: unknown };
type LeanSound = SoundDoc & { _id: unknown };
type LeanComment = CommentDoc & { _id: unknown };
type LeanNotification = NotificationDoc & { _id: unknown };

export function publicUser(u: LeanUser, opts?: { followingIds?: Set<string>; selfId?: string | null }): PublicUser {
  const id = String(u._id);
  return {
    id,
    username: u.username,
    displayName: u.displayName,
    bio: u.bio ?? "",
    avatarHue: u.avatarHue ?? 340,
    isPrivate: Boolean(u.isPrivate),
    followerCount: u.followerCount ?? 0,
    followingCount: u.followingCount ?? 0,
    likeCount: u.likeCount ?? 0,
    ...(opts?.selfId !== undefined ? { isSelf: id === opts.selfId } : {}),
    ...(opts?.followingIds ? { isFollowing: opts.followingIds.has(id) } : {}),
  };
}

export function soundDTO(s: LeanSound): SoundDTO {
  return {
    id: String(s._id),
    title: s.title,
    artist: s.artist,
    durationSec: s.durationSec,
    hue: s.hue ?? 200,
    usageCount: s.usageCount ?? 0,
  };
}

export type VideoHydration = {
  author: LeanUser;
  sound: LeanSound;
  likedByMe: boolean;
  savedByMe: boolean;
  watchProgressSec: number;
  reasons: VideoReason[];
  duetSource?: { video: LeanVideo; author: LeanUser } | null;
  stitchSource?: { video: LeanVideo; author: LeanUser } | null;
};

export function videoDTO(v: LeanVideo, h: VideoHydration): VideoDTO {
  return {
    id: String(v._id),
    caption: v.caption,
    hashtags: v.hashtags ?? [],
    durationSec: v.durationSec,
    hueA: v.hueA ?? 340,
    hueB: v.hueB ?? 200,
    pattern: v.pattern ?? "waves",
    glyph: v.glyph ?? "♪",
    isDuet: Boolean(v.isDuet),
    duetWith: h.duetSource
      ? {
          id: String(h.duetSource.video._id),
          hueA: h.duetSource.video.hueA ?? 340,
          hueB: h.duetSource.video.hueB ?? 200,
          pattern: h.duetSource.video.pattern ?? "waves",
          glyph: h.duetSource.video.glyph ?? "♪",
          authorUsername: h.duetSource.author.username,
        }
      : null,
    isStitch: Boolean(v.isStitch),
    stitchWith: h.stitchSource
      ? {
          id: String(h.stitchSource.video._id),
          hueA: h.stitchSource.video.hueA ?? 340,
          hueB: h.stitchSource.video.hueB ?? 200,
          pattern: h.stitchSource.video.pattern ?? "waves",
          glyph: h.stitchSource.video.glyph ?? "♪",
          authorUsername: h.stitchSource.author.username,
          startSec: v.stitchStartSec ?? 0,
          endSec: v.stitchEndSec ?? 0,
        }
      : null,
    isLive: Boolean(v.isLive),
    liveViewers: v.liveViewers ?? 0,
    viewCount: v.viewCount ?? 0,
    likeCount: v.likeCount ?? 0,
    commentCount: v.commentCount ?? 0,
    shareCount: v.shareCount ?? 0,
    saveCount: v.saveCount ?? 0,
    engagementScore: v.engagementScore ?? 0,
    reasons: h.reasons,
    likedByMe: h.likedByMe,
    savedByMe: h.savedByMe,
    watchProgressSec: h.watchProgressSec,
    author: publicUser(h.author),
    sound: soundDTO(h.sound),
    createdAt: v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt),
  };
}

export function commentDTO(
  c: LeanComment,
  author: LeanUser,
  opts: { likedByMe: boolean; replies: CommentDTO[]; selfId?: string | null },
): CommentDTO {
  return {
    id: String(c._id),
    body: c.body,
    likeCount: c.likeCount ?? 0,
    likedByMe: opts.likedByMe,
    isPinned: Boolean(c.isPinned),
    status: c.status === "held" ? "held" : "visible",
    createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
    author: publicUser(author, { selfId: opts.selfId ?? null }),
    replies: opts.replies,
  };
}

export function notificationDTO(n: LeanNotification, actor: LeanUser): NotificationDTO {
  return {
    id: String(n._id),
    type: n.type,
    message: n.message,
    isRead: Boolean(n.isRead),
    createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : String(n.createdAt),
    actor: publicUser(actor),
    videoId: n.videoId ? String(n.videoId) : null,
  };
}
