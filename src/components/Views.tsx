"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ClientApiError } from "@/components/api";
import { GradientPane } from "@/components/SimulatedVideo";
import { Avatar, Badge, Button, EmptyState, ErrorState, Switch, Tabs, TextField, formatCount } from "@/components/ui/primitives";
import { ChartIcon, ClockIcon, EyeIcon, HeartIcon, MusicIcon, PlayIcon, SearchIcon, TrashIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import type { PublicUser, SoundDTO, VideoDTO } from "@/lib/domain/types";

/* ---------- shared bits ---------- */

export function VideoGridTile({
  video,
  onOpen,
  progressLabel,
}: {
  video: VideoDTO;
  onOpen: (id: string) => void;
  progressLabel?: string;
}) {
  return (
    <button onClick={() => onOpen(video.id)} className="group relative block aspect-[3/4] w-full overflow-hidden rounded-[4px] bg-bg-card text-left" aria-label={`Watch video by ${video.author.username}`}>
      <GradientPane spec={{ hueA: video.hueA, hueB: video.hueB, pattern: video.pattern, glyph: video.glyph }} playing={false} />
      <span className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white">
          <PlayIcon size={22} />
        </span>
      </span>
      <span className="absolute bottom-2 left-2 flex items-center gap-1 text-xs font-bold text-white drop-shadow">
        <PlayIcon size={12} /> {formatCount(video.viewCount)}
      </span>
      {video.isDuet ? <span className="absolute right-2 top-2"><Badge tone="muted">Duet</Badge></span> : null}
      {video.isStitch ? <span className="absolute right-2 top-2"><Badge tone="muted">Stitch</Badge></span> : null}
      {progressLabel ? (
        <span className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-[11px] font-semibold text-white">{progressLabel}</span>
      ) : null}
    </button>
  );
}

function useInfiniteScroll<T>(
  loader: (cursor: string | null) => Promise<{ items: T[]; nextCursor: string | null }>,
) {
  const [items, setItems] = useState<T[]>([]);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loaderRef = useRef(loader);
  const cursorRef = useRef<string | null>(null);
  const loadingRef = useRef(false);
  const doneRef = useRef(false);

  const loadMore = useCallback(async (cur: string | null, replace: boolean) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const d = await loaderRef.current(cur);
      setItems((prev) => (replace ? d.items : [...prev, ...d.items]));
      cursorRef.current = d.nextCursor;
      doneRef.current = d.nextCursor === null;
      setDone(d.nextCursor === null);
    } catch (e) {
      setError(e instanceof ClientApiError ? e.message : "Could not load. Please try again.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loaderRef.current = loader;
  }, [loader]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setItems([]);
      cursorRef.current = null;
      doneRef.current = false;
      setDone(false);
      void loadMore(null, true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadMore]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !doneRef.current && !loadingRef.current) {
          void loadMore(cursorRef.current, false);
        }
      },
      { rootMargin: "400px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [items.length, loadMore]);

  return { items, loading, error, done, sentinelRef, retry: () => void loadMore(null, true) };
}

/* ---------- Profile ---------- */

export function ProfileView({
  username,
  me,
  onFollowToggle,
  onOpenVideo,
  onOpenFollowList,
  onEditProfile,
  onRequireAuth,
}: {
  username: string;
  me: PublicUser | null;
  onFollowToggle: (user: PublicUser) => void;
  onOpenVideo: (id: string) => void;
  onOpenFollowList: (username: string, kind: "followers" | "following") => void;
  onEditProfile: () => void;
  onRequireAuth: () => void;
}) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState("videos");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setUser(null);
      setError(null);
    }, 0);
    api.user(username)
      .then((d) => { if (!cancelled) setUser(d.user); })
      .catch((e) => { if (!cancelled) setError(e instanceof ClientApiError ? e.message : "Could not load profile."); });
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [username]);

  const isSelf = Boolean(me && user && me.id === user.id);
  const showLiked = isSelf || (user && !user.isPrivate);

  if (error) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <EmptyState title="Profile unavailable" body={error} />
      </div>
    );
  }
  if (!user) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10" aria-label="Loading profile">
        <div className="flex flex-col items-center gap-3">
          <div className="skeleton h-24 w-24 rounded-full" />
          <div className="skeleton h-5 w-40 rounded" />
          <div className="skeleton h-4 w-56 rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <div className="flex flex-col items-center text-center">
          <Avatar username={user.username} displayName={user.displayName} hue={user.avatarHue} size={96} />
          <h1 className="mt-4 text-[32px] font-bold leading-tight">@{user.username}</h1>
          <p className="text-base text-text-secondary">{user.displayName}</p>
          <div className="mt-4 flex items-center gap-8">
            <button onClick={() => onOpenFollowList(user.username, "following")} className="text-center">
              <span className="block text-base font-bold">{formatCount(user.followingCount)}</span>
              <span className="text-sm text-text-muted">Following</span>
            </button>
            <button onClick={() => onOpenFollowList(user.username, "followers")} className="text-center">
              <span className="block text-base font-bold">{formatCount(user.followerCount)}</span>
              <span className="text-sm text-text-muted">Followers</span>
            </button>
            <div className="text-center">
              <span className="block text-base font-bold">{formatCount(user.likeCount)}</span>
              <span className="text-sm text-text-muted">Likes</span>
            </div>
          </div>
          <div className="mt-4">
            {isSelf ? (
              <Button variant="secondary" onClick={onEditProfile}>Edit profile</Button>
            ) : (
              <Button onClick={() => (me ? onFollowToggle(user) : onRequireAuth())} className="min-w-[160px]">
                {user.isFollowing ? "Following" : "Follow"}
              </Button>
            )}
          </div>
          {user.bio ? <p className="mt-4 max-w-md text-sm leading-5">{user.bio}</p> : null}
          {user.isPrivate && !isSelf ? (
            <p className="mt-3 text-sm text-text-muted">This account is private. Videos and liked videos are hidden.</p>
          ) : null}
        </div>

        <div className="mt-8">
          <Tabs
            tabs={[
              { id: "videos", label: "Videos" },
              ...(showLiked ? [{ id: "liked", label: "Liked" }] : []),
              ...(isSelf ? [{ id: "saved", label: "Saved" }] : []),
            ]}
            active={tab}
            onChange={setTab}
          />
          <ProfileGrid tab={tab} username={user.username} isSelf={isSelf} onOpenVideo={onOpenVideo} />
        </div>
      </div>
    </div>
  );
}

function ProfileGrid({
  tab,
  username,
  isSelf,
  onOpenVideo,
}: {
  tab: string;
  username: string;
  isSelf: boolean;
  onOpenVideo: (id: string) => void;
}) {
  const loader = useCallback(
    async (cursor: string | null) => {
      const d =
        tab === "videos"
          ? await api.userVideos(username, cursor)
          : tab === "liked"
            ? isSelf
              ? await api.liked(cursor)
              : await api.userVideos(username, cursor)
            : await api.saved(cursor);
      return { items: d.videos, nextCursor: d.nextCursor };
    },
    [tab, username, isSelf],
  );
  const { items: videos, loading, error, done, sentinelRef, retry } = useInfiniteScroll<VideoDTO>(loader);

  if (loading && videos.length === 0) {
    return (
      <div className="grid grid-cols-3 gap-1 pt-2" aria-label="Loading videos">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton aspect-[3/4] w-full rounded-[4px]" />
        ))}
      </div>
    );
  }
  if (error && videos.length === 0) return <ErrorState message={error} onRetry={retry} />;
  if (videos.length === 0) {
    return (
      <EmptyState
        title={tab === "videos" ? "No videos yet" : tab === "liked" ? "No liked videos" : "Nothing saved"}
        body={tab === "videos" ? "Videos this creator publishes will appear here." : "Videos you interact with will appear here."}
      />
    );
  }
  return (
    <div>
      <div className="grid grid-cols-3 gap-1 pt-2">
        {videos.map((v) => (
          <VideoGridTile key={v.id} video={v} onOpen={onOpenVideo} />
        ))}
      </div>
      {loading ? (
        <div className="flex justify-center py-4" aria-label="Loading more videos">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-text-muted border-t-transparent" />
        </div>
      ) : null}
      {!done ? <div ref={sentinelRef} className="h-4" /> : null}
    </div>
  );
}

/* ---------- Search ---------- */

export function SearchView({
  initialQuery,
  me,
  onOpenProfile,
  onOpenVideo,
  onFollowToggle,
  onHashtag,
}: {
  initialQuery: string;
  me: PublicUser | null;
  onOpenProfile: (username: string) => void;
  onOpenVideo: (id: string) => void;
  onFollowToggle: (user: PublicUser) => void;
  onHashtag: (tag: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState("all");
  const [results, setResults] = useState<Awaited<ReturnType<typeof api.search>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(initialQuery), 0);
    return () => window.clearTimeout(timer);
  }, [initialQuery]);

  const run = useCallback(
    async (q: string, t: string) => {
      if (q.trim().length < 2) {
        setResults(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        setResults(await api.search(q.trim(), t));
      } catch (e) {
        setError(e instanceof ClientApiError ? e.message : "Search failed.");
        setResults(null);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void run(query, type), 0);
    return () => window.clearTimeout(timer);
  }, [query, type, run]);

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <form
          onSubmit={(e) => e.preventDefault()}
          className="flex h-12 items-center gap-2 rounded-full bg-bg-card px-4 focus-within:ring-1 focus-within:ring-border-subtle"
        >
          <SearchIcon size={20} className="text-text-muted" />
          <label className="sr-only" htmlFor="search-input">Search Pulse</label>
          <input
            id="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search users, videos, hashtags…"
            className="w-full bg-transparent text-base placeholder:text-text-muted focus:outline-none"
          />
        </form>

        <div className="mt-5">
          <Tabs
            tabs={[
              { id: "all", label: "All" },
              { id: "users", label: "Users" },
              { id: "videos", label: "Videos" },
              { id: "hashtags", label: "Hashtags" },
            ]}
            active={type}
            onChange={setType}
          />
        </div>

        {query.trim().length < 2 ? (
          <EmptyState title="Type at least 2 characters" body="Search for creators, captions, or hashtags like #dance." />
        ) : loading ? (
          <div className="flex flex-col gap-3 pt-6" aria-label="Searching">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="skeleton h-12 w-12 rounded-full" />
                <div className="flex-1">
                  <div className="skeleton h-3 w-32 rounded" />
                  <div className="skeleton mt-2 h-3 w-48 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void run(query, type)} />
        ) : results && results.users.length === 0 && results.videos.length === 0 && results.hashtags.length === 0 ? (
          <EmptyState title={`No results for “${query}”`} body="Try a different spelling, or browse trending hashtags in the sidebar." />
        ) : results ? (
          <div className="flex flex-col gap-8 pt-6">
            {(type === "all" || type === "users") && results.users.length > 0 ? (
              <section>
                <h2 className="mb-2 text-sm font-bold text-text-muted">Users</h2>
                {results.users.map((u) => (
                  <div key={u.id} className="flex items-center gap-3 rounded-[4px] px-2 py-2 transition hover:bg-bg-hover">
                    <button onClick={() => onOpenProfile(u.username)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <Avatar username={u.username} displayName={u.displayName} hue={u.avatarHue} size={48} />
                      <span className="min-w-0">
                        <span className="block truncate font-bold">@{u.username}</span>
                        <span className="block truncate text-sm text-text-muted">{u.displayName} · {formatCount(u.followerCount)} followers</span>
                      </span>
                    </button>
                    {me && me.id !== u.id ? (
                      <Button size="sm" variant={u.isFollowing ? "secondary" : "primary"} onClick={() => onFollowToggle(u)}>
                        {u.isFollowing ? "Following" : "Follow"}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </section>
            ) : null}

            {(type === "all" || type === "hashtags") && results.hashtags.length > 0 ? (
              <section>
                <h2 className="mb-2 text-sm font-bold text-text-muted">Hashtags</h2>
                {results.hashtags.map((h) => (
                  <button key={h.tag} onClick={() => onHashtag(h.tag)} className="flex w-full items-center gap-3 rounded-[4px] px-2 py-2.5 text-left transition hover:bg-bg-hover">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bg-card text-lg font-bold">#</span>
                    <span>
                      <span className="block font-bold">{h.tag}</span>
                      <span className="block text-sm text-text-muted">{formatCount(h.videoCount)} videos</span>
                    </span>
                  </button>
                ))}
              </section>
            ) : null}

            {(type === "all" || type === "videos") && results.videos.length > 0 ? (
              <section>
                <h2 className="mb-2 text-sm font-bold text-text-muted">Videos</h2>
                <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
                  {results.videos.map((v) => (
                    <button key={v.id} onClick={() => onOpenVideo(v.id)} className="group relative block aspect-[3/4] w-full overflow-hidden rounded-[4px] bg-bg-card text-left" aria-label={`Watch video by ${v.authorUsername}`}>
                      <GradientPane spec={{ hueA: v.hueA, hueB: v.hueB, pattern: v.pattern, glyph: v.glyph }} playing={false} />
                      <span className="absolute bottom-2 left-2 flex items-center gap-1 text-xs font-bold text-white drop-shadow">
                        <PlayIcon size={12} /> {formatCount(v.viewCount)}
                      </span>
                      <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-6 text-[11px] text-white">
                        @{v.authorUsername}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- Sounds ---------- */

export function SoundsView({ onOpenSound }: { onOpenSound: (id: string) => void }) {
  const { items, loading, error, done, sentinelRef, retry } = useInfiniteScroll<SoundDTO>(
    async (cursor) => {
      const d = await api.sounds(cursor);
      return { items: d.sounds, nextCursor: d.nextCursor };
    },
  );

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <h1 className="flex items-center gap-2 text-xl font-bold">
          <MusicIcon size={22} className="text-accent" /> Sounds
        </h1>
        <p className="mt-1 text-sm text-text-muted">Original and trending sounds on Pulse, ranked by use.</p>
        {error && items.length === 0 ? (
          <ErrorState message={error} onRetry={retry} />
        ) : items.length === 0 && !loading ? (
          <EmptyState title="No sounds yet" body="Sounds will appear here once creators publish." />
        ) : (
          <div className="mt-4 flex flex-col">
            {items.map((s, i) => (
              <button key={s.id} onClick={() => onOpenSound(s.id)} className="flex items-center gap-3 rounded-[4px] px-3 py-3 text-left transition hover:bg-bg-hover">
                <span className="w-6 text-center text-sm font-bold text-text-muted">{i + 1}</span>
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
                  style={{ background: `linear-gradient(135deg, hsl(${s.hue} 85% 50%), hsl(${(s.hue + 70) % 360} 85% 40%))` }}
                  aria-hidden="true"
                >
                  <MusicIcon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{s.title}</span>
                  <span className="block truncate text-xs text-text-muted">{s.artist} · {s.durationSec}s</span>
                </span>
                <span className="text-sm text-text-muted">{formatCount(s.usageCount)} videos</span>
              </button>
            ))}
            {loading ? (
              <div className="flex flex-col gap-3 py-4" aria-label="Loading sounds">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3 px-3">
                    <div className="skeleton h-11 w-11 rounded-full" />
                    <div className="skeleton h-3 w-40 rounded" />
                  </div>
                ))}
              </div>
            ) : null}
            {!done ? <div ref={sentinelRef} className="h-4" /> : null}
          </div>
        )}
      </div>
    </div>
  );
}

export function SoundDetailView({
  soundId,
  onOpenVideo,
}: {
  soundId: string;
  onOpenVideo: (id: string) => void;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.sound>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setData(null);
      setError(null);
    }, 0);
    api.sound(soundId)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e instanceof ClientApiError ? e.message : "Could not load sound."); });
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [soundId]);

  if (error) return <div className="mx-auto w-full max-w-3xl px-4 py-10"><EmptyState title="Sound unavailable" body={error} /></div>;
  if (!data) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8" aria-label="Loading sound">
        <div className="skeleton h-24 w-full rounded-lg" />
        <div className="skeleton mt-4 h-32 w-full rounded-lg" />
      </div>
    );
  }
  const max = Math.max(1, ...data.usageSeries.map((p) => p.count));
  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <div className="flex items-center gap-4">
          <span
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full text-white"
            style={{ background: `conic-gradient(hsl(${data.sound.hue} 85% 50%), hsl(${(data.sound.hue + 90) % 360} 85% 40%), hsl(${data.sound.hue} 85% 50%))` }}
            aria-hidden="true"
          >
            <MusicIcon size={30} />
          </span>
          <div>
            <h1 className="text-xl font-bold">{data.sound.title}</h1>
            <p className="text-sm text-text-muted">{data.sound.artist} · {data.sound.durationSec}s</p>
            <p className="mt-1 text-sm font-semibold">{formatCount(data.sound.usageCount)} videos use this sound</p>
          </div>
        </div>

        <section className="mt-6 rounded-lg bg-bg-panel p-4" aria-label="Sound usage over the last 14 days">
          <h2 className="mb-3 text-sm font-bold">Usage — last 14 days</h2>
          <div className="flex h-28 items-end gap-1.5" role="img" aria-label={`Bar chart of daily uses, peaking at ${max}`}>
            {data.usageSeries.map((p) => (
              <div key={p.date} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full rounded-t-[3px] bg-accent/80 transition hover:bg-accent"
                  style={{ height: `${Math.max(4, (p.count / max) * 100)}%` }}
                  title={`${p.date}: ${p.count} videos`}
                />
                <span className="text-[9px] text-text-muted">{p.date.slice(8)}</span>
              </div>
            ))}
          </div>
        </section>

        <h2 className="mb-2 mt-8 text-sm font-bold text-text-muted">Videos with this sound</h2>
        {data.videos.length === 0 ? (
          <EmptyState title="No videos yet" body="Be the first to create with this sound." />
        ) : (
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
            {data.videos.map((v) => (
              <button key={v.id} onClick={() => onOpenVideo(v.id)} className="relative block aspect-[3/4] w-full overflow-hidden rounded-[4px] bg-bg-card text-left" aria-label="Watch video">
                <GradientPane spec={{ hueA: v.hueA, hueB: v.hueB, pattern: v.pattern, glyph: v.glyph }} playing={false} />
                <span className="absolute bottom-2 left-2 flex items-center gap-1 text-xs font-bold text-white drop-shadow">
                  <PlayIcon size={12} /> {formatCount(v.viewCount)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Notifications ---------- */

const NOTIF_ICON: Record<string, string> = {
  like: "liked your video.",
  comment: "commented on your video.",
  follow: "started following you.",
  share: "shared your video.",
  mention: "mentioned you.",
  duet: "dueted your video.",
  stitch: "stitched your video.",
};

export function NotificationsView({
  onOpenVideo,
  onOpenProfile,
  onUnreadChange,
}: {
  onOpenVideo: (id: string) => void;
  onOpenProfile: (username: string) => void;
  onUnreadChange: (n: number) => void;
}) {
  const [items, setItems] = useState<Awaited<ReturnType<typeof api.notifications>>["notifications"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api.notifications();
      setItems(d.notifications);
      onUnreadChange(d.unreadCount);
    } catch (e) {
      setError(e instanceof ClientApiError ? e.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const markAll = async () => {
    try {
      const d = await api.markRead({ all: true });
      onUnreadChange(d.unreadCount);
      setItems((cur) => cur.map((n) => ({ ...n, isRead: true })));
    } catch {
      /* keep state */
    }
  };

  const open = async (n: (typeof items)[number]) => {
    if (!n.isRead) {
      setItems((cur) => cur.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      api.markRead({ ids: [n.id] }).then((d) => onUnreadChange(d.unreadCount)).catch(() => {});
    }
    if (n.videoId) onOpenVideo(n.videoId);
    else onOpenProfile(n.actor.username);
  };

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl px-4 py-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-bold">Inbox</h1>
          <Button variant="ghost" size="sm" onClick={() => void markAll()}>Mark all read</Button>
        </div>
        {loading ? (
          <div className="flex flex-col gap-3" aria-label="Loading notifications">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="skeleton h-11 w-11 rounded-full" />
                <div className="skeleton h-3 w-56 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : items.length === 0 ? (
          <EmptyState title="No notifications yet" body="Likes, comments, follows and mentions will show up here." />
        ) : (
          <div className="flex flex-col">
            {items.map((n) => (
              <button key={n.id} onClick={() => void open(n)} className={cn("flex items-start gap-3 rounded-[4px] px-3 py-3 text-left transition hover:bg-bg-hover", !n.isRead && "bg-bg-card")}>
                <Avatar username={n.actor.username} displayName={n.actor.displayName} hue={n.actor.avatarHue} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">
                    <span className="font-bold">@{n.actor.username}</span>{" "}
                    <span className="text-text-secondary">{NOTIF_ICON[n.type] ?? "interacted with you."}</span>
                  </span>
                  <span className="block truncate text-sm text-text-muted">{n.message}</span>
                  <span className="mt-0.5 block text-xs text-text-muted">{new Date(n.createdAt).toLocaleString()}</span>
                </span>
                {!n.isRead ? <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-label="Unread" /> : null}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Settings ---------- */

export function SettingsView({
  me,
  onProfileUpdated,
  toast,
}: {
  me: PublicUser;
  onProfileUpdated: (user: PublicUser) => void;
  toast: (msg: string) => void;
}) {
  const [displayName, setDisplayName] = useState(me.displayName);
  const [bio, setBio] = useState(me.bio);
  const [avatarHue, setAvatarHue] = useState(me.avatarHue);
  const [settings, setSettings] = useState<Record<string, boolean>>({});
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.settings()
      .then((d) => {
        setSettings(d.settings);
        setKeywords(d.settings.commentFilterKeywords ?? []);
      })
      .catch(() => {});
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const d = await api.updateProfile({ displayName, bio, avatarHue });
      onProfileUpdated(d.user);
      toast("Profile saved.");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (key: string, value: boolean) => {
    setSettings((s) => ({ ...s, [key]: value }));
    try {
      const d = await api.updateSettings({ [key]: value });
      setSettings(d.settings);
    } catch {
      setSettings((s) => ({ ...s, [key]: !value }));
      toast("Could not update setting.");
    }
  };

  const saveKeywords = async (next: string[]) => {
    const prev = keywords;
    setKeywords(next);
    try {
      const d = await api.updateSettings({ commentFilterKeywords: next });
      setKeywords(d.settings.commentFilterKeywords ?? next);
      toast("Comment filter updated.");
    } catch (e) {
      setKeywords(prev);
      toast(e instanceof ClientApiError ? e.message : "Could not update comment filter.");
    }
  };

  const addKeyword = () => {
    const k = keywordDraft.trim().toLowerCase();
    if (!k) return;
    if (k.length > 30) return toast("Keywords are at most 30 characters.");
    if (keywords.includes(k)) return setKeywordDraft("");
    if (keywords.length >= 20) return toast("At most 20 filter keywords.");
    setKeywordDraft("");
    void saveKeywords([...keywords, k]);
  };

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl px-4 py-6">
        <h1 className="mb-6 text-xl font-bold">Settings</h1>

        <form onSubmit={saveProfile} className="flex flex-col gap-4 rounded-lg bg-bg-panel p-5">
          <h2 className="text-base font-bold">Profile</h2>
          <div className="flex items-center gap-4">
            <Avatar username={me.username} displayName={displayName || me.displayName} hue={avatarHue} size={64} />
            <div className="flex-1">
              <label htmlFor="set-hue" className="text-sm font-semibold">Avatar hue: {avatarHue}°</label>
              <input id="set-hue" type="range" min={0} max={359} value={avatarHue} onChange={(e) => setAvatarHue(Number(e.target.value))} className="w-full accent-[#fe2c55]" />
            </div>
          </div>
          <TextField label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} required />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-bio" className="text-sm font-semibold">Bio</label>
            <textarea
              id="set-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={160}
              className="rounded-[4px] border border-border-subtle bg-bg-card px-3 py-2 text-sm focus:border-accent focus:outline-none"
            />
            <span className="text-right text-xs text-text-muted">{bio.length}/160</span>
          </div>
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <div>
            <Button type="submit" loading={saving}>Save profile</Button>
          </div>
        </form>

        <section className="mt-6 rounded-lg bg-bg-panel p-5" aria-label="Privacy settings">
          <h2 className="mb-2 text-base font-bold">Privacy</h2>
          <Switch label="Private account" checked={Boolean(settings.isPrivate)} onChange={(v) => void toggle("isPrivate", v)} />
          <Switch label="Allow comments on my videos" checked={Boolean(settings.allowComments)} onChange={(v) => void toggle("allowComments", v)} />
          <Switch label="Allow others to duet my videos" checked={Boolean(settings.allowDuet)} onChange={(v) => void toggle("allowDuet", v)} />
          <Switch label="Allow others to stitch my videos" checked={settings.allowStitch !== false} onChange={(v) => void toggle("allowStitch", v)} />
        </section>

        <section className="mt-6 rounded-lg bg-bg-panel p-5" aria-label="Comment moderation settings">
          <h2 className="mb-1 text-base font-bold">Comment moderation</h2>
          <p className="mb-3 text-sm text-text-muted">
            Comments containing these keywords are held for your review instead of appearing publicly.
          </p>
          <div className="flex flex-wrap gap-2">
            {keywords.map((k) => (
              <span key={k} className="flex items-center gap-1.5 rounded-full bg-bg-card px-3 py-1 text-sm font-semibold">
                {k}
                <button
                  aria-label={`Remove keyword ${k}`}
                  className="text-text-muted transition hover:text-danger"
                  onClick={() => void saveKeywords(keywords.filter((x) => x !== k))}
                >
                  ×
                </button>
              </span>
            ))}
            {keywords.length === 0 ? <span className="text-sm text-text-muted">No keywords yet.</span> : null}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addKeyword();
            }}
          >
            <label className="sr-only" htmlFor="kw-input">Add filter keyword</label>
            <input
              id="kw-input"
              value={keywordDraft}
              onChange={(e) => setKeywordDraft(e.target.value)}
              placeholder="e.g. spamword"
              maxLength={30}
              className="h-10 flex-1 rounded-[4px] border border-border-subtle bg-bg-card px-3 text-sm focus:border-accent focus:outline-none"
            />
            <Button type="submit" size="sm" className="h-10">Add</Button>
          </form>
        </section>

        <section className="mt-6 rounded-lg bg-bg-panel p-5" aria-label="Notification settings">
          <h2 className="mb-2 text-base font-bold">Notifications</h2>
          <Switch label="Likes" checked={Boolean(settings.notifyLikes)} onChange={(v) => void toggle("notifyLikes", v)} />
          <Switch label="Comments and mentions" checked={Boolean(settings.notifyComments)} onChange={(v) => void toggle("notifyComments", v)} />
          <Switch label="New followers" checked={Boolean(settings.notifyFollows)} onChange={(v) => void toggle("notifyFollows", v)} />
        </section>
      </div>
    </div>
  );
}

/* ---------- Creator analytics ★ ---------- */

export function AnalyticsView({ onOpenVideo }: { onOpenVideo: (id: string) => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.analytics>>["analytics"] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.analytics()
      .then((d) => setData(d.analytics))
      .catch((e) => setError(e instanceof ClientApiError ? e.message : "Could not load analytics."));
  }, []);

  if (error) return <div className="mx-auto w-full max-w-3xl px-4 py-10"><ErrorState message={error} /></div>;
  if (!data) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8" aria-label="Loading analytics">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-24 rounded-lg" />
          ))}
        </div>
        <div className="skeleton mt-4 h-40 rounded-lg" />
      </div>
    );
  }

  const max = Math.max(1, ...data.series.map((p) => p.views));
  const stats: Array<{ label: string; value: number; icon: React.ReactNode }> = [
    { label: "Total views", value: data.totals.views, icon: <EyeIcon size={18} /> },
    { label: "Likes", value: data.totals.likes, icon: <HeartIcon size={18} /> },
    { label: "Shares", value: data.totals.shares, icon: <ChartIcon size={18} /> },
    { label: "Followers", value: data.followers, icon: <ClockIcon size={18} /> },
  ];

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <h1 className="text-xl font-bold">Creator Studio</h1>
        <p className="mt-1 text-sm text-text-muted">Your Pulse performance across {data.videoCount} videos.</p>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg bg-bg-panel p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">{s.icon}{s.label}</p>
              <p className="mt-1 text-2xl font-bold">{formatCount(s.value)}</p>
            </div>
          ))}
        </div>

        <section className="mt-4 rounded-lg bg-bg-panel p-4" aria-label="Views over the last 14 days">
          <h2 className="mb-3 text-sm font-bold">Views — last 14 days</h2>
          {data.totals.views === 0 ? (
            <p className="py-8 text-center text-sm text-text-muted">Publish a video to start seeing views here.</p>
          ) : (
            <div className="flex h-36 items-end gap-1.5" role="img" aria-label={`Views chart peaking at ${formatCount(max)} per day`}>
              {data.series.map((p) => (
                <div key={p.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className="w-full rounded-t-[3px] bg-accent-2/80 transition hover:bg-accent-2" style={{ height: `${Math.max(3, (p.views / max) * 100)}%` }} title={`${p.date}: ${formatCount(p.views)} views`} />
                  <span className="text-[9px] text-text-muted">{p.date.slice(8)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <section className="rounded-lg bg-bg-panel p-4" aria-label="Top videos">
            <h2 className="mb-2 text-sm font-bold">Top videos</h2>
            {data.topVideos.length === 0 ? (
              <p className="text-sm text-text-muted">No videos yet.</p>
            ) : (
              data.topVideos.map((v) => (
                <button key={v.id} onClick={() => onOpenVideo(v.id)} className="flex w-full items-center gap-3 rounded-[4px] px-2 py-2 text-left transition hover:bg-bg-hover">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{v.caption}</span>
                    <span className="block text-xs text-text-muted">{formatCount(v.viewCount)} views · {formatCount(v.likeCount)} likes · {formatCount(v.shareCount)} shares</span>
                  </span>
                </button>
              ))
            )}
          </section>
          <section className="rounded-lg bg-bg-panel p-4" aria-label="Top hashtags">
            <h2 className="mb-2 text-sm font-bold">Your top hashtags</h2>
            {data.topHashtags.length === 0 ? (
              <p className="text-sm text-text-muted">Add hashtags to your captions to see them here.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.topHashtags.map((h) => (
                  <span key={h.tag} className="rounded-full bg-bg-card px-3 py-1 text-sm font-semibold">
                    #{h.tag} <span className="text-text-muted">×{h.count}</span>
                  </span>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-text-muted">
              {formatCount(data.totals.comments)} comments · {formatCount(data.totals.saves)} saves · following {formatCount(data.following)}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ---------- Watch history ★ ---------- */

export function HistoryView({
  onOpenVideo,
  toast,
}: {
  onOpenVideo: (id: string) => void;
  toast: (msg: string) => void;
}) {
  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api.history();
      setVideos(d.videos);
    } catch (e) {
      setError(e instanceof ClientApiError ? e.message : "Could not load history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const clear = async () => {
    try {
      await api.clearHistory();
      setVideos([]);
      toast("Watch history cleared.");
    } catch {
      toast("Could not clear history.");
    }
  };

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <ClockIcon size={22} className="text-accent" /> Watch history
          </h1>
          {videos.length > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => void clear()}>
              <TrashIcon size={14} /> Clear all
            </Button>
          ) : null}
        </div>
        {loading ? (
          <div className="grid grid-cols-3 gap-1" aria-label="Loading history">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton aspect-[3/4] rounded-[4px]" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : videos.length === 0 ? (
          <EmptyState title="Nothing watched yet" body="Videos you watch will appear here with resume markers, so you can pick up where you left off." />
        ) : (
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
            {videos.map((v) => (
              <VideoGridTile
                key={v.id}
                video={v}
                onOpen={onOpenVideo}
                progressLabel={
                  v.watchProgressSec > 0
                    ? `Watched ${Math.floor(v.watchProgressSec)}s of ${v.durationSec}s`
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- LIVE (simulated) ---------- */

const LIVE_CHAT = [
  "this gradient is unreal",
  "the colors!!",
  "watching from Lisbon",
  "that transition though",
  "instant follow",
  "how is this simulated lol",
  "looping this all day",
  "the hue shift at 0:08",
  "creator is so back",
  "saving this for later",
];

export function LiveView({
  onOpenVideo,
  onOpenProfile,
}: {
  onOpenVideo: (id: string) => void;
  onOpenProfile: (username: string) => void;
}) {
  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<VideoDTO | null>(null);
  const [chat, setChat] = useState<Array<{ user: string; text: string }>>([]);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    api.live()
      .then((d) => setVideos(d.videos))
      .catch((e) => setError(e instanceof ClientApiError ? e.message : "Could not load LIVE rooms."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!room) return;
    const resetTimer = window.setTimeout(() => setChat([]), 0);
    let i = 0;
    const t = window.setInterval(() => {
      const v = room;
      setChat((cur) => [...cur.slice(-30), { user: v.author.username, text: LIVE_CHAT[i % LIVE_CHAT.length] }]);
      i += 1;
    }, 1800);
    return () => { window.clearInterval(t); window.clearTimeout(resetTimer); };
  }, [room]);

  if (room) {
    return (
      <div className="pulse-scroll h-full overflow-y-auto">
        <div className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-6 lg:grid-cols-[1fr_320px]">
          <div>
            <button onClick={() => setRoom(null)} className="mb-3 text-sm font-semibold text-text-secondary hover:text-text-primary">
              ← Back to LIVE
            </button>
            <div className="relative aspect-[9/16] max-h-[70vh] w-full overflow-hidden rounded-lg bg-bg-card">
              <GradientPane spec={{ hueA: room.hueA, hueB: room.hueB, pattern: room.pattern, glyph: room.glyph }} playing />
              <span className="absolute left-3 top-3 rounded-[4px] bg-accent px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                Live · {formatCount(room.liveViewers)} watching
              </span>
              <span className="absolute right-3 top-3 rounded-[4px] bg-black/55 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Simulated</span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <button onClick={() => onOpenProfile(room.author.username)}>
                <Avatar username={room.author.username} displayName={room.author.displayName} hue={room.author.avatarHue} size={44} />
              </button>
              <div>
                <p className="font-bold">@{room.author.username}</p>
                <p className="text-sm text-text-muted">{room.caption}</p>
              </div>
              <Button className="ml-auto" onClick={() => onOpenVideo(room.id)}>Open in feed</Button>
            </div>
          </div>
          <aside className="flex max-h-[70vh] flex-col rounded-lg bg-bg-panel" aria-label="Live chat (simulated)">
            <h2 className="border-b border-border-subtle px-4 py-3 text-sm font-bold">Live chat</h2>
            <div className="pulse-scroll flex-1 overflow-y-auto px-4 py-3">
              {chat.length === 0 ? <p className="text-sm text-text-muted">Chat is warming up…</p> : null}
              {chat.map((m, i) => (
                <p key={i} className="mb-2 text-sm leading-5">
                  <span className="font-semibold text-accent-2">@{m.user}</span>{" "}
                  <span className="text-text-secondary">{m.text}</span>
                </p>
              ))}
            </div>
            <form
              className="flex gap-2 border-t border-border-subtle p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                setChat((cur) => [...cur, { user: "you", text: draft.trim() }]);
                setDraft("");
              }}
            >
              <label className="sr-only" htmlFor="live-chat">Say something</label>
              <input id="live-chat" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Say something…" className="h-10 flex-1 rounded-full bg-bg-card px-3 text-sm focus:outline-none focus:ring-1 focus:ring-border-subtle" />
              <Button type="submit" size="sm" className="h-10 rounded-full">Send</Button>
            </form>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="pulse-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 py-6">
        <h1 className="text-xl font-bold">LIVE</h1>
        <p className="mt-1 text-sm text-text-muted">Simulated live rooms — animated gradients with a live chat stream. No real broadcasts.</p>
        {loading ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Loading LIVE">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton aspect-[3/4] rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : videos.length === 0 ? (
          <EmptyState title="No one is live right now" body="Check back soon — creators go live throughout the day." />
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {videos.map((v) => (
              <button key={v.id} onClick={() => setRoom(v)} className="group relative block aspect-[3/4] w-full overflow-hidden rounded-lg bg-bg-card text-left" aria-label={`Join ${v.author.username}'s live room`}>
                <GradientPane spec={{ hueA: v.hueA, hueB: v.hueB, pattern: v.pattern, glyph: v.glyph }} playing />
                <span className="absolute left-2 top-2 rounded-[4px] bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  Live · {formatCount(v.liveViewers)}
                </span>
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10">
                  <span className="flex items-center gap-2">
                    <Avatar username={v.author.username} displayName={v.author.displayName} hue={v.author.avatarHue} size={28} />
                    <span className="truncate text-sm font-bold text-white">@{v.author.username}</span>
                  </span>
                  <span className="mt-1 block truncate text-xs text-white/80">{v.caption}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
