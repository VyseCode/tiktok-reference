"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ClientApiError } from "@/components/api";
import { Avatar, Button, formatCount } from "@/components/ui/primitives";
import { HeartIcon, SendIcon, TrashIcon, XIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import type { CommentDTO, VideoDTO } from "@/lib/domain/types";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function CommentRow({
  comment,
  meId,
  videoAuthorId,
  onLike,
  onDelete,
  onReply,
  onPin,
  onApprove,
  onOpenProfile,
  depth = 0,
}: {
  comment: CommentDTO;
  meId: string | null;
  videoAuthorId: string;
  onLike: (c: CommentDTO) => void;
  onDelete: (c: CommentDTO) => void;
  onReply: (c: CommentDTO) => void;
  onPin: (c: CommentDTO) => void;
  onApprove: (c: CommentDTO) => void;
  onOpenProfile: (username: string) => void;
  depth?: number;
}) {
  const canDelete = meId !== null && (meId === comment.author.id || meId === videoAuthorId);
  const isOwner = meId !== null && meId === videoAuthorId;
  const held = comment.status === "held";
  return (
    <div className={cn("flex gap-3", depth > 0 && "ml-11 mt-3", held && "rounded-[4px] bg-bg-card p-2")}>
      <button onClick={() => onOpenProfile(comment.author.username)} aria-label={`View ${comment.author.username}`}>
        <Avatar username={comment.author.username} displayName={comment.author.displayName} hue={comment.author.avatarHue} size={36} />
      </button>
      <div className="min-w-0 flex-1">
        <button onClick={() => onOpenProfile(comment.author.username)} className="text-[13px] font-semibold text-text-secondary hover:underline">
          @{comment.author.username}
          {comment.author.id === videoAuthorId ? <span className="ml-1.5 rounded-[4px] bg-accent px-1 py-px text-[9px] font-bold uppercase text-white">Creator</span> : null}
          {comment.isPinned ? <span className="ml-1.5 rounded-[4px] bg-accent-2 px-1 py-px text-[9px] font-bold uppercase text-black">Pinned</span> : null}
          {held ? <span className="ml-1.5 rounded-[4px] bg-white/20 px-1 py-px text-[9px] font-bold uppercase text-white">Held for review</span> : null}
        </button>
        <p className="whitespace-pre-wrap text-sm leading-5 text-text-primary">{comment.body}</p>
        <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-text-muted">
          <span>{timeAgo(comment.createdAt)}</span>
          <button onClick={() => onLike(comment)} aria-pressed={comment.likedByMe} className={cn("flex items-center gap-1 transition hover:text-text-primary", comment.likedByMe && "text-accent")}>
            <HeartIcon size={13} filled={comment.likedByMe} /> {formatCount(comment.likeCount)}
          </button>
          {depth === 0 && !held ? (
            <button onClick={() => onReply(comment)} className="font-semibold hover:text-text-primary">
              Reply
            </button>
          ) : null}
          {isOwner && depth === 0 && !held ? (
            <button onClick={() => onPin(comment)} aria-pressed={comment.isPinned} className={cn("font-semibold hover:text-text-primary", comment.isPinned && "text-accent-2")}>
              {comment.isPinned ? "Unpin" : "Pin"}
            </button>
          ) : null}
          {isOwner && held ? (
            <button onClick={() => onApprove(comment)} className="font-semibold text-accent hover:underline">
              Approve
            </button>
          ) : null}
          {canDelete ? (
            <button onClick={() => onDelete(comment)} aria-label="Delete comment" className="flex items-center gap-1 transition hover:text-danger">
              <TrashIcon size={13} /> Delete
            </button>
          ) : null}
        </div>
        {comment.replies.map((r) => (
          <CommentRow key={r.id} comment={r} meId={meId} videoAuthorId={videoAuthorId} onLike={onLike} onDelete={onDelete} onReply={onReply} onPin={onPin} onApprove={onApprove} onOpenProfile={onOpenProfile} depth={depth + 1} />
        ))}
      </div>
    </div>
  );
}

export function CommentDrawer({
  video,
  meId,
  onClose,
  onRequireAuth,
  onOpenProfile,
  onCommentCount,
  toast,
}: {
  video: VideoDTO;
  meId: string | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onOpenProfile: (username: string) => void;
  onCommentCount: (videoId: string, delta: number) => void;
  toast: (msg: string) => void;
}) {
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<CommentDTO | null>(null);
  const [posting, setPosting] = useState(false);
  const [sort, setSort] = useState<"newest" | "top">("newest");
  const inputRef = useRef<HTMLInputElement>(null);
  const isOwner = meId !== null && meId === video.author.id;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api.comments(video.id);
      setComments(d.comments);
    } catch (e) {
      setError(e instanceof ClientApiError ? e.message : "Could not load comments.");
    } finally {
      setLoading(false);
    }
  }, [video.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  const patchComment = (id: string, fn: (c: CommentDTO) => CommentDTO): CommentDTO[] =>
    comments.map((c) => {
      if (c.id === id) return fn(c);
      return { ...c, replies: c.replies.map((r) => (r.id === id ? fn(r) : r)) };
    });

  const handleLike = async (c: CommentDTO) => {
    if (!meId) return onRequireAuth();
    const prev = comments;
    setComments(patchComment(c.id, (x) => ({ ...x, likedByMe: !x.likedByMe, likeCount: x.likeCount + (x.likedByMe ? -1 : 1) })));
    try {
      const r = await api.likeComment(c.id);
      setComments((cur) => cur.map((x) => (x.id === c.id ? { ...x, likedByMe: r.liked, likeCount: r.likeCount } : { ...x, replies: x.replies.map((y) => (y.id === c.id ? { ...y, likedByMe: r.liked, likeCount: r.likeCount } : y)) })));
    } catch {
      setComments(prev);
      toast("Could not update like. Please try again.");
    }
  };

  const handleDelete = async (c: CommentDTO) => {
    try {
      await api.deleteComment(c.id);
      setComments((cur) =>
        cur
          .filter((x) => x.id !== c.id)
          .map((x) => ({ ...x, replies: x.replies.filter((y) => y.id !== c.id) })),
      );
      if (c.status !== "held") onCommentCount(video.id, -1);
      toast("Comment deleted.");
    } catch (e) {
      toast(e instanceof ClientApiError ? e.message : "Could not delete comment.");
    }
  };

  const handlePin = async (c: CommentDTO) => {
    try {
      if (c.isPinned) {
        const d = await api.unpinComment(c.id);
        setComments((cur) => cur.map((x) => (x.id === c.id ? { ...x, isPinned: d.comment.isPinned } : { ...x, isPinned: false })));
        toast("Comment unpinned.");
      } else {
        const d = await api.pinComment(c.id);
        setComments((cur) => {
          const next = cur.map((x) => ({ ...x, isPinned: x.id === c.id ? d.comment.isPinned : false }));
          const pinned = next.find((x) => x.id === c.id);
          return pinned ? [pinned, ...next.filter((x) => x.id !== c.id)] : next;
        });
        toast("Comment pinned.");
      }
    } catch (e) {
      toast(e instanceof ClientApiError ? e.message : "Could not update pin.");
    }
  };

  const handleApprove = async (c: CommentDTO) => {
    try {
      const d = await api.approveComment(c.id);
      setComments((cur) =>
        cur.map((x) =>
          x.id === c.id
            ? { ...d.comment, replies: x.replies }
            : { ...x, replies: x.replies.map((r) => (r.id === c.id ? d.comment : r)) },
        ),
      );
      onCommentCount(video.id, 1);
      toast("Comment approved and published.");
    } catch (e) {
      toast(e instanceof ClientApiError ? e.message : "Could not approve comment.");
    }
  };

  const handlePost = async () => {
    if (!meId) return onRequireAuth();
    const body = draft.trim();
    if (!body) return;
    setPosting(true);
    try {
      const d = await api.addComment(video.id, body, replyTo?.id ?? null);
      if (replyTo) {
        setComments((cur) => cur.map((x) => (x.id === replyTo.id ? { ...x, replies: [...x.replies, d.comment] } : x)));
      } else {
        setComments((cur) => [d.comment, ...cur]);
      }
      if (d.comment.status === "held") {
        toast("Your comment was held for the creator's review.");
      } else {
        onCommentCount(video.id, 1);
      }
      setDraft("");
      setReplyTo(null);
    } catch (e) {
      toast(e instanceof ClientApiError ? e.message : "Could not post comment.");
    } finally {
      setPosting(false);
    }
  };

  const visibleComments = comments.filter((c) => c.status !== "held");
  const heldComments = comments.filter((c) => c.status === "held");
  const sortedVisible =
    sort === "top"
      ? [...visibleComments].sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return b.likeCount - a.likeCount || b.createdAt.localeCompare(a.createdAt);
        })
      : visibleComments;

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={`Comments on video by ${video.author.username}`}>
      <button aria-label="Close comments" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <aside className="anim-fade-up absolute bottom-0 right-0 top-0 flex w-full max-w-[420px] flex-col bg-bg-panel shadow-2xl sm:top-16 sm:rounded-t-lg">
        <header className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <h2 className="text-sm font-bold">{formatCount(video.commentCount)} comments</h2>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 text-xs font-semibold" role="group" aria-label="Sort comments">
              <button onClick={() => setSort("newest")} aria-pressed={sort === "newest"} className={cn("rounded-full px-2.5 py-1 transition", sort === "newest" ? "bg-bg-card text-text-primary" : "text-text-muted hover:text-text-primary")}>
                Newest
              </button>
              <button onClick={() => setSort("top")} aria-pressed={sort === "top"} className={cn("rounded-full px-2.5 py-1 transition", sort === "top" ? "bg-bg-card text-text-primary" : "text-text-muted hover:text-text-primary")}>
                Top
              </button>
            </div>
            <button onClick={onClose} aria-label="Close comments" className="text-text-muted transition hover:text-text-primary">
              <XIcon size={20} />
            </button>
          </div>
        </header>

        <div className="pulse-scroll flex-1 overflow-y-auto px-4 py-4">
          {loading ? (
            <div className="flex flex-col gap-4" aria-label="Loading comments">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3">
                  <div className="skeleton h-9 w-9 rounded-full" />
                  <div className="flex-1">
                    <div className="skeleton h-3 w-24 rounded" />
                    <div className="skeleton mt-2 h-3 w-3/4 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-danger">{error}</p>
              <Button variant="secondary" size="sm" onClick={() => void load()}>Try again</Button>
            </div>
          ) : comments.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <p className="text-sm font-semibold">No comments yet</p>
              <p className="text-sm text-text-muted">Be the first to say something.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {sortedVisible.map((c) => (
                <CommentRow
                  key={c.id}
                  comment={c}
                  meId={meId}
                  videoAuthorId={video.author.id}
                  onLike={(x) => void handleLike(x)}
                  onDelete={(x) => void handleDelete(x)}
                  onReply={(x) => setReplyTo(x)}
                  onPin={(x) => void handlePin(x)}
                  onApprove={(x) => void handleApprove(x)}
                  onOpenProfile={onOpenProfile}
                />
              ))}
              {isOwner && heldComments.length > 0 ? (
                <section aria-label="Comments held for review">
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-text-muted">
                    For review ({heldComments.length})
                  </h3>
                  <div className="flex flex-col gap-5">
                    {heldComments.map((c) => (
                      <CommentRow
                        key={c.id}
                        comment={c}
                        meId={meId}
                        videoAuthorId={video.author.id}
                        onLike={(x) => void handleLike(x)}
                        onDelete={(x) => void handleDelete(x)}
                        onReply={(x) => setReplyTo(x)}
                        onPin={(x) => void handlePin(x)}
                        onApprove={(x) => void handleApprove(x)}
                        onOpenProfile={onOpenProfile}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>

        <footer className="border-t border-border-subtle px-4 py-3">
          {replyTo ? (
            <div className="mb-2 flex items-center justify-between text-xs text-text-muted">
              <span>
                Replying to <span className="font-semibold text-text-secondary">@{replyTo.author.username}</span>
              </span>
              <button onClick={() => setReplyTo(null)} className="font-semibold hover:text-text-primary">Cancel</button>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handlePost();
              }}
              placeholder={meId ? "Add a comment…" : "Log in to comment"}
              aria-label="Add a comment"
              maxLength={500}
              className="h-11 flex-1 rounded-full bg-bg-card px-4 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-border-subtle"
            />
            <Button size="sm" className="h-11 rounded-full px-4" disabled={!draft.trim() || posting} loading={posting} onClick={() => void handlePost()}>
              <SendIcon size={16} /> Post
            </Button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
