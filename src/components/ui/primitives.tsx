"use client";

import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { XIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
};

export function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...props }: ButtonProps) {
  const styles = {
    primary: "bg-accent text-white hover:brightness-110 disabled:opacity-50",
    secondary: "bg-bg-active text-text-primary hover:bg-bg-hover disabled:opacity-50",
    ghost: "bg-transparent text-text-secondary hover:bg-bg-hover disabled:opacity-50",
    danger: "bg-danger text-white hover:brightness-110 disabled:opacity-50",
  }[variant];
  const sizes = {
    sm: "h-8 px-3 text-[13px] rounded-[4px]",
    md: "h-10 px-4 text-sm rounded-[4px]",
    lg: "h-12 px-6 text-base rounded-[4px]",
  }[size];
  return (
    <button
      className={cn("inline-flex items-center justify-center gap-2 font-semibold transition active:scale-[0.98] disabled:pointer-events-none", styles, sizes, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn("inline-flex h-10 w-10 items-center justify-center rounded-full text-text-secondary transition hover:bg-bg-hover hover:text-text-primary active:scale-95", className)}
      {...props}
    >
      {children}
    </button>
  );
}

export function Avatar({
  username,
  displayName,
  hue,
  size = 32,
  className,
}: {
  username: string;
  displayName: string;
  hue: number;
  size?: number;
  className?: string;
}) {
  const initials = (displayName || username).slice(0, 2).toUpperCase();
  return (
    <span
      className={cn("inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold text-white", className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.36),
        background: `linear-gradient(135deg, hsl(${hue} 85% 55%), hsl(${(hue + 60) % 360} 85% 45%))`,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function Badge({ children, tone = "accent" }: { children: ReactNode; tone?: "accent" | "muted" | "live" }) {
  const styles = {
    accent: "bg-accent text-white",
    muted: "bg-bg-active text-text-secondary",
    live: "bg-accent text-white",
  }[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", styles)}>
      {children}
    </span>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string };

export function TextField({ label, hint, error, id, className, ...props }: FieldProps) {
  const fieldId = id ?? `f-${label.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-sm font-semibold text-text-primary">
        {label}
      </label>
      <input
        id={fieldId}
        aria-describedby={error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
        aria-invalid={Boolean(error)}
        className={cn(
          "h-11 rounded-[4px] border border-border-subtle bg-bg-card px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${fieldId}-err`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="text-xs text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Switch({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2">
      <span className="text-sm text-text-primary">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40",
          checked ? "bg-accent" : "bg-bg-active",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all",
            checked ? "left-[22px]" : "left-0.5",
          )}
        />
      </button>
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,button,textarea,select")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close dialog" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        ref={ref}
        className={cn("anim-fade-up relative max-h-[90vh] w-full overflow-y-auto rounded-lg bg-bg-panel p-6 shadow-2xl pulse-scroll", wide ? "max-w-2xl" : "max-w-md")}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <XIcon size={20} />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex gap-6 border-b border-border-subtle" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "relative pb-2.5 text-sm font-semibold transition",
            active === t.id ? "text-text-primary" : "text-text-muted hover:text-text-secondary",
          )}
        >
          {t.label}
          {active === t.id ? <span className="absolute inset-x-0 -bottom-px h-0.5 bg-text-primary" /> : null}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      <p className="text-base font-semibold text-text-primary">{title}</p>
      <p className="max-w-sm text-sm text-text-muted">{body}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center" role="alert">
      <p className="text-sm text-danger">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="flex flex-col gap-3 p-4" aria-hidden="true">
      <div className="skeleton h-[420px] w-full rounded-lg" />
      <div className="skeleton h-4 w-2/3 rounded" />
      <div className="skeleton h-4 w-1/3 rounded" />
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded border border-border-subtle bg-bg-card px-1.5 font-mono text-[11px] text-text-secondary">
      {children}
    </kbd>
  );
}
