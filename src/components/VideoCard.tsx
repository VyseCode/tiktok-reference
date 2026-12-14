"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SimulatedVideo } from "@/components/SimulatedVideo";
import { Avatar, formatCount } from "@/components/ui/primitives";
import {
  BookmarkIcon,
  CheckIcon,
  CommentIcon,
  ExpandIcon,
  HeartIcon,
  InfoIcon,
  MusicIcon,
  MuteIcon,
  PlusIcon,
  ShareIcon,
  SparkleIcon,
  VolumeIcon,
} from "@/components/icons";
import { cn } from "@/lib/cn";
import type { VideoDTO } from "@/lib/domain/types";

export type VideoCardActions = {
  onLike: (v: VideoDTO) => void;
  onSave: (v: VideoDTO) => void;
  onShare: (v: VideoDTO) => void;
  onOpenComments: (v: VideoDTO) => void;
  onFollow: (userId: string, username: string) => void;
  onOpenProfile: (username: string) => void;
  onOpenSound: (soundId: string) => void;
  onHashtag: (tag: string) => void;
  onDuet: (v: VideoDTO) => void;
  onStitch: (v: VideoDTO) => void;
  onDelete: (v: VideoDTO) => void;
  onWatch: (videoId: string, progressSec: number, completed: boolean) => void;
  requireAuth: () => void;
};

function CaptionWithTags({
  caption,
  onHashtag,
}: {
  caption: string;
  onHashtag: (tag: string) => void;
}) {
  const parts = caption.split(/(#[\p{L}\p{N}_]+)/gu);
  return (
    <p className="whitespace-pre-wrap text-sm leading-5 text-white">
      {parts.map((part, i) =>
        part.startsWith("#") ? (
          <button key={i} onClick={() => onHashtag(part.slice(1).toLowerCase())} className="font-semibold hover:underline">
            {part}
          </button>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </p>
  );
}

export function VideoCard({
  video,
  isActive,
  muted,
  onToggleMute,
  actions,
  meId,
  showWhy,
  onToggleWhy,
}: {
  video: VideoDTO;
  isActive: boolean;
  muted: boolean;
  onToggleMute: () => void;
  actions: VideoCardActions;
  meId: string | null;
  showWhy: boolean;
  onToggleWhy: () => void;
}) {
  const [burst, setBurst] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastTapRef = useRef(0);
  const isSelf = meId === video.author.id;
  const following = Boolean(video.author.isFollowing);

  const handleTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      setBurst(true);
      window.setTimeout(() => setBurst(false), 480);
      if (!video.likedByMe) actions.onLike(video);
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;
  }, [actions, video]);

  useEffect(() => {
    if (isActive) return;
    const timer = window.setTimeout(() => setMenuOpen(false), 0);
    return () => window.clearTimeout(timer);
  }, [isActive]);

  const railButton = (
    label: string,
    count: number | null,
    icon: React.ReactNode,
    onClick: () => void,
    active?: boolean,
  ) => (
    <div className="flex flex-col items-center gap-1">
      <button
        aria-label={label}
        aria-pressed={active ?? undefined}
        onClick={onClick}
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/65 active:scale-90",
          active && "text-accent",
        )}
      >
        {icon}
      </button>
      {count !== null ? <span className="text-xs font-bold text-white drop-shadow">{formatCount(count)}</span> : null}
    </div>
  );

  return (
    <article
      className="relative mx-auto flex h-full w-full max-w-[420px] items-center justify-center"
      data-video-id={video.id}
      aria-label={`Video by ${video.author.username}`}
    >
      <div className="relative h-[min(92%,740px)] w-full overflow-hidden rounded-lg bg-bg-card shadow-2xl">
        <div onClickCapture={handleTap}>
          <SimulatedVideo
            spec={{ hueA: video.hueA, hueB: video.hueB, pattern: video.pattern, glyph: video.glyph }}
            duetSpec={
              video.isDuet && video.duetWith
                ? { hueA: video.duetWith.hueA, hueB: video.duetWith.hueB, pattern: video.duetWith.pattern, glyph: video.duetWith.glyph }
                : null
            }
            stitchSpec={
              video.isStitch && video.stitchWith
                ? {
                    source: { hueA: video.stitchWith.hueA, hueB: video.stitchWith.hueB, pattern: video.stitchWith.pattern, glyph: video.stitchWith.glyph },
                    startSec: video.stitchWith.startSec,
                    endSec: video.stitchWith.endSec,
                    sourceLabel: `@${video.stitchWith.authorUsername}`,
                  }
                : null
            }
            durationSec={video.durationSec}
            playing={isActive}
            muted={muted}
            startAtSec={video.watchProgressSec}
            onProgress={(sec, completed) => actions.onWatch(video.id, sec, completed)}
          />
        </div>

        {burst ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="anim-burst text-accent">
              <HeartIcon size={96} filled />
            </span>
          </div>
        ) : null}

        {video.isLive ? (
          <span className="absolute left-3 top-12 rounded-[4px] bg-accent px-2 py-0.5 text-[11px] font-bold uppercase text-white">
            Live · {formatCount(video.liveViewers)} watching
          </span>
        ) : null}

        {video.watchProgressSec > 2 ? (
          <span className="absolute left-3 top-12 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white">
            Resume at {Math.floor(video.watchProgressSec)}s
          </span>
        ) : null}

        {/* Bottom-left meta */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-4 pt-14">
          <div className="pointer-events-auto flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <button onClick={() => actions.onOpenProfile(video.author.username)} className="text-base font-bold text-white hover:underline">
                @{video.author.username}
              </button>
              {video.author.isPrivate ? (
                <span className="rounded-[4px] bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white">Private</span>
              ) : null}
            </div>
            <CaptionWithTags caption={video.caption} onHashtag={actions.onHashtag} />
            <button
              onClick={() => actions.onOpenSound(video.sound.id)}
              className="flex w-fit items-center gap-2 text-[13px] text-white/90 transition hover:underline"
            >
              <MusicIcon size={14} />
              <span className="max-w-[240px] truncate">
                {video.sound.title} · {video.sound.artist}
              </span>
            </button>
            {video.isDuet && video.duetWith ? (
              <p className="text-xs text-white/75">
                Duet with <button className="font-semibold hover:underline" onClick={() => actions.onOpenProfile(video.duetWith!.authorUsername)}>@{video.duetWith.authorUsername}</button>
              </p>
            ) : null}
            {video.isStitch && video.stitchWith ? (
              <p className="text-xs text-white/75">
                Stitched from <button className="font-semibold hover:underline" onClick={() => actions.onOpenProfile(video.stitchWith!.authorUsername)}>@{video.stitchWith.authorUsername}</button>
                <span className="text-white/55"> · {video.stitchWith.startSec}s–{video.stitchWith.endSec}s</span>
              </p>
            ) : null}
          </div>
        </div>

        {/* Why panel ★ */}
        {showWhy ? (
          <div className="anim-fade-up absolute left-3 top-24 w-[240px] rounded-lg bg-black/70 p-3 backdrop-blur" role="status">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-white">
              <SparkleIcon size={14} className="text-accent-2" /> Why this video?
            </p>
            <ul className="flex flex-col gap-1">
              {video.reasons.map((r) => (
                <li key={r.kind} className="flex items-start gap-1.5 text-xs leading-4 text-white/85">
                  <CheckIcon size={12} className="mt-0.5 shrink-0 text-success" />
                  {r.label}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] text-white/50">Engagement score {video.engagementScore.toFixed(1)} · ranked server-side</p>
          </div>
        ) : null}

        {/* Top-right controls */}
        <div className="absolute right-3 top-3 flex items-center gap-1">
          <button
            aria-label={showWhy ? "Hide recommendation reasons" : "Why am I seeing this video?"}
            aria-pressed={showWhy}
            onClick={onToggleWhy}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/65",
              showWhy && "text-accent-2",
            )}
          >
            <InfoIcon size={18} />
          </button>
          <button
            aria-label={muted ? "Unmute" : "Mute"}
            aria-pressed={muted}
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/65"
          >
            {muted ? <MuteIcon size={18} /> : <VolumeIcon size={18} />}
          </button>
          <button
            aria-label="Fullscreen"
            onClick={() => {
              const el = document.querySelector(`[data-video-id="${video.id}"]`);
              el?.requestFullscreen?.().catch(() => {});
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/65"
          >
            <ExpandIcon size={18} />
          </button>
        </div>

        {/* Action rail */}
        <div className="absolute bottom-4 right-3 flex flex-col items-center gap-4">
          <div className="relative flex flex-col items-center">
            <button onClick={() => actions.onOpenProfile(video.author.username)} aria-label={`View ${video.author.username}'s profile`}>
              <Avatar username={video.author.username} displayName={video.author.displayName} hue={video.author.avatarHue} size={48} className="ring-2 ring-white" />
            </button>
            {!isSelf ? (
              <button
                onClick={() => actions.onFollow(video.author.id, video.author.username)}
                aria-label={following ? `Unfollow ${video.author.username}` : `Follow ${video.author.username}`}
                aria-pressed={following}
                className={cn(
                  "absolute -bottom-2 flex h-5 w-5 items-center justify-center rounded-full text-white transition active:scale-90",
                  following ? "bg-white text-accent" : "bg-accent",
                )}
              >
                {following ? <CheckIcon size={12} /> : <PlusIcon size={12} />}
              </button>
            ) : null}
          </div>

          {railButton("Like", video.likeCount, <HeartIcon size={28} filled={video.likedByMe} />, () => actions.onLike(video), video.likedByMe)}
          {railButton("Comments", video.commentCount, <CommentIcon size={28} />, () => actions.onOpenComments(video))}
          {railButton("Save", video.saveCount, <BookmarkIcon size={26} filled={video.savedByMe} />, () => actions.onSave(video), video.savedByMe)}
          {railButton("Share", video.shareCount, <ShareIcon size={26} />, () => actions.onShare(video))}

          <div className="relative">
            <button
              aria-label="More actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-lg font-bold leading-none text-white backdrop-blur transition hover:bg-black/65"
            >
              ···
            </button>
            {menuOpen ? (
              <div className="absolute bottom-12 right-0 z-20 w-44 overflow-hidden rounded-lg bg-bg-panel py-1 shadow-xl" role="menu">
                <button role="menuitem" className="block w-full px-4 py-2.5 text-left text-sm hover:bg-bg-hover" onClick={() => { setMenuOpen(false); actions.onDuet(video); }}>
                  Duet this
                </button>
                <button role="menuitem" className="block w-full px-4 py-2.5 text-left text-sm hover:bg-bg-hover" onClick={() => { setMenuOpen(false); actions.onStitch(video); }}>
                  Stitch this
                </button>
                <button role="menuitem" className="block w-full px-4 py-2.5 text-left text-sm hover:bg-bg-hover" onClick={() => { setMenuOpen(false); actions.onOpenSound(video.sound.id); }}>
                  View sound page
                </button>
                {isSelf ? (
                  <button role="menuitem" className="block w-full px-4 py-2.5 text-left text-sm text-danger hover:bg-bg-hover" onClick={() => { setMenuOpen(false); actions.onDelete(video); }}>
                    Delete video
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
