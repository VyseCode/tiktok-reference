export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarHue: number;
  isPrivate: boolean;
  followerCount: number;
  followingCount: number;
  likeCount: number;
  isFollowing?: boolean;
  isSelf?: boolean;
};

export type SoundDTO = {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  hue: number;
  usageCount: number;
};

export type VideoReason = { kind: string; label: string };

export type VideoDTO = {
  id: string;
  caption: string;
  hashtags: string[];
  durationSec: number;
  hueA: number;
  hueB: number;
  pattern: string;
  glyph: string;
  isDuet: boolean;
  duetWith: { id: string; hueA: number; hueB: number; pattern: string; glyph: string; authorUsername: string } | null;
  isStitch: boolean;
  stitchWith: {
    id: string;
    hueA: number;
    hueB: number;
    pattern: string;
    glyph: string;
    authorUsername: string;
    startSec: number;
    endSec: number;
  } | null;
  isLive: boolean;
  liveViewers: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  saveCount: number;
  engagementScore: number;
  reasons: VideoReason[];
  likedByMe: boolean;
  savedByMe: boolean;
  watchProgressSec: number;
  author: PublicUser;
  sound: SoundDTO;
  createdAt: string;
};

export type CommentDTO = {
  id: string;
  body: string;
  likeCount: number;
  likedByMe: boolean;
  isPinned: boolean;
  status: "visible" | "held";
  createdAt: string;
  author: PublicUser;
  replies: CommentDTO[];
};

export type NotificationDTO = {
  id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  actor: PublicUser;
  videoId: string | null;
};

export type PageMeta = { nextCursor: string | null; limit: number };
