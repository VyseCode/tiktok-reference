"use client";

import { useEffect, useState } from "react";
import { api, ClientApiError } from "@/components/api";
import { GradientPane } from "@/components/SimulatedVideo";
import { Avatar, Button, Kbd, Modal, TextField, formatCount } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { PublicUser, SoundDTO, VideoDTO } from "@/lib/domain/types";

export function AuthModal({
  open,
  onClose,
  onAuthed,
}: {
  open: boolean;
  onClose: () => void;
  onAuthed: (user: PublicUser) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const d =
        mode === "login"
          ? await api.login({ email, password })
          : await api.register({ username, email, password, displayName });
      onAuthed(d.user);
      onClose();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setError(err.details ? Object.values(err.details)[0] : err.message);
      } else {
        setError("Could not sign in. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={mode === "login" ? "Log in to Pulse" : "Sign up for Pulse"}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {mode === "register" ? (
          <>
            <TextField label="Username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. nova.moves" required autoComplete="username" />
            <TextField label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Nova Rivers" required autoComplete="name" />
          </>
        ) : null}
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.test" required autoComplete="email" />
        <TextField
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="8+ characters, upper, lower, digit"
          required
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
        {error ? (
          <p role="alert" className="rounded-[4px] bg-danger/15 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" loading={busy} className="w-full">
          {mode === "login" ? "Log in" : "Sign up"}
        </Button>
        <p className="text-center text-sm text-text-muted">
          {mode === "login" ? "New to Pulse? " : "Already have an account? "}
          <button type="button" className="font-semibold text-accent hover:underline" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>
            {mode === "login" ? "Sign up" : "Log in"}
          </button>
        </p>
        <p className="text-center text-xs text-text-muted">
          Demo accounts: nova@example.test / Demo1234! · kai@example.test / Demo1234!
        </p>
      </form>
    </Modal>
  );
}

const PATTERNS = ["waves", "grid", "rings", "diagonal", "pulse"] as const;
const GLYPHS = ["♪", "✦", "♥", "☾", "▲", "✿"];

export function UploadModal({
  open,
  onClose,
  duetSource,
  stitchSource,
  onPublished,
  toast,
}: {
  open: boolean;
  onClose: () => void;
  duetSource: VideoDTO | null;
  stitchSource?: VideoDTO | null;
  onPublished: (video: VideoDTO) => void;
  toast: (msg: string) => void;
}) {
  const [caption, setCaption] = useState("");
  const [sounds, setSounds] = useState<SoundDTO[]>([]);
  const [soundId, setSoundId] = useState("");
  const [duration, setDuration] = useState(15);
  const [hueA, setHueA] = useState(340);
  const [hueB, setHueB] = useState(200);
  const [pattern, setPattern] = useState<(typeof PATTERNS)[number]>("waves");
  const [glyph, setGlyph] = useState("♪");
  const [stitchStart, setStitchStart] = useState(0);
  const [stitchEnd, setStitchEnd] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.sounds().then((d) => {
      setSounds(d.sounds);
      if (d.sounds[0]) setSoundId((cur) => cur || d.sounds[0].id);
    }).catch(() => setError("Could not load sounds."));
    if (duetSource) {
      const timer = window.setTimeout(() => {
        setCaption(`Duet with @${duetSource.author.username} ${duetSource.caption.slice(0, 40)} #duet`);
        setSoundId(duetSource.sound.id);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    if (stitchSource) {
      const timer = window.setTimeout(() => {
        setCaption(`Stitched from @${stitchSource.author.username} — continuing the story #stitch`);
        setSoundId(stitchSource.sound.id);
        setStitchStart(0);
        setStitchEnd(Math.min(5, stitchSource.durationSec));
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, duetSource, stitchSource]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!soundId) return setError("Pick a sound first.");
    if (stitchSource) {
      if (!(stitchEnd > stitchStart)) return setError("Stitch segment must be non-empty (end after start).");
      if (stitchEnd - stitchStart > 15) return setError("Stitch segment may be at most 15 seconds.");
      if (stitchEnd > stitchSource.durationSec) return setError("Stitch segment is outside the source video.");
    }
    setBusy(true);
    try {
      const d = await api.createVideo({
        caption: caption.trim(),
        soundId,
        durationSec: duration,
        hueA,
        hueB,
        pattern,
        glyph,
        isDuet: Boolean(duetSource),
        ...(duetSource ? { duetWithId: duetSource.id } : {}),
        isStitch: Boolean(stitchSource),
        ...(stitchSource
          ? { stitchWithId: stitchSource.id, stitchStartSec: stitchStart, stitchEndSec: stitchEnd }
          : {}),
        clientMutationId: `cm-${Date.now()}`,
      });
      onPublished(d.video);
      toast(duetSource ? "Duet published." : stitchSource ? "Stitch published." : "Video published.");
      setCaption("");
      onClose();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Could not publish. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={duetSource ? "Create a duet" : stitchSource ? "Create a stitch" : "Upload a simulated video"} wide>
      <p className="mb-4 rounded-[4px] bg-bg-card px-3 py-2 text-xs text-text-muted">
        Pulse videos are simulated: pick a gradient scene and it animates as the “footage”. No real video is uploaded.
      </p>
      <form onSubmit={submit} className="grid gap-6 md:grid-cols-[1fr_220px]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="up-caption" className="text-sm font-semibold">Caption</label>
            <textarea
              id="up-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={3}
              maxLength={2200}
              placeholder="Describe your video… #hashtags welcome"
              className="rounded-[4px] border border-border-subtle bg-bg-card px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              required
            />
            <span className="text-right text-xs text-text-muted">{caption.length}/2200</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="up-sound" className="text-sm font-semibold">Sound</label>
            <select
              id="up-sound"
              value={soundId}
              onChange={(e) => setSoundId(e.target.value)}
              className="h-11 rounded-[4px] border border-border-subtle bg-bg-card px-3 text-sm focus:border-accent focus:outline-none"
              required
            >
              {sounds.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} — {s.artist} ({formatCount(s.usageCount)} uses)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="up-duration" className="text-sm font-semibold">Duration: {duration}s</label>
              <input id="up-duration" type="range" min={3} max={120} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="accent-[#fe2c55]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="up-pattern" className="text-sm font-semibold">Scene pattern</label>
              <select id="up-pattern" value={pattern} onChange={(e) => setPattern(e.target.value as (typeof PATTERNS)[number])} className="h-11 rounded-[4px] border border-border-subtle bg-bg-card px-3 text-sm focus:border-accent focus:outline-none">
                {PATTERNS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="up-huea" className="text-sm font-semibold">Hue A: {hueA}°</label>
              <input id="up-huea" type="range" min={0} max={359} value={hueA} onChange={(e) => setHueA(Number(e.target.value))} className="accent-[#fe2c55]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="up-hueb" className="text-sm font-semibold">Hue B: {hueB}°</label>
              <input id="up-hueb" type="range" min={0} max={359} value={hueB} onChange={(e) => setHueB(Number(e.target.value))} className="accent-[#25f4ee]" />
            </div>
          </div>

          {stitchSource ? (
            <div className="flex flex-col gap-2 rounded-[4px] border border-border-subtle bg-bg-card p-3">
              <span className="text-sm font-semibold">
                Stitch segment from @{stitchSource.author.username} ({stitchSource.durationSec}s video)
              </span>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="up-stitch-start" className="text-xs font-semibold text-text-secondary">Start: {stitchStart}s</label>
                  <input
                    id="up-stitch-start"
                    type="range"
                    min={0}
                    max={stitchSource.durationSec}
                    step={1}
                    value={stitchStart}
                    onChange={(e) => setStitchStart(Math.min(Number(e.target.value), Math.max(0, stitchEnd - 1)))}
                    className="accent-[#fe2c55]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="up-stitch-end" className="text-xs font-semibold text-text-secondary">End: {stitchEnd}s</label>
                  <input
                    id="up-stitch-end"
                    type="range"
                    min={0}
                    max={stitchSource.durationSec}
                    step={1}
                    value={stitchEnd}
                    onChange={(e) => setStitchEnd(Math.max(Number(e.target.value), stitchStart + 1))}
                    className="accent-[#25f4ee]"
                  />
                </div>
              </div>
              <p className="text-xs text-text-muted">
                Plays {stitchEnd - stitchStart}s of the original, then your gradient. Max segment 15s.
              </p>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Center glyph</span>
            <div className="flex gap-2">
              {GLYPHS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGlyph(g)}
                  aria-pressed={glyph === g}
                  className={cn("flex h-10 w-10 items-center justify-center rounded-[4px] border text-lg", glyph === g ? "border-accent bg-accent/15" : "border-border-subtle bg-bg-card hover:bg-bg-hover")}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <p role="alert" className="rounded-[4px] bg-danger/15 px-3 py-2 text-sm text-danger">{error}</p>
          ) : null}
          <Button type="submit" size="lg" loading={busy} disabled={!caption.trim()}>
            {duetSource ? "Publish duet" : stitchSource ? "Publish stitch" : "Publish"}
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Live preview</span>
          <div className="aspect-[9/16] w-full overflow-hidden rounded-lg">
            {stitchSource ? (
              <div className="flex h-full flex-col">
                <div className="h-[38%]">
                  <GradientPane spec={{ hueA: stitchSource.hueA, hueB: stitchSource.hueB, pattern: stitchSource.pattern, glyph: stitchSource.glyph }} playing label={`@${stitchSource.author.username} ${stitchStart}–${stitchEnd}s`} />
                </div>
                <div className="h-[62%] border-t-2 border-white/70">
                  <GradientPane spec={{ hueA, hueB, pattern, glyph }} playing label="You" />
                </div>
              </div>
            ) : duetSource ? (
              <div className="flex h-full">
                <div className="h-full flex-1"><GradientPane spec={{ hueA, hueB, pattern, glyph }} playing label="You" /></div>
                <div className="h-full flex-1 border-l-2 border-white/70">
                  <GradientPane spec={{ hueA: duetSource.hueA, hueB: duetSource.hueB, pattern: duetSource.pattern, glyph: duetSource.glyph }} playing label={`@${duetSource.author.username}`} />
                </div>
              </div>
            ) : (
              <GradientPane spec={{ hueA, hueB, pattern, glyph }} playing />
            )}
          </div>
          <p className="text-xs text-text-muted">
            {stitchSource ? `Simulated playback · original segment first, then your ${duration}s` : `Simulated playback · ${duration}s loop`}
          </p>
        </div>
      </form>
    </Modal>
  );
}

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: Array<[string, string]> = [
    ["j / ↓", "Next video"],
    ["k / ↑", "Previous video"],
    ["m", "Mute / unmute"],
    ["l", "Like current video"],
    ["s", "Save current video"],
    ["c", "Open comments"],
    ["/", "Focus search"],
    ["u", "Upload"],
    ["f", "Fullscreen current video"],
    ["?", "This shortcuts panel"],
    ["Esc", "Close panel / modal"],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts">
      <div className="flex flex-col gap-2">
        {rows.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between rounded-[4px] bg-bg-card px-3 py-2">
            <span className="text-sm">{label}</span>
            <span className="flex gap-1">
              {key.split(" / ").map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </div>
        ))}
        <p className="mt-2 text-xs text-text-muted">Shortcuts are ignored while typing in a field.</p>
      </div>
    </Modal>
  );
}

export function FollowListModal({
  open,
  onClose,
  username,
  kind,
  onOpenProfile,
  onFollowToggle,
}: {
  open: boolean;
  onClose: () => void;
  username: string | null;
  kind: "followers" | "following";
  onOpenProfile: (username: string) => void;
  onFollowToggle: (user: PublicUser) => void;
}) {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !username) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
    }, 0);
    (kind === "followers" ? api.followers(username) : api.following(username))
      .then((d) => { if (!cancelled) setUsers(d.users); })
      .catch((e) => { if (!cancelled) setError(e instanceof ClientApiError ? e.message : "Could not load list."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, username, kind]);

  return (
    <Modal open={open && Boolean(username)} onClose={onClose} title={kind === "followers" ? "Followers" : "Following"}>
      {loading ? (
        <div className="flex flex-col gap-3" aria-label="Loading">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="skeleton h-10 w-10 rounded-full" />
              <div className="skeleton h-3 w-32 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-danger" role="alert">{error}</p>
      ) : users.length === 0 ? (
        <p className="py-6 text-center text-sm text-text-muted">Nobody here yet.</p>
      ) : (
        <div className="flex flex-col">
          {users.map((u) => (
            <div key={u.id} className="flex items-center gap-3 rounded-[4px] px-2 py-2 transition hover:bg-bg-hover">
              <button onClick={() => { onClose(); onOpenProfile(u.username); }} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Avatar username={u.username} displayName={u.displayName} hue={u.avatarHue} size={40} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">@{u.username}</span>
                  <span className="block truncate text-xs text-text-muted">{u.displayName}</span>
                </span>
              </button>
              {!u.isSelf ? (
                <Button size="sm" variant={u.isFollowing ? "secondary" : "primary"} onClick={() => onFollowToggle(u)}>
                  {u.isFollowing ? "Following" : "Follow"}
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
