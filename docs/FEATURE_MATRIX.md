# Pulse — Feature Matrix

Brand: **Pulse** (fictional). Independent reference implementation inspired by TikTok, not affiliated with or endorsed by TikTok. All people, videos, sounds, and metrics are fictional and simulated — no real video files exist; every "video" is an animated gradient card with a simulated playback clock.

Tier key: **T0** core loop · **T1** product completeness · **T2** depth · **T3** polish. Creative enhancements (beyond the reference product) are marked ★.

## Core workflows

| # | Feature | Actor | Workflow steps | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------------|------------|------------|------------|------|
| 1 | Register | Guest | Open auth → submit username/email/password → account created, session cookie set | `POST /api/auth/register` | Auth modal | Duplicate email/username 409; weak password 400; unknown fields 400 | T0 |
| 2 | Login / logout | Guest/User | Submit credentials → httpOnly JWT cookie; logout clears cookie | `POST /api/auth/login`, `POST /api/auth/logout` | Auth modal, avatar menu | Wrong password 401 (generic message); tampered token treated as logged out | T0 |
| 3 | Session boot check | Guest/User | App loads → `GET /api/auth/me` returns `{user}` or `{user:null}` (200) | `GET /api/auth/me` | App shell | Deleted user → null; never 401 here | T0 |
| 4 | For You feed | Anyone | Open app → ranked videos by server-side engagement score, cursor pagination | `GET /api/feed?tab=foryou` | Vertical snap feed | Empty DB → empty state; cursor tamper → 400 | T0 |
| 5 | Following feed | User | Tab "Following" → only followed creators' videos | `GET /api/feed?tab=following` | Feed tabs | Logged out → login prompt; follows nobody → empty state with suggestions | T0 |
| 6 | Simulated playback | Viewer | Video enters viewport → gradient animates, progress advances; click toggles play/pause; loops at duration | Client clock + `POST /api/videos/:id/view` | Video card | Off-screen videos pause; reduced-motion respected | T0 |
| 7 | Like / unlike | User | Tap heart on rail → count ±1, heart fills, author notified | `POST /api/videos/:id/like` | Action rail | Logged out → auth modal; double-tap idempotent toggle | T0 |
| 8 | Comment thread | Viewer/User | Open comments → read top-level + replies; post comment/reply; like comment; delete own | `GET/POST /api/videos/:id/comments`, `DELETE /api/comments/:id`, `POST /api/comments/:id/like` | Slide-over panel | Empty body 400; deleting others' comment 404 (hidden) unless video owner | T0 |
| 9 | Share | User | Tap share → count +1, copy-link toast, author notified | `POST /api/videos/:id/share` | Action rail | Self-share counts but no self-notification | T0 |
| 10 | Save / unsave | User | Tap bookmark → saved; appears in profile "Saved" tab | `POST /api/videos/:id/save`, `GET /api/me/saved` | Rail + profile tab | Logged out → auth modal | T0 |
| 11 | Follow / unfollow | User | Tap + on avatar or Follow button → counts update, suggested list updates | `POST /api/users/:id/follow` | Rail avatar, profile, suggestions | Self-follow 400; logged out → auth modal | T0 |
| 12 | Upload (simulated) | User | Upload button → pick gradient pattern, duration, sound, caption/hashtags, duet source → publish → appears in feed + profile | `POST /api/videos` | Upload modal with live preview | Caption >2200 → 400; unknown sound 400; logged out → auth modal | T0 |
| 13 | Profile | Anyone | Visit `@username` → header (avatar, counts, bio, follow btn), Videos grid | `GET /api/users/:username` | Profile view | Unknown username 404 view; private account hides liked tab | T0 |
| 14 | Profile tabs: Videos / Liked / Saved | Owner/visitor | Switch tabs → cursor-paginated grids | `GET /api/users/:username`, `GET /api/me/liked`, `GET /api/me/saved` | Profile view | Liked tab of others hidden when private; empty tab → empty state | T1 |
| 15 | Edit profile | Owner | Settings → display name, bio, avatar hue → save | `PATCH /api/me/profile` | Settings view | Identity fields in PATCH → 400 (strict schema); empty PATCH 400 | T1 |
| 16 | Sounds list | Anyone | Sidebar/nav "Sounds" → ranked by usage count | `GET /api/sounds` | Sounds view | Cursor walk to exhaustion | T1 |
| 17 | Sound detail | Anyone | Open sound → usage count, 14-day usage graph ★, videos using it | `GET /api/sounds/:id` | Sound view | Unknown id 404 | T1 |
| 18 | Search | Anyone | Type ≥2 chars → tabs Users / Videos / Hashtags with counts | `GET /api/search?q=&type=` | Search view | `q=".*"` escaped → no match-all; <2 chars → 400; >100 chars clamped | T1 |
| 19 | Notifications | User | Bell badge → list (like/comment/follow/share/mention/duet), mark one/all read, deep-link to video/profile | `GET /api/notifications`, `POST /api/notifications/read` | Panel | Logged out → auth modal; unread count in badge | T1 |
| 20 | Settings | User | Profile, privacy toggles (private account, allow comments/duet), notification toggles | `GET/PATCH /api/me/settings` | Settings view | Unknown keys 400 | T1 |
| 21 | Delete own video | Owner | Video menu → Delete → removed from feed/profile/grids | `DELETE /api/videos/:id` | Video card menu | Non-owner → 404 (ownership hiding) | T1 |
| 22 | Suggested creators | Anyone | Sidebar shows creators ranked by followers, follow inline | `GET /api/suggestions` | Sidebar | Already-followed excluded for logged-in user | T1 |
| 23 | Trending hashtags | Anyone | Sidebar hashtag list → click runs hashtag search | `GET /api/search?type=hashtags`, `GET /api/discover` | Sidebar | — | T2 |
| 24 | LIVE (simulated) | Anyone | LIVE tab → grid of live creators with viewer counts; open room → simulated player + auto chat stream | `GET /api/live` | Live view | No one live → empty state (seed guarantees some) | T1 |
| 25 | Video detail | Anyone | Click thumbnail → full-screen player view of single video | `GET /api/videos/:id` + feed card | Video view | Private video of other → 404 | T1 |

## Secondary / depth

| # | Feature | Actor | Workflow steps | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------------|------------|------------|------------|------|
| 26 | Followers / Following lists | Anyone | Profile counts clickable → paginated member lists with follow buttons | `GET /api/users/:username/followers|following` | Modal lists | Private account: following list hidden to non-owners | T2 |
| 27 | Hashtag page | Anyone | Click hashtag in caption/sidebar → videos with that tag | `GET /api/search?type=videos&q=tag` | Search view preset | Tag with no videos → empty state | T2 |
| 28 | Mention notifications | System | Comment containing `@username` → mentioned user notified | comment service | Notifications | Self-mention no notification | T2 |
| 29 | Duet / Stitch (simulated) ★ | User | From video menu "Duet this" → upload modal prefilled split-screen → published duet shows both gradients side by side | `POST /api/videos {isDuet, duetWithId}` | Split-screen card | Source deleted/private → 400 on create | T2 |
| 30 | Watch history + resume markers ★ | User | Watching records progress; History view lists watched with progress bars; feed card shows resume bar and "Resume at 0:12" | `POST /api/videos/:id/view`, `GET /api/me/history`, `DELETE /api/me/history` | History view, card badge | Logged out → history not recorded | T2 |
| 31 | Creator analytics dashboard ★ | Creator | "Creator Studio" → totals (views/likes/shares/followers), 14-day views chart, per-video table sorted by views | `GET /api/me/analytics` | Analytics view | New creator with 0 videos → zero-state chart | T2 |
| 32 | "Why this video?" explainer ★ | Viewer | Toggle on card → server-computed reasons (liked similar hashtag, follows creator, trending sound, high completion) | feed/video DTO `reasons[]`, `score` | Card panel | Logged out → generic popularity reasons | T3 |
| 33 | Sound usage graph ★ | Anyone | Sound page renders 14-day usage bars from server series | `GET /api/sounds/:id` → `usageSeries` | Sound view | Deterministic series from sound id hash | T3 |
| 34 | Keyboard shortcuts ★ | Viewer | `j/k`/arrows navigate, `m` mute, `l` like, `s` save, `c` comments, `/` search, `?` help, `Esc` close | Client only | Feed + help modal | Ignored while typing in inputs | T3 |
| 35 | Mute / volume simulation | Viewer | Speaker toggle on card + `m` key; global mute state | Client only | Card control | — | T3 |
| 36 | Fullscreen player | Viewer | `f` key / button → card fills viewport | Client only | Card | Unsupported browser → graceful no-op | T3 |
| 37 | Toasts + optimistic updates | User | Like/save/follow/share update instantly, reconcile with server response; failures toast + rollback | API client | Toast stack | Network failure → rollback + error toast | T3 |
| 38 | Skeleton loading | Viewer | Feed/profile/search show geometry-matching skeletons | Client only | All views | — | T3 |
| 39 | Empty / error states | Viewer | Every list has icon + copy + CTA; panel errors have Retry | Client only | All views | — | T3 |
| 40 | Responsive layout | Viewer | ≥1024 full sidebar; 768–1023 icon rail; <768 bottom bar + single pane | CSS tokens | App shell | No horizontal scroll at 375px | T2 |
| 41 | Health check | Ops | `GET /api/health` → `{ok:true}` when DB reachable | `GET /api/health` | — | DB down → 503 envelope | T1 |

## Platform / safety

| # | Feature | Actor | Workflow steps | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------------|------------|------------|------------|------|
| 42 | Central error envelope | System | All failures `{ok:false,error:{code,message,details?}}`; success `{ok:true,data,meta?}` | `lib/errors.ts` | Toasts/inline | No stack/DB leakage; 11000→409, CastError→400 | T0 |
| 43 | Cursor pagination (clamped) | System | `limit` clamped 1–100 server-side; opaque base64 cursors; limit+1 probe | `lib/pagination.ts` | Feed/lists | Tampered cursor → 400 | T0 |
| 44 | Search safety | System | `escapeRegex`, trim, max 100 chars, min 2, limit ≤50 | `lib/search.ts` | Search | Regex metachars treated literally | T0 |
| 45 | Ownership-hiding 404s | System | Non-owner delete/edit of private or foreign resources → 404 not 403 | Services | — | Visible-but-forbidden (e.g. comments disabled) → 403 | T0 |
| 46 | Idempotent seed | Ops | `npm run seed` twice = no-op via `seedKey` upserts; DB-name guard | `scripts/seed.ts` | CLI counts table | Wrong DB name → refuse | T0 |
| 47 | Event seam | System | Mutations `publish({type, entity, version, occurredAt, clientMutationId})` — logged no-op today, SSE later | `lib/events.ts` | — | — | T2 |
| 48 | Unit tests | Dev | Zod schemas, cursor round-trip/tamper, escapeRegex, ranking, reasons, DTO leakage | `tests/*.test.ts` | `npm test` | No DB/network | T0 |
| 49 | HTTP smoke matrix | Dev | Cookie-jar fetch asserting every workflow + failure path + leakage | `scripts/smoke.mjs` | `npm run smoke` | Non-zero exit on first failure | T0 |

★ = creative enhancement beyond the reference product (see README "Creative enhancements").
