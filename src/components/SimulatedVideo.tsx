"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { PauseIcon, PlayIcon } from "@/components/icons";

export type GradientSpec = {
  hueA: number;
  hueB: number;
  pattern: string;
  glyph: string;
};

function patternBackground(spec: GradientSpec): string {
  const a = `hsl(${spec.hueA} 85% 45%)`;
  const b = `hsl(${spec.hueB} 85% 35%)`;
  const c = `hsl(${(spec.hueA + 40) % 360} 90% 60%)`;
  switch (spec.pattern) {
    case "grid":
      return `linear-gradient(${a}, ${b}), repeating-linear-gradient(0deg, transparent 0 34px, rgba(255,255,255,.14) 34px 35px), repeating-linear-gradient(90deg, transparent 0 34px, rgba(255,255,255,.14) 34px 35px)`;
    case "rings":
      return `radial-gradient(circle at 50% 42%, ${c} 0 12%, transparent 13%), radial-gradient(circle at 50% 42%, ${a} 0 30%, transparent 31%), radial-gradient(circle at 50% 42%, ${b} 0 52%, transparent 53%), linear-gradient(160deg, ${a}, ${b})`;
    case "diagonal":
      return `repeating-linear-gradient(45deg, ${a} 0 46px, ${b} 46px 92px, ${c} 92px 104px)`;
    case "pulse":
      return `conic-gradient(from 210deg at 50% 45%, ${a}, ${b}, ${c}, ${a})`;
    default:
      return `linear-gradient(155deg, ${a}, ${b} 55%, ${c})`;
  }
}

export function GradientPane({ spec, playing, label }: { spec: GradientSpec; playing: boolean; label?: string }) {
  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: patternBackground(spec) }} aria-hidden="true">
      <div
        className="absolute inset-0 opacity-70"
        style={{
          background: `radial-gradient(ellipse 70% 45% at 30% 20%, hsla(${spec.hueB} 95% 70% / .55), transparent 60%), radial-gradient(ellipse 60% 40% at 75% 80%, hsla(${spec.hueA} 95% 65% / .5), transparent 60%)`,
        }}
      />
      {playing ? (
        <div
          className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          style={{ animation: "pulse-sweep 3.2s linear infinite" }}
        />
      ) : null}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        <span className="select-none text-[92px] font-black leading-none text-white/85 drop-shadow-[0_4px_24px_rgba(0,0,0,.45)]">
          {spec.glyph}
        </span>
        {label ? <span className="rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white">{label}</span> : null}
      </div>
    </div>
  );
}

export type StitchSpec = {
  /** Source gradient shown first, for the borrowed segment. */
  source: GradientSpec;
  /** Segment of the source video, in seconds. */
  startSec: number;
  endSec: number;
  /** Label for the source pane, e.g. "@nova.moves". */
  sourceLabel?: string;
};

export function SimulatedVideo({
  spec,
  duetSpec,
  stitchSpec,
  durationSec,
  playing,
  muted,
  startAtSec = 0,
  onTogglePlay,
  onProgress,
  onEnded,
  className,
}: {
  spec: GradientSpec;
  duetSpec?: GradientSpec | null;
  stitchSpec?: StitchSpec | null;
  durationSec: number;
  playing: boolean;
  muted: boolean;
  startAtSec?: number;
  onTogglePlay?: () => void;
  onProgress?: (sec: number, completed: boolean) => void;
  onEnded?: () => void;
  className?: string;
}) {
  const [elapsed, setElapsed] = useState(startAtSec);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number | null>(null);
  const reportedRef = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setElapsed(startAtSec);
      reportedRef.current = false;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [startAtSec]);

  useEffect(() => {
    if (!playing) {
      lastRef.current = null;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    const tick = (t: number) => {
      if (lastRef.current === null) lastRef.current = t;
      const dt = (t - lastRef.current) / 1000;
      lastRef.current = t;
      setElapsed((prev) => {
        const next = prev + dt;
        if (next >= durationSec) {
          if (!reportedRef.current) {
            reportedRef.current = true;
            onProgress?.(durationSec, true);
            onEnded?.();
          }
          return 0;
        }
        if (Math.floor(next) !== Math.floor(prev)) onProgress?.(next, false);
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, durationSec, onProgress, onEnded]);

  const pct = Math.min(100, (elapsed / Math.max(durationSec, 1)) * 100);
  const resumePct = startAtSec > 0 ? Math.min(100, (startAtSec / Math.max(durationSec, 1)) * 100) : 0;
  // Stitch: the source segment plays first, then this creator's gradient.
  const stitchLen = stitchSpec ? Math.max(0, stitchSpec.endSec - stitchSpec.startSec) : 0;
  const inStitchSegment = Boolean(stitchSpec) && elapsed < stitchLen;

  return (
    <div
      className={cn("group/sim relative h-full w-full cursor-pointer select-none overflow-hidden bg-black", className)}
      onClick={onTogglePlay}
      role="button"
      tabIndex={0}
      aria-label={playing ? "Pause simulated video" : "Play simulated video"}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onTogglePlay?.();
        }
      }}
    >
      {stitchSpec ? (
        inStitchSegment ? (
          <GradientPane spec={stitchSpec.source} playing={playing} label={stitchSpec.sourceLabel ?? "Original"} />
        ) : (
          <GradientPane spec={spec} playing={playing} label="This creator" />
        )
      ) : duetSpec ? (
        <div className="flex h-full w-full">
          <div className="relative h-full flex-1">
            <GradientPane spec={spec} playing={playing} label="This creator" />
          </div>
          <div className="relative h-full flex-1 border-l-2 border-white/70">
            <GradientPane spec={duetSpec} playing={playing} label="Original" />
          </div>
        </div>
      ) : (
        <GradientPane spec={spec} playing={playing} />
      )}

      {!playing ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/25">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white">
            <PlayIcon size={30} />
          </span>
        </div>
      ) : null}

      <div className="absolute left-3 top-3 flex items-center gap-2">
        <span className="rounded-[4px] bg-black/55 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Simulated
        </span>
        {muted ? (
          <span className="rounded-[4px] bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/80">
            Muted
          </span>
        ) : null}
      </div>

      <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20" aria-hidden="true">
        {resumePct > 0 ? (
          <div className="absolute inset-y-0 left-0 bg-white/45" style={{ width: `${resumePct}%` }} />
        ) : null}
        {stitchSpec && stitchLen > 0 ? (
          <div
            className="absolute inset-y-0 bg-white/70"
            style={{ left: 0, width: `${Math.min(100, (stitchLen / Math.max(durationSec, 1)) * 100)}%` }}
            title="Stitched segment"
          />
        ) : null}
        <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <span className="sr-only" aria-live="off">
        {Math.floor(elapsed)} of {durationSec} seconds
      </span>
      <PauseIcon size={1} className="hidden" />
    </div>
  );
}
