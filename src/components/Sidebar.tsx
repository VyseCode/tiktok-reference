"use client";

import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { Avatar, Button, formatCount } from "@/components/ui/primitives";
import {
  ChartIcon,
  ClockIcon,
  GearIcon,
  HeartIcon,
  HistoryIcon,
  HomeIcon,
  KeyboardIcon,
  LiveIcon,
  LogoutIcon,
  MusicIcon,
  PulseLogo,
  SearchIcon,
  UsersIcon,
} from "@/components/icons";
import { cn } from "@/lib/cn";
import type { PublicUser } from "@/lib/domain/types";

export type View = "foryou" | "following" | "live" | "profile" | "search" | "sounds" | "sound" | "notifications" | "settings" | "analytics" | "history" | "video";

export function Sidebar({
  view,
  me,
  username,
  onNavigate,
  onLogin,
  onLogout,
  onFollowToggle,
  onHashtag,
  onOpenShortcuts,
  unreadCount,
}: {
  view: View;
  me: PublicUser | null;
  username: string | null;
  onNavigate: (view: View, arg?: string) => void;
  onLogin: () => void;
  onLogout: () => void;
  onFollowToggle: (user: PublicUser) => void;
  onHashtag: (tag: string) => void;
  onOpenShortcuts: () => void;
  unreadCount: number;
}) {
  const [suggestions, setSuggestions] = useState<PublicUser[]>([]);
  const [hashtags, setHashtags] = useState<Array<{ tag: string; videoCount: number }>>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    api.suggestions().then((d) => { if (!cancelled) setSuggestions(d.users); }).catch(() => {});
    api.discover().then((d) => { if (!cancelled) setHashtags(d.hashtags); }).catch(() => {});
    return () => { cancelled = true; };
  }, [me?.id]);

  const navItem = (active: boolean, icon: React.ReactNode, label: string, onClick: () => void, badge?: number) => (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-12 w-full items-center gap-3 rounded-[4px] px-3 text-left text-base font-semibold transition hover:bg-bg-hover",
        active ? "text-accent" : "text-text-primary",
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="hidden lg:inline">{label}</span>
      {badge ? (
        <span className="absolute right-3 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </button>
  );

  return (
    <aside className="hidden w-[72px] shrink-0 flex-col border-r border-border-subtle bg-bg-app md:flex lg:w-[348px]" aria-label="Primary">
      <div className="flex h-16 items-center gap-2 px-4">
        <button onClick={() => onNavigate("foryou")} className="flex items-center gap-2" aria-label="Pulse home">
          <PulseLogo size={34} />
          <span className="hidden text-[22px] font-bold tracking-tight lg:inline">Pulse</span>
        </button>
      </div>

      <form
        className="px-3 pb-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim().length >= 2) onNavigate("search", query.trim());
        }}
      >
        <label className="sr-only" htmlFor="sidebar-search">Search Pulse</label>
        <div className="flex h-11 items-center gap-2 rounded-full bg-bg-card px-3 focus-within:ring-1 focus-within:ring-border-subtle">
          <SearchIcon size={18} className="shrink-0 text-text-muted" />
          <input
            id="sidebar-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </div>
      </form>

      <nav className="flex flex-col gap-0.5 px-3" aria-label="Main">
        {navItem(view === "foryou", <HomeIcon size={24} />, "For You", () => onNavigate("foryou"))}
        {navItem(view === "following", <UsersIcon size={24} />, "Following", () => onNavigate("following"))}
        {navItem(view === "live", <LiveIcon size={24} />, "LIVE", () => onNavigate("live"))}
        {navItem(view === "sounds" || view === "sound", <MusicIcon size={24} />, "Sounds", () => onNavigate("sounds"))}
        {me
          ? navItem(view === "profile" && username === me.username, <HeartIcon size={24} />, "Profile", () => onNavigate("profile", me.username))
          : navItem(false, <HeartIcon size={24} />, "Profile", onLogin)}
        {me ? navItem(view === "notifications", <span className="relative"><UsersIcon size={24} /></span>, "Inbox", () => onNavigate("notifications"), unreadCount) : null}
        {me ? navItem(view === "analytics", <ChartIcon size={24} />, "Creator Studio", () => onNavigate("analytics")) : null}
        {me ? navItem(view === "history", <HistoryIcon size={24} />, "Watch history", () => onNavigate("history")) : null}
        {me ? navItem(view === "settings", <GearIcon size={24} />, "Settings", () => onNavigate("settings")) : null}
      </nav>

      <div className="mt-2 px-3">
        {me ? (
          <div className="hidden items-center gap-3 rounded-[4px] px-3 py-2 lg:flex">
            <Avatar username={me.username} displayName={me.displayName} hue={me.avatarHue} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">@{me.username}</p>
              <p className="truncate text-xs text-text-muted">{me.displayName}</p>
            </div>
            <button onClick={onLogout} aria-label="Log out" title="Log out" className="text-text-muted transition hover:text-text-primary">
              <LogoutIcon size={20} />
            </button>
          </div>
        ) : (
          <div className="hidden border-t border-border-subtle pt-4 lg:block">
            <p className="px-3 text-sm leading-5 text-text-muted">Log in to follow creators, like videos and view comments.</p>
            <Button className="mt-3 w-full" variant="secondary" onClick={onLogin}>
              Log in
            </Button>
          </div>
        )}
      </div>

      <div className="pulse-scroll mt-4 hidden flex-1 overflow-y-auto px-3 pb-6 lg:block">
        <div className="border-t border-border-subtle pt-4">
          <h3 className="px-3 pb-2 text-sm font-semibold text-text-muted">Suggested creators</h3>
          {suggestions.length === 0 ? (
            <p className="px-3 text-sm text-text-muted">No suggestions right now.</p>
          ) : (
            suggestions.map((u) => (
              <div key={u.id} className="flex items-center gap-3 rounded-[4px] px-3 py-2 transition hover:bg-bg-hover">
                <button onClick={() => onNavigate("profile", u.username)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <Avatar username={u.username} displayName={u.displayName} hue={u.avatarHue} size={40} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">@{u.username}</span>
                    <span className="block truncate text-xs text-text-muted">{u.displayName} · {formatCount(u.followerCount)} followers</span>
                  </span>
                </button>
                <button
                  onClick={() => onFollowToggle(u)}
                  aria-label={u.isFollowing ? `Unfollow ${u.username}` : `Follow ${u.username}`}
                  className={cn("shrink-0 text-sm font-semibold", u.isFollowing ? "text-text-muted" : "text-accent")}
                >
                  {u.isFollowing ? "Following" : "Follow"}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 border-t border-border-subtle pt-4">
          <h3 className="px-3 pb-2 text-sm font-semibold text-text-muted">Trending hashtags</h3>
          {hashtags.map((h) => (
            <button
              key={h.tag}
              onClick={() => onHashtag(h.tag)}
              className="flex w-full items-center gap-2 rounded-[4px] px-3 py-2 text-left text-sm font-semibold transition hover:bg-bg-hover"
            >
              <span className="text-text-muted">#</span>
              <span className="truncate">{h.tag}</span>
              <span className="ml-auto text-xs font-normal text-text-muted">{formatCount(h.videoCount)} videos</span>
            </button>
          ))}
        </div>

        <div className="mt-4 border-t border-border-subtle px-3 pt-4">
          <button onClick={onOpenShortcuts} className="flex items-center gap-2 text-xs font-semibold text-text-muted transition hover:text-text-primary">
            <KeyboardIcon size={16} /> Keyboard shortcuts
          </button>
          <p className="mt-3 text-[11px] leading-4 text-text-muted">
            Pulse is a fictional reference clone. All videos are simulated gradients — no real footage.
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-text-muted">
            <ClockIcon size={12} /> Demo data, seeded locally
          </p>
        </div>
      </div>
    </aside>
  );
}
