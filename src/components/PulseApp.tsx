"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ClientApiError } from "@/components/api";
import { Sidebar, type View } from "@/components/Sidebar";
import { VideoCard, type VideoCardActions } from "@/components/VideoCard";
import { CommentDrawer } from "@/components/CommentDrawer";
import { AuthModal, FollowListModal, ShortcutsModal, UploadModal } from "@/components/Modals";
import {
  AnalyticsView,
  HistoryView,
  LiveView,
  NotificationsView,
  ProfileView,
  SearchView,
  SettingsView,
  SoundDetailView,
  SoundsView,
} from "@/components/Views";
import { Button, SkeletonCard } from "@/components/ui/primitives";
import { BellIcon, HeartIcon, HomeIcon, MusicIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import type { PublicUser, VideoDTO } from "@/lib/domain/types";

type Toast = { id: number; message: string };

export function PulseApp() {
  const [me, setMe] = useState<PublicUser | null>(null);
  const [booted, setBooted] = useState(false);
  const [view, setView] = useState<View>("foryou");
  const [feedTab, setFeedTab] = useState<"foryou" | "following">("foryou");
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [soundId, setSoundId] = useState<string | null>(null);
  const [singleVideoId, setSingleVideoId] = useState<string | null>(null);

  const [videos, setVideos] = useState<VideoDTO[]>([]);
  const [feedCursor, setFeedCursor] = useState<string | null>(null);
  const [feedDone, setFeedDone] = useState(false);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [whyOpenFor, setWhyOpenFor] = useState<string | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [duetSource, setDuetSource] = useState<VideoDTO | null>(null);
  const [stitchSource, setStitchSource] = useState<VideoDTO | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [commentVideo, setCommentVideo] = useState<VideoDTO | null>(null);
  const [followList, setFollowList] = useState<{ username: string; kind: "followers" | "following" } | null>(null);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const feedRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const watchTimers = useRef<Map<string, number>>(new Map());
  const toastId = useRef(0);

  const toast = useCallback((message: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, message }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const requireAuth = useCallback(() => setAuthOpen(true), []);

  /* boot session */
  useEffect(() => {
    let cancelled = false;
    api.me()
      .then((d) => { if (!cancelled) setMe(d.user); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setBooted(true); });
    return () => { cancelled = true; };
  }, []);

  /* unread badge */
  useEffect(() => {
    if (!me) {
      const timer = window.setTimeout(() => setUnread(0), 0);
      return () => window.clearTimeout(timer);
    }
    let cancelled = false;
    api.notifications()
      .then((d) => { if (!cancelled) setUnread(d.unreadCount); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [me?.id, view]);

  const loadFeed = useCallback(
    async (tab: "foryou" | "following", cursor: string | null, replace: boolean) => {
      setFeedLoading(true);
      setFeedError(null);
      try {
        const res = await fetch(`/api/feed?tab=${tab}&limit=10${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { credentials: "same-origin" });
        const body = (await res.json()) as { ok: boolean; data?: { videos: VideoDTO[] }; meta?: { nextCursor: string | null } };
        if (!body.ok || !body.data) throw new Error("feed");
        setVideos((prev) => (replace ? body.data!.videos : [...prev, ...body.data!.videos]));
        setFeedCursor(body.meta?.nextCursor ?? null);
        setFeedDone(!body.meta?.nextCursor);
        if (replace) setActiveIndex(0);
      } catch {
        setFeedError("Could not load your feed. Check your connection and try again.");
      } finally {
        setFeedLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!booted) return;
    if (view !== "foryou" && view !== "following") return;
    const timer = window.setTimeout(() => void loadFeed(feedTab, null, true), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booted, feedTab, view === "foryou" || view === "following", me?.id]);

  /* single video view */
  useEffect(() => {
    if (view !== "video" || !singleVideoId) return;
    let cancelled = false;
    const timer = window.setTimeout(() => setFeedLoading(true), 0);
    api.video(singleVideoId)
      .then((d) => { if (!cancelled) { setVideos([d.video]); setActiveIndex(0); } })
      .catch((e) => { if (!cancelled) setFeedError(e instanceof ClientApiError ? e.message : "Video unavailable."); })
      .finally(() => { if (!cancelled) setFeedLoading(false); });
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [view, singleVideoId]);

  /* active card tracking */
  useEffect(() => {
    const root = feedRef.current;
    if (!root) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const id = (entry.target as HTMLElement).dataset.videoId;
            const idx = videos.findIndex((v) => v.id === id);
            if (idx >= 0) setActiveIndex(idx);
          }
        }
      },
      { root, threshold: [0.6] },
    );
    cardRefs.current.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [videos, view]);

  /* infinite scroll: load more when near the end */
  useEffect(() => {
    if (activeIndex < videos.length - 2 || feedDone || feedLoading) return;
    if (view !== "foryou" && view !== "following") return;
    const timer = window.setTimeout(() => void loadFeed(feedTab, feedCursor, false), 0);
    return () => window.clearTimeout(timer);
  }, [activeIndex, videos.length, feedDone, feedLoading, feedCursor, feedTab, view, loadFeed]);

  const patchVideo = useCallback((id: string, patch: Partial<VideoDTO>) => {
    setVideos((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  }, []);

  const handleWatch = useCallback(
    (videoId: string, progressSec: number, completed: boolean) => {
      if (!me) return;
      const now = Date.now();
      const last = watchTimers.current.get(videoId) ?? 0;
      if (!completed && now - last < 4000) return;
      watchTimers.current.set(videoId, now);
      api.watch(videoId, Math.round(progressSec), completed).catch(() => {});
    },
    [me],
  );

  const actions: VideoCardActions = {
    onLike: (v) => {
      if (!me) return requireAuth();
      const liked = !v.likedByMe;
      patchVideo(v.id, { likedByMe: liked, likeCount: v.likeCount + (liked ? 1 : -1) });
      api.like(v.id)
        .then((d) => patchVideo(v.id, { likedByMe: d.liked, likeCount: d.likeCount }))
        .catch(() => { patchVideo(v.id, { likedByMe: v.likedByMe, likeCount: v.likeCount }); toast("Could not update like."); });
    },
    onSave: (v) => {
      if (!me) return requireAuth();
      const saved = !v.savedByMe;
      patchVideo(v.id, { savedByMe: saved, saveCount: v.saveCount + (saved ? 1 : -1) });
      api.save(v.id)
        .then((d) => { patchVideo(v.id, { savedByMe: d.saved, saveCount: d.saveCount }); toast(d.saved ? "Saved to your profile." : "Removed from saved."); })
        .catch(() => { patchVideo(v.id, { savedByMe: v.savedByMe, saveCount: v.saveCount }); toast("Could not update save."); });
    },
    onShare: (v) => {
      if (!me) return requireAuth();
      patchVideo(v.id, { shareCount: v.shareCount + 1 });
      api.share(v.id)
        .then((d) => patchVideo(v.id, { shareCount: d.shareCount }))
        .catch(() => patchVideo(v.id, { shareCount: v.shareCount }));
      const link = `${window.location.origin}/@${v.author.username}`;
      if (navigator.clipboard) void navigator.clipboard.writeText(link).catch(() => {});
      toast("Link copied — share count updated.");
    },
    onOpenComments: (v) => setCommentVideo(v),
    onFollow: (userId) => {
      if (!me) return requireAuth();
      const target = videos.find((x) => x.author.id === userId)?.author;
      if (!target) return;
      const following = !target.isFollowing;
      setVideos((prev) => prev.map((x) => (x.author.id === userId ? { ...x, author: { ...x.author, isFollowing: following, followerCount: x.author.followerCount + (following ? 1 : -1) } } : x)));
      api.follow(target.username)
        .then((d) => {
          setVideos((prev) => prev.map((x) => (x.author.id === userId ? { ...x, author: { ...x.author, isFollowing: d.following, followerCount: d.followerCount } } : x)));
          toast(d.following ? `Following @${target.username}` : `Unfollowed @${target.username}`);
        })
        .catch(() => toast("Could not update follow."));
    },
    onOpenProfile: (username) => navigate("profile", username),
    onOpenSound: (id) => navigate("sound", id),
    onHashtag: (tag) => navigate("search", tag),
    onDuet: (v) => {
      if (!me) return requireAuth();
      setStitchSource(null);
      setDuetSource(v);
      setUploadOpen(true);
    },
    onStitch: (v) => {
      if (!me) return requireAuth();
      setDuetSource(null);
      setStitchSource(v);
      setUploadOpen(true);
    },
    onDelete: (v) => {
      api.deleteVideo(v.id)
        .then(() => {
          setVideos((prev) => prev.filter((x) => x.id !== v.id));
          toast("Video deleted.");
        })
        .catch((e) => toast(e instanceof ClientApiError ? e.message : "Could not delete video."));
    },
    onWatch: handleWatch,
    requireAuth,
  };

  const navigate = useCallback((next: View, arg?: string) => {
    if (next === "profile") setProfileUsername(arg ?? me?.username ?? null);
    if (next === "search") setSearchQuery(arg ?? "");
    if (next === "sound") setSoundId(arg ?? null);
    if (next === "foryou") setFeedTab("foryou");
    if (next === "following") setFeedTab("following");
    setView(next);
    feedRef.current?.scrollTo({ top: 0 });
  }, [me?.username]);

  const openVideo = useCallback((id: string) => {
    setSingleVideoId(id);
    setView("video");
  }, []);

  const handleFollowToggle = useCallback(
    (user: PublicUser) => {
      if (!me) return requireAuth();
      const following = !user.isFollowing;
      api.follow(user.username)
        .then((d) => {
          toast(d.following ? `Following @${user.username}` : `Unfollowed @${user.username}`);
          setVideos((prev) => prev.map((x) => (x.author.id === user.id ? { ...x, author: { ...x.author, isFollowing: d.following, followerCount: d.followerCount } } : x)));
          if (view === "profile" && profileUsername === user.username) {
            setProfileUsername(null);
            window.setTimeout(() => setProfileUsername(user.username), 0);
          }
        })
        .catch((e) => toast(e instanceof ClientApiError ? e.message : "Could not update follow."));
      void following;
    },
    [me, toast, requireAuth, view, profileUsername],
  );

  const scrollToIndex = useCallback(
    (idx: number) => {
      const root = feedRef.current;
      if (!root) return;
      const clamped = Math.max(0, Math.min(idx, videos.length - 1));
      const el = cardRefs.current.get(videos[clamped]?.id ?? "");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [videos],
  );

  /* keyboard shortcuts ★ */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable;
      if (e.key === "Escape") {
        if (commentVideo) setCommentVideo(null);
        setShortcutsOpen(false);
        return;
      }
      if (typing) return;
      const inFeed = view === "foryou" || view === "following" || view === "video";
      const current = videos[activeIndex];
      switch (e.key) {
        case "j":
        case "ArrowDown":
          if (inFeed) { e.preventDefault(); scrollToIndex(activeIndex + 1); }
          break;
        case "k":
        case "ArrowUp":
          if (inFeed) { e.preventDefault(); scrollToIndex(activeIndex - 1); }
          break;
        case "m":
          setMuted((m) => !m);
          break;
        case "l":
          if (current) actions.onLike(current);
          break;
        case "s":
          if (current) actions.onSave(current);
          break;
        case "c":
          if (current) setCommentVideo(current);
          break;
        case "/":
          e.preventDefault();
          navigate("search", "");
          window.setTimeout(() => document.getElementById("search-input")?.focus(), 50);
          break;
        case "u":
          if (me) { setDuetSource(null); setStitchSource(null); setUploadOpen(true); } else requireAuth();
          break;
        case "f":
          if (current) document.querySelector(`[data-video-id="${current.id}"]`)?.requestFullscreen?.().catch(() => {});
          break;
        case "?":
          setShortcutsOpen(true);
          break;
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [view, videos, activeIndex, scrollToIndex, actions, me, navigate, requireAuth, commentVideo]);

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setMe(null);
    setUnread(0);
    navigate("foryou");
    toast("Logged out.");
  };

  const inFeed = view === "foryou" || view === "following" || view === "video";

  return (
    <div className="flex h-full">
      <Sidebar
        view={view}
        me={me}
        username={profileUsername}
        onNavigate={navigate}
        onLogin={requireAuth}
        onLogout={() => void handleLogout()}
        onFollowToggle={handleFollowToggle}
        onHashtag={(tag) => navigate("search", tag)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        unreadCount={unread}
      />

      <main className="relative flex min-w-0 flex-1 flex-col">
        {/* mobile top bar */}
        <header className="flex h-14 items-center justify-between px-4 md:hidden">
          <button onClick={() => navigate("search")} aria-label="Search" className="text-text-secondary">
            <SearchIcon size={22} />
          </button>
          <div className="flex items-center gap-5 text-base font-bold">
            <button onClick={() => navigate("following")} className={cn(feedTab === "following" && view === "following" ? "text-white" : "text-text-muted")}>Following</button>
            <button onClick={() => navigate("foryou")} className={cn((feedTab === "foryou" && view === "foryou") || view === "video" ? "text-white" : "text-text-muted")}>For You</button>
          </div>
          <button onClick={() => (me ? navigate("notifications") : requireAuth())} aria-label="Inbox" className="relative text-text-secondary">
            <BellIcon size={22} />
            {unread > 0 ? <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-0.5 text-[9px] font-bold text-white">{unread > 99 ? "99" : unread}</span> : null}
          </button>
        </header>

        {/* desktop feed tabs */}
        {inFeed && view !== "video" ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 hidden justify-center pt-3 md:flex">
            <div className="pointer-events-auto flex items-center gap-6 text-lg font-bold" role="tablist" aria-label="Feed">
              <button
                role="tab"
                aria-selected={feedTab === "following"}
                onClick={() => navigate("following")}
                className={cn("relative pb-1 transition", feedTab === "following" ? "text-white" : "text-text-muted hover:text-text-secondary")}
              >
                Following
                {feedTab === "following" ? <span className="absolute inset-x-0 -bottom-0.5 h-[3px] rounded bg-white" /> : null}
              </button>
              <button
                role="tab"
                aria-selected={feedTab === "foryou"}
                onClick={() => navigate("foryou")}
                className={cn("relative pb-1 transition", feedTab === "foryou" ? "text-white" : "text-text-muted hover:text-text-secondary")}
              >
                For You
                {feedTab === "foryou" ? <span className="absolute inset-x-0 -bottom-0.5 h-[3px] rounded bg-white" /> : null}
              </button>
            </div>
          </div>
        ) : null}

        {inFeed ? (
          <div ref={feedRef} className="feed-snap pulse-scroll h-full flex-1 overflow-y-auto pb-20 md:pb-0" aria-label="Video feed">
            {feedLoading && videos.length === 0 ? (
              <div className="mx-auto max-w-[420px] pt-16">
                <SkeletonCard />
              </div>
            ) : feedError && videos.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                <p className="text-sm text-danger" role="alert">{feedError}</p>
                <Button variant="secondary" onClick={() => void loadFeed(feedTab, null, true)}>Try again</Button>
              </div>
            ) : videos.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                <p className="text-base font-semibold">
                  {feedTab === "following" ? "Videos from people you follow will show up here" : "No videos yet"}
                </p>
                <p className="max-w-sm text-sm text-text-muted">
                  {feedTab === "following"
                    ? "Follow some creators from the suggestions to build your Following feed."
                    : "Publish the first simulated video to get the feed rolling."}
                </p>
                {me ? (
                  <Button onClick={() => { setDuetSource(null); setStitchSource(null); setUploadOpen(true); }}>Upload a video</Button>
                ) : (
                  <Button onClick={requireAuth}>Log in</Button>
                )}
              </div>
            ) : (
              videos.map((v, i) => (
                <section
                  key={v.id}
                  data-video-id={v.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(v.id, el);
                    else cardRefs.current.delete(v.id);
                  }}
                  className="flex h-full items-center justify-center py-2"
                  aria-label={`Video ${i + 1} of ${videos.length}`}
                >
                  <VideoCard
                    video={v}
                    isActive={i === activeIndex}
                    muted={muted}
                    onToggleMute={() => setMuted((m) => !m)}
                    actions={actions}
                    meId={me?.id ?? null}
                    showWhy={whyOpenFor === v.id}
                    onToggleWhy={() => setWhyOpenFor((cur) => (cur === v.id ? null : v.id))}
                  />
                </section>
              ))
            )}
            {feedLoading && videos.length > 0 ? (
              <div className="flex justify-center py-4" aria-label="Loading more videos">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-text-muted border-t-transparent" />
              </div>
            ) : null}
            {feedDone && videos.length > 0 && view !== "video" ? (
              <p className="py-6 text-center text-sm text-text-muted">You&apos;re all caught up.</p>
            ) : null}
          </div>
        ) : view === "profile" && profileUsername ? (
          <ProfileView
            username={profileUsername}
            me={me}
            onFollowToggle={handleFollowToggle}
            onOpenVideo={openVideo}
            onOpenFollowList={(username, kind) => setFollowList({ username, kind })}
            onEditProfile={() => navigate("settings")}
            onRequireAuth={requireAuth}
          />
        ) : view === "search" ? (
          <SearchView initialQuery={searchQuery} me={me} onOpenProfile={(u) => navigate("profile", u)} onOpenVideo={openVideo} onFollowToggle={handleFollowToggle} onHashtag={(t) => navigate("search", t)} />
        ) : view === "sounds" ? (
          <SoundsView onOpenSound={(id) => navigate("sound", id)} />
        ) : view === "sound" && soundId ? (
          <SoundDetailView soundId={soundId} onOpenVideo={openVideo} />
        ) : view === "notifications" ? (
          me ? (
            <NotificationsView onOpenVideo={openVideo} onOpenProfile={(u) => navigate("profile", u)} onUnreadChange={setUnread} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <p className="text-sm text-text-muted">Log in to see your inbox.</p>
              <Button onClick={requireAuth}>Log in</Button>
            </div>
          )
        ) : view === "settings" ? (
          me ? (
            <SettingsView me={me} onProfileUpdated={setMe} toast={toast} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <p className="text-sm text-text-muted">Log in to manage settings.</p>
              <Button onClick={requireAuth}>Log in</Button>
            </div>
          )
        ) : view === "analytics" ? (
          me ? (
            <AnalyticsView onOpenVideo={openVideo} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <p className="text-sm text-text-muted">Log in to see creator analytics.</p>
              <Button onClick={requireAuth}>Log in</Button>
            </div>
          )
        ) : view === "history" ? (
          me ? (
            <HistoryView onOpenVideo={openVideo} toast={toast} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <p className="text-sm text-text-muted">Log in to see your watch history.</p>
              <Button onClick={requireAuth}>Log in</Button>
            </div>
          )
        ) : view === "live" ? (
          <LiveView onOpenVideo={openVideo} onOpenProfile={(u) => navigate("profile", u)} />
        ) : null}

        {/* mobile bottom bar */}
        <nav className="absolute inset-x-0 bottom-0 z-10 flex h-14 items-center justify-around border-t border-border-subtle bg-black/95 md:hidden" aria-label="Mobile">
          <button onClick={() => navigate("foryou")} aria-label="For You" aria-current={view === "foryou" ? "page" : undefined} className={cn("flex flex-col items-center gap-0.5 text-[10px] font-semibold", view === "foryou" ? "text-white" : "text-text-muted")}>
            <HomeIcon size={22} /> For You
          </button>
          <button onClick={() => navigate("search")} aria-label="Discover" className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-text-muted">
            <SearchIcon size={22} /> Discover
          </button>
          <button
            onClick={() => (me ? (setDuetSource(null), setStitchSource(null), setUploadOpen(true)) : requireAuth())}
            aria-label="Upload"
            className="flex h-9 w-12 items-center justify-center rounded-lg bg-accent text-white"
          >
            <PlusIcon size={22} />
          </button>
          <button onClick={() => (me ? navigate("notifications") : requireAuth())} aria-label="Inbox" className="relative flex flex-col items-center gap-0.5 text-[10px] font-semibold text-text-muted">
            <BellIcon size={22} /> Inbox
            {unread > 0 ? <span className="absolute right-1 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-0.5 text-[9px] font-bold text-white">{unread > 99 ? "99" : unread}</span> : null}
          </button>
          <button onClick={() => (me ? navigate("profile", me.username) : requireAuth())} aria-label="Profile" className={cn("flex flex-col items-center gap-0.5 text-[10px] font-semibold", view === "profile" ? "text-white" : "text-text-muted")}>
            <HeartIcon size={22} /> Profile
          </button>
          <button onClick={() => navigate("sounds")} aria-label="Sounds" className="hidden">
            <MusicIcon size={22} />
          </button>
        </nav>
      </main>

      {/* desktop upload FAB */}
      <button
        onClick={() => (me ? (setDuetSource(null), setStitchSource(null), setUploadOpen(true)) : requireAuth())}
        aria-label="Upload a video"
        className="fixed bottom-6 right-6 z-30 hidden h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-xl transition hover:brightness-110 active:scale-95 md:flex"
      >
        <PlusIcon size={26} />
      </button>

      {commentVideo ? (
        <CommentDrawer
          video={commentVideo}
          meId={me?.id ?? null}
          onClose={() => setCommentVideo(null)}
          onRequireAuth={requireAuth}
          onOpenProfile={(u) => { setCommentVideo(null); navigate("profile", u); }}
          onCommentCount={(videoId, delta) => {
            patchVideo(videoId, { commentCount: Math.max(0, (videos.find((x) => x.id === videoId)?.commentCount ?? 0) + delta) });
            setCommentVideo((cur) => (cur && cur.id === videoId ? { ...cur, commentCount: Math.max(0, cur.commentCount + delta) } : cur));
          }}
          toast={toast}
        />
      ) : null}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthed={(user) => {
          setMe(user);
          toast(`Welcome, @${user.username}`);
        }}
      />
      <UploadModal
        open={uploadOpen}
        onClose={() => { setUploadOpen(false); setDuetSource(null); setStitchSource(null); }}
        duetSource={duetSource}
        stitchSource={stitchSource}
        onPublished={(video) => {
          setVideos((prev) => [video, ...prev.filter((x) => x.id !== video.id)]);
          setActiveIndex(0);
          navigate("foryou");
          feedRef.current?.scrollTo({ top: 0 });
        }}
        toast={toast}
      />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <FollowListModal
        open={Boolean(followList)}
        onClose={() => setFollowList(null)}
        username={followList?.username ?? null}
        kind={followList?.kind ?? "followers"}
        onOpenProfile={(u) => navigate("profile", u)}
        onFollowToggle={handleFollowToggle}
      />

      <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 md:bottom-6" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role="status" className="anim-fade-up rounded-full bg-bg-panel px-4 py-2 text-sm font-semibold shadow-xl ring-1 ring-border-subtle">
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
