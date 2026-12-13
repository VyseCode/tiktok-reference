import type { VideoReason } from "./types";

/**
 * Pure ranking + recommendation-reason logic (unit-tested, no DB).
 * The feed service feeds these functions with batched engagement data.
 */

export type RankableVideo = {
  id: string;
  authorId: string;
  hashtags: string[];
  soundId: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  saveCount: number;
  createdAt: Date;
};

export type ViewerSignals = {
  followingIds: Set<string>;
  likedHashtags: Set<string>;
  likedSoundIds: Set<string>;
  likedAuthorIds: Set<string>;
  isLoggedIn: boolean;
};

/** Engagement score: weighted interactions per view, recency-decayed. */
export function engagementScore(v: RankableVideo, now: Date = new Date()): number {
  const interactions = v.likeCount * 3 + v.commentCount * 5 + v.shareCount * 8 + v.saveCount * 6;
  const rate = interactions / Math.max(v.viewCount, 1);
  const ageDays = Math.max(0, (now.getTime() - v.createdAt.getTime()) / 86_400_000);
  const recency = 1 / (1 + ageDays * 0.35);
  const popularity = Math.log10(v.viewCount + 10);
  return Math.round((rate * 100 + popularity * 4) * recency * 100) / 100;
}

export function scoreForViewer(v: RankableVideo, signals: ViewerSignals, now: Date = new Date()): number {
  let score = engagementScore(v, now);
  if (signals.followingIds.has(v.authorId)) score += 25;
  if (signals.likedAuthorIds.has(v.authorId)) score += 12;
  const tagHits = v.hashtags.filter((t) => signals.likedHashtags.has(t)).length;
  score += tagHits * 9;
  if (signals.likedSoundIds.has(v.soundId)) score += 7;
  return Math.round(score * 100) / 100;
}

export function reasonsFor(v: RankableVideo, signals: ViewerSignals): VideoReason[] {
  const reasons: VideoReason[] = [];
  if (signals.followingIds.has(v.authorId)) {
    reasons.push({ kind: "following", label: "From someone you follow" });
  }
  const tagHits = v.hashtags.filter((t) => signals.likedHashtags.has(t));
  if (tagHits.length > 0) {
    reasons.push({ kind: "hashtag", label: `Because you liked #${tagHits[0]}` });
  }
  if (signals.likedAuthorIds.has(v.authorId) && !signals.followingIds.has(v.authorId)) {
    reasons.push({ kind: "author", label: "More from a creator you liked" });
  }
  if (signals.likedSoundIds.has(v.soundId)) {
    reasons.push({ kind: "sound", label: "Uses a sound you liked" });
  }
  const rate = (v.likeCount * 3 + v.commentCount * 5 + v.shareCount * 8) / Math.max(v.viewCount, 1);
  if (rate > 0.12) reasons.push({ kind: "trending", label: "Trending — high engagement right now" });
  if (v.viewCount >= 100_000) reasons.push({ kind: "popular", label: "Popular with Pulse viewers" });
  if (reasons.length === 0) {
    reasons.push(
      signals.isLoggedIn
        ? { kind: "discover", label: "New to you — based on what's popular" }
        : { kind: "popular", label: "Popular with Pulse viewers" },
    );
  }
  return reasons.slice(0, 3);
}

/** Deterministic 14-day usage series for a sound (seeded by id hash). */
export function soundUsageSeries(soundId: string, usageCount: number, days = 14): { date: string; count: number }[] {
  let hash = 0;
  for (let i = 0; i < soundId.length; i++) hash = (hash * 31 + soundId.charCodeAt(i)) >>> 0;
  const out: { date: string; count: number }[] = [];
  const today = new Date();
  let weightsSum = 0;
  const weights: number[] = [];
  for (let d = 0; d < days; d++) {
    hash = (hash * 1103515245 + 12345) >>> 0;
    const w = 0.4 + ((hash % 1000) / 1000) * (1 + d / days); // gentle upward trend
    weights.push(w);
    weightsSum += w;
  }
  for (let d = 0; d < days; d++) {
    const date = new Date(today);
    date.setDate(today.getDate() - (days - 1 - d));
    const count = Math.max(0, Math.round((usageCount * weights[d]) / weightsSum));
    out.push({ date: date.toISOString().slice(0, 10), count });
  }
  return out;
}
