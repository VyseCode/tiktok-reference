# Pulse — Anatomy Map (TikTok web reference, fictional brand)

Studied from TikTok web desktop anatomy; recreated with original CSS, fictional
brand "Pulse", inline SVG icons drawn generically (no copied artwork), and
simulated gradient "videos" (no real footage).

## Layout regions (desktop ≥1024px)

| Region | Width | Behavior |
|--------|-------|----------|
| Left sidebar | 348px fixed | Owns no scroll on desktop (page scrolls); logo, search box, nav (For You, Following, LIVE, Profile), login card / user card, Suggested creators, Trending hashtags, footer links |
| Feed column | flex-1, centered | Vertical snap-scroll (`scroll-snap-type: y mandatory`), each video card ~420×740 (9:16-ish, max-height 92vh), gap 16px |
| Action rail | inside card, right edge | Avatar (48px) with follow `+` badge, then circular 48px buttons: Like, Comment, Save, Share, each with count label below |
| Top tabs | over feed | "Following \| For You" centered text tabs, active = white + underline bar |
| Comment panel | right slide-over 420px | Header "N comments", scrollable list, composer pinned bottom |
| Modals | centered, dim backdrop | Auth, Upload, Shortcuts help, Followers list |

## Dimensions & density

- Spacing scale 4px base: 4/8/12/16/20/24/32/40.
- Sidebar nav rows 48px tall, 16px horizontal padding, 20px icons, 16px labels (600 weight active).
- Card radius 12px; buttons radius 4px (primary) / 8px (pills); inputs 4px.
- Avatar sizes: 32 (comments/suggestions), 48 (rail/profile), 96 (profile header).
- Density: compact rows in sidebar lists; comfortable cards in feed.

## Typography

- Font: system geometric-humanist stack (`-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial`).
- Scale: 12 (counts micro), 13 (secondary), 14 (body small), 16 (body/nav), 18 (card username), 24 (headings), 32 (profile name).
- Weights: 400 body, 600 nav/buttons, 700 headings/counts. Letter-spacing normal; micro-labels uppercase 11px.

## Color (dark-native; separation by lightness steps + white-alpha borders)

| Token | Value | Use |
|-------|-------|-----|
| `--bg-app` | `#000000` | app background |
| `--bg-rail` | `#000000` | sidebar (border-right white 8%) |
| `--bg-panel` | `#161823` | panels, modals, comment drawer |
| `--bg-card` | `#121212` | raised cards, inputs |
| `--bg-hover` | `rgba(255,255,255,.08)` | hover step |
| `--bg-active` | `rgba(255,255,255,.14)` | pressed/selected |
| `--text-primary` | `#ffffff` | primary text |
| `--text-secondary` | `rgba(255,255,255,.75)` | secondary |
| `--text-muted` | `rgba(255,255,255,.5)` | muted/counts |
| `--border-subtle` | `rgba(255,255,255,.12)` | hairlines |
| `--accent` | `#fe2c55` | primary CTA, like-active (Pulse rose) |
| `--accent-2` | `#25f4ee` | secondary accent (cyan) — used sparingly for LIVE badge/gradient |
| `--danger` | `#fe2c55` | destructive |
| `--success` | `#2ecc71` | confirmations |

Note: accent hues echo the reference product's duotone energy but the brand,
logo mark (concentric pulse rings SVG), and all artwork are original.

## Iconography

Inline SVG, 24px grid, 2px stroke, rounded caps/joins, `currentColor`.
Sizes: 16 inline, 20 nav/rows, 24 headers, 32 rail actions (filled variants for
like/save active states). No emoji as UI icons — emoji only inside fictional
captions/comments.

## Signature micro-interactions

- Nav item: hover = one lightness step; active = accent text + left bar grows.
- Rail buttons: press `scale(.92)` 120ms; like burst = heart scales 1→1.25→1 with accent fill.
- Feed: snap scroll; only the centered card plays (IntersectionObserver ≥60% visible).
- Double-click card = like + heart burst overlay.
- Comment drawer slides in 200ms ease-out; modal fade+scale .98→1.
- Follow `+` badge rotates to `×`→check on follow.
- `prefers-reduced-motion`: animations collapse to instant.

## Responsive

- ≥1024px: full 348px sidebar.
- 768–1023px: 72px icon rail (labels hidden, tooltips via title), feed centered.
- <768px: sidebar hidden; bottom bar (Home, Discover→Search, Upload +, Inbox, Profile) 56px; feed full-bleed; rail overlays card right edge; touch targets ≥44px.

## Simulated video treatment

Each video is a CSS animated gradient (per-video hue pair + pattern: waves,
grid, rings, diagonal) with a moving highlight sweep, big watermark glyph,
progress bar, and "SIMULATED" badge. Playback is a client clock: progress =
elapsed/duration, loops. Duets render two gradient panes side by side.
