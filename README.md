# Pulse — TikTok-inspired reference clone

**Pulse** is an independent reference implementation inspired by TikTok, built for learning. It is not affiliated with or endorsed by TikTok. All people, videos, sounds, and metrics are fictional and simulated — no real video files exist; every "video" is an animated gradient card with a simulated playback clock, clearly labeled in the UI.

Stack: Next.js 16 (App Router) + React 19 + TypeScript strict + Tailwind CSS 4 + MongoDB/Mongoose 9 + Zod 4 + bcryptjs + jose JWT httpOnly-cookie auth. Port **4006**, database `tiktok_ref`.

## Features

Grouped by area; ★ marks creative enhancements beyond the reference product. Full contract list: [`docs/FEATURE_MATRIX.md`](docs/FEATURE_MATRIX.md) (49 rows).

### Core feed & playback
- For You feed ranked server-side by viewer-adjusted engagement score, cursor pagination (opaque base64, tamper → 400)
- Following feed (logged-out → login prompt; follows nobody → empty state with suggestions)
- Simulated playback: gradient animation + progress clock, click play/pause, loops at duration, off-screen videos pause, `prefers-reduced-motion` respected
- ★ "Why this video?" explainer — server-computed reasons per card (follows creator, liked similar hashtag, trending sound, high completion)
- ★ Watch history with resume markers — progress recorded via `POST /api/videos/:id/view`, History view with progress bars, resume badge on feed cards
- Keyboard shortcuts ★ (`j/k`/arrows, `m` mute, `l` like, `s` save, `c` comments, `/` search, `?` help, `Esc` close), mute toggle, fullscreen player

### Engagement
- Like/unlike, save/unsave, share (count +1, author notified) — optimistic UI with rollback toasts
- Comments: threaded replies, comment likes, delete own (or as video owner), @mention notifications, comments-off → 403
- Follow/unfollow with live counts; self-follow → 400; suggested creators sidebar

### Creation
- Simulated upload: pick gradient pattern/hues/glyph, duration, sound, caption with auto-extracted hashtags
- ★ Duets — split-screen simulated card referencing a source video; source must allow duets and be public
- Delete own video (non-owner → 404 ownership hiding), cascade cleanup of likes/saves/comments/watches/notifications

### Discovery
- Search with Users / Videos / Hashtags tabs (regex-escaped, min 2 chars, clamped; `q=".*"` matches nothing)
- Sounds list ranked by usage + sound detail page with ★ 14-day usage graph and videos using the sound
- Trending hashtags sidebar, LIVE tab with simulated rooms and viewer counts

### Profiles & accounts
- Public profiles with follower/following counts, Videos grid, clickable follower/following lists (paginated)
- Private accounts: videos and following list hidden from non-owners (404)
- Edit profile (display name, bio, avatar hue) — strict PATCH schema rejects identity/locked fields
- Settings: private account, allow comments, allow duets, notification toggles (likes/comments/follows)
- Liked / Saved collections, watch history (clearable)

### Notifications & inbox
- Like/comment/follow/share/mention/duet notifications with unread badge, mark one/all read, deep links

### ★ Creative enhancements
1. **"Why this video?" explainer** — every feed DTO carries server-computed `reasons[]` so the ranking is transparent instead of a black box.
2. **Watch history + resume markers** — progress is recorded per user; the feed shows a resume bar and the History view lists watched videos with progress.
3. **Creator analytics dashboard** — totals (views/likes/comments/shares/followers), a 14-day views series, top videos, and top hashtags for your own content.
4. **Sound usage graph** — each sound page renders a deterministic 14-day usage series derived from the sound id.
5. **Simulated duets** — split-screen gradient cards that reference a source video, with permission checks (private / duets-off → 400) and owner notification.
6. **Keyboard-first feed** — full shortcut set with an in-app help modal; ignored while typing in inputs.

## Scalability notes

- **Modular monolith**: thin routes (`app/api/**`) → domain services (`src/lib/domain/*-service.ts`) → Mongoose models. Routes validate with Zod, call `requireUser()`, and return the `{ok, data, meta}` envelope; services own business rules + authorization.
- **Indexes match queries**: compound cursor indexes (`{authorId, createdAt:-1, _id:-1}`, `{engagementScore:-1, createdAt:-1, _id:-1}`, `{soundId, createdAt:-1, _id:-1}`, `{userId, isRead, createdAt:-1, _id:-1}`, …), unique pair indexes for like/save/follow/comment-like.
- **Cursor pagination everywhere** for feeds/lists with server-clamped limits (1–100) and `limit+1` probes; no deep offsets.
- **Batched hydration**: feed pages fetch authors/sounds/viewer-state in a constant number of `$in` queries (≤5/request), `.lean()` + projections on hot paths, denormalized counters updated atomically with `$inc`.
- **Stateless auth**: jose JWT in an httpOnly cookie; `GET /api/auth/me` returns `{user:null}` with 200 when unauthenticated (client boot check).
- **Event seam**: mutations `publish({type, entity, version, occurredAt, clientMutationId})` via `lib/events.ts` (logged no-op today; SSE/WebSocket gateway drops in later without touching services).
- **Adapter seam**: media creation goes through `lib/adapters/media.ts` (`SimulatedMediaAdapter`); a real upload/storage adapter implements the same interface.
- For production: real object storage + transcoding behind the media adapter, Redis-backed rate limiting on auth/search, Atlas with read replicas, and the event gateway for realtime fan-out.

## Setup

Prerequisites: Node 20+, a local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # adjust if needed; defaults target port 4006 / tiktok_ref
npm run seed                 # idempotent; safe to re-run
npm run dev                  # http://127.0.0.1:4006
# or production:
npm run build && npm run start
```

## Environment

| Variable | Required | Example | Purpose |
|---|---|---|---|
| `PORT` | No (default 4006) | `4006` | Assigned port for this clone |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/tiktok_ref` | Mongo connection string; DB name must end in `_ref` for seeding |
| `JWT_SECRET` | Yes | (≥32 chars) | HS256 signing secret for session cookies |

`.env.example` is committed; the real `.env.local` is git-ignored and never committed.

## Demo accounts

All seeded accounts share the password **`Demo1234!`** (bcrypt-hashed in DB). Suggested first actions:

| Email | Username | Role | Try first |
|---|---|---|---|
| `nova@example.test` | `nova.moves` | Creator (demo viewer: likes, saves, history, notifications seeded) | Open notifications, then Creator Studio analytics |
| `kai@example.test` | `kai.cooks` | Creator | Post a video, check the Following feed as nova |
| `finn@example.test` | `finn.films` | Private account | Visit as nova — videos hidden; log in as finn to see them |

Seeded world (exact counts, verified by running `npm run seed` twice): **18 users, 10 sounds, 53 videos** (46 regular + 3 duets + 4 live), **151 comments**, **67 follows**, **18 likes**, **9 saves**, **6 notifications**, **10 watch-history rows**.

## Checks

The full gate, in order:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run seed   # record counts
npm run seed   # counts identical — idempotence proof
PORT=4006 npm run start &
npm run smoke  # BASE_URL=http://127.0.0.1:4006
```

Unit tests (`tests/unit.test.ts`, `node:test`, no DB/network) cover Zod schemas, cursor round-trip/tamper, limit clamping, regex escaping, ranking/reasons, and DTO leakage (no `passwordHash`/email in serialized users). The smoke matrix (`scripts/smoke.mjs`) is a cookie-jar HTTP suite: auth failures, CRUD, cursor walks, search safety, like/comment/share/follow workflows, ownership-hiding 404s, and leakage assertions — 78 assertions, exits non-zero on first failure.

## API

Envelope: success `{ok:true, data, meta?}`, failure `{ok:false, error:{code, message, details?}}`. Errors: 400 validation · 401 unauthenticated · 403 visible-but-forbidden · 404 not found **or hidden by ownership** · 409 conflict · 503 DB down.

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/api/health` | — | `{ok:true}` when DB reachable |
| POST | `/api/auth/register` | — | Create account, set session cookie (201) |
| POST | `/api/auth/login` | — | Login, set httpOnly cookie |
| POST | `/api/auth/logout` | — | Clear cookie |
| GET | `/api/auth/me` | — | `{user}` or `{user:null}` (always 200) |
| GET | `/api/feed?tab=foryou\|following&cursor=&limit=` | optional | Ranked feed, cursor paginated |
| GET | `/api/videos/:id` | optional | Single video DTO |
| POST | `/api/videos` | required | Create simulated video / duet (201) |
| DELETE | `/api/videos/:id` | owner | Delete + cascade (non-owner → 404) |
| POST | `/api/videos/:id/like` | required | Toggle like |
| POST | `/api/videos/:id/save` | required | Toggle save |
| POST | `/api/videos/:id/share` | required | Increment share count, notify author |
| POST | `/api/videos/:id/view` | required | Record watch progress/completion |
| GET/POST | `/api/videos/:id/comments` | GET optional, POST required | Threaded comments |
| DELETE | `/api/comments/:id` | author/video owner | Delete comment + replies |
| POST | `/api/comments/:id/like` | required | Toggle comment like |
| GET | `/api/users/:username` | optional | Public profile |
| GET | `/api/users/:username/videos` | optional | Creator's videos (cursor) |
| GET | `/api/users/:username/followers\|following` | optional | Paginated relation lists |
| POST | `/api/users/:username/follow` | required | Toggle follow (self → 400) |
| GET | `/api/suggestions` | optional | Suggested creators by followers |
| GET | `/api/sounds?cursor=&limit=` | — | Sounds ranked by usage |
| GET | `/api/sounds/:id` | — | Sound detail + 14-day usage series + videos |
| GET | `/api/search?q=&type=all\|users\|videos\|hashtags` | optional | Escaped, clamped search |
| GET | `/api/discover` | — | Trending hashtags |
| GET | `/api/live` | — | Simulated live rooms |
| GET | `/api/notifications` | required | Inbox + unread count |
| POST | `/api/notifications/read` | required | Mark ids or all read |
| GET/PATCH | `/api/me/profile` | required | Edit display name/bio/avatar hue |
| GET/PATCH | `/api/me/settings` | required | Privacy + notification toggles |
| GET | `/api/me/liked`, `/api/me/saved`, `/api/me/history` | required | Personal collections (cursor) |
| DELETE | `/api/me/history` | required | Clear watch history |
| GET | `/api/me/analytics` | required | Creator totals, 14-day series, top videos/hashtags |

## Simulation boundary

- **Real**: auth (bcrypt + JWT cookie), authorization (ownership hiding, privacy), Zod validation, cursor pagination, counters, comments/mentions/notifications, search safety, ranking math.
- **Simulated** (labeled in the UI with "Simulated" badges): video playback (animated gradient cards, no media files), uploads (gradient parameters stored, no bytes), LIVE rooms (viewer counts + simulated chat stream), sound usage series (deterministic derivation).
- **Seams**: `lib/adapters/media.ts` (`MediaAdapter` interface + `SimulatedMediaAdapter`) for creation; `lib/events.ts#publish` for realtime fan-out. Swapping in real storage/streaming touches only those modules.

## Known limitations

- No real media: playback is a CSS/canvas gradient animation with a client clock; there is no upload of bytes, transcoding, or CDN.
- LIVE is simulated presence only — no audio/video/chat transport; viewer counts are seeded/static.
- The For You feed ranks a bounded candidate window (newest ≤300) in memory after an indexed fetch; at true TikTok scale this becomes a dedicated ranking service.
- `Views.tsx` and `PulseApp.tsx` exceed the preferred component size budget and would be split by sub-feature in a follow-up refactor.
- No rate limiting, email verification, password reset, or OAuth — auth is email/password only.
- Notifications and counts update on action/navigation (no realtime push yet; the `publish()` seam is ready for SSE).
- Sound usage series and creator-analytics daily views are deterministic derivations from seeded aggregates, not an event log.
