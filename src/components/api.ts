"use client";

import type { CommentDTO, NotificationDTO, PublicUser, SoundDTO, VideoDTO } from "@/lib/domain/types";

export type ApiEnvelope<T> = { ok: true; data: T; meta?: { nextCursor: string | null; limit?: number } };
export type ApiFailure = { ok: false; error: { code: string; message: string; details?: Record<string, string> } };

export class ClientApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, string>,
  ) {
    super(message);
  }
}

async function requestFull<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | ApiFailure | null;
  if (!body || body.ok !== true) {
    const failure = body as ApiFailure | null;
    throw new ClientApiError(
      res.status,
      failure?.error?.code ?? "NETWORK",
      failure?.error?.message ?? "Something went wrong. Please try again.",
      failure?.error?.details,
    );
  }
  return body;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return (await requestFull<T>(path, init)).data;
}

async function requestWithMeta<T>(path: string, init?: RequestInit): Promise<T & { nextCursor: string | null }> {
  const body = await requestFull<T>(path, init);
  return { ...body.data, nextCursor: body.meta?.nextCursor ?? null };
}

const post = <T>(path: string, payload?: unknown) =>
  request<T>(path, { method: "POST", body: payload === undefined ? undefined : JSON.stringify(payload) });

export const api = {
  me: () => request<{ user: PublicUser | null }>("/api/auth/me"),
  register: (input: { username: string; email: string; password: string; displayName: string }) =>
    post<{ user: PublicUser }>("/api/auth/register", input),
  login: (input: { email: string; password: string }) => post<{ user: PublicUser }>("/api/auth/login", input),
  logout: () => post<{ loggedOut: boolean }>("/api/auth/logout"),
  feed: (tab: "foryou" | "following", cursor?: string | null, limit = 10) =>
    request<{ videos: VideoDTO[] }>(`/api/feed?tab=${tab}&limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  video: (id: string) => request<{ video: VideoDTO }>(`/api/videos/${id}`),
  createVideo: (input: Record<string, unknown>) => post<{ video: VideoDTO }>("/api/videos", input),
  deleteVideo: (id: string) => request<{ deleted: boolean }>(`/api/videos/${id}`, { method: "DELETE" }),
  like: (id: string) => post<{ liked: boolean; likeCount: number }>(`/api/videos/${id}/like`),
  save: (id: string) => post<{ saved: boolean; saveCount: number }>(`/api/videos/${id}/save`),
  share: (id: string) => post<{ shareCount: number }>(`/api/videos/${id}/share`),
  watch: (id: string, progressSec: number, completed: boolean) =>
    post<{ progressSec: number; completed: boolean }>(`/api/videos/${id}/view`, { progressSec, completed }),
  comments: (videoId: string, cursor?: string | null) =>
    requestWithMeta<{ comments: CommentDTO[] }>(`/api/videos/${videoId}/comments?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  addComment: (videoId: string, body: string, parentId?: string | null) =>
    post<{ comment: CommentDTO }>(`/api/videos/${videoId}/comments`, { body, parentId: parentId ?? null }),
  likeComment: (id: string) => post<{ liked: boolean; likeCount: number }>(`/api/comments/${id}/like`),
  deleteComment: (id: string) => request<{ deleted: boolean }>(`/api/comments/${id}`, { method: "DELETE" }),
  pinComment: (id: string) => post<{ comment: CommentDTO }>(`/api/comments/${id}/pin`),
  unpinComment: (id: string) => post<{ comment: CommentDTO }>(`/api/comments/${id}/unpin`),
  approveComment: (id: string) => post<{ comment: CommentDTO }>(`/api/comments/${id}/approve`),
  user: (username: string) => request<{ user: PublicUser }>(`/api/users/${encodeURIComponent(username)}`),
  userVideos: (username: string, cursor?: string | null) =>
    requestWithMeta<{ videos: VideoDTO[] }>(`/api/users/${encodeURIComponent(username)}/videos?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  followers: (username: string, cursor?: string | null) =>
    requestWithMeta<{ users: PublicUser[] }>(`/api/users/${encodeURIComponent(username)}/followers?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  following: (username: string, cursor?: string | null) =>
    requestWithMeta<{ users: PublicUser[] }>(`/api/users/${encodeURIComponent(username)}/following?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  follow: (username: string) => post<{ following: boolean; followerCount: number }>(`/api/users/${encodeURIComponent(username)}/follow`),
  sounds: (cursor?: string | null) =>
    requestWithMeta<{ sounds: SoundDTO[] }>(`/api/sounds?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  sound: (id: string) =>
    request<{
      sound: SoundDTO;
      usageSeries: { date: string; count: number }[];
      videos: Array<{ id: string; caption: string; hueA: number; hueB: number; pattern: string; glyph: string; viewCount: number; likeCount: number }>;
    }>(`/api/sounds/${id}`),
  search: (q: string, type: string) =>
    request<{
      users: PublicUser[];
      videos: Array<{ id: string; caption: string; hueA: number; hueB: number; pattern: string; glyph: string; viewCount: number; likeCount: number; authorUsername: string }>;
      hashtags: Array<{ tag: string; videoCount: number }>;
    }>(`/api/search?q=${encodeURIComponent(q)}&type=${type}`),
  discover: () => request<{ hashtags: Array<{ tag: string; videoCount: number }> }>("/api/discover"),
  suggestions: () => request<{ users: PublicUser[] }>("/api/suggestions"),
  live: () => request<{ videos: VideoDTO[] }>("/api/live"),
  notifications: (cursor?: string | null) =>
    requestWithMeta<{ notifications: NotificationDTO[]; unreadCount: number }>(`/api/notifications?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  markRead: (input: { ids?: string[]; all?: boolean }) =>
    post<{ updated: number; unreadCount: number }>("/api/notifications/read", input),
  updateProfile: (patch: Record<string, unknown>) =>
    request<{ user: PublicUser }>("/api/me/profile", { method: "PATCH", body: JSON.stringify(patch) }),
  settings: () =>
    request<{ settings: Record<string, boolean> & { commentFilterKeywords?: string[] } }>("/api/me/settings"),
  updateSettings: (patch: Record<string, unknown>) =>
    request<{ settings: Record<string, boolean> & { commentFilterKeywords?: string[] } }>("/api/me/settings", { method: "PATCH", body: JSON.stringify(patch) }),
  liked: (cursor?: string | null) =>
    requestWithMeta<{ videos: VideoDTO[] }>(`/api/me/liked?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  saved: (cursor?: string | null) =>
    requestWithMeta<{ videos: VideoDTO[] }>(`/api/me/saved?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  history: (cursor?: string | null) =>
    requestWithMeta<{ videos: VideoDTO[] }>(`/api/me/history?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  clearHistory: () => request<{ cleared: number }>("/api/me/history", { method: "DELETE" }),
  analytics: () =>
    request<{
      analytics: {
        totals: { views: number; likes: number; comments: number; shares: number; saves: number };
        followers: number;
        following: number;
        totalLikes: number;
        videoCount: number;
        series: { date: string; views: number }[];
        topVideos: Array<{ id: string; caption: string; viewCount: number; likeCount: number; shareCount: number }>;
        topHashtags: Array<{ tag: string; count: number }>;
      };
    }>("/api/me/analytics"),
};
