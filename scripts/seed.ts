import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../src/lib/db";
import {
  Comment,
  Follow,
  Like,
  Notification,
  Save,
  Sound,
  User,
  Video,
  Watch,
} from "../src/lib/models";
import { engagementScore } from "../src/lib/domain/ranking";
import { extractHashtags } from "../src/lib/domain/schemas";

/** Deterministic PRNG (mulberry32). */
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);
const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;

const DEMO_PASSWORD = "Demo1234!";

type Creator = { username: string; displayName: string; bio: string; hue: number; followers: number; private?: boolean };

const CREATORS: Creator[] = [
  { username: "nova.moves", displayName: "Nova Rivers", bio: "Dance breaks & morning light. New moves every day.", hue: 340, followers: 284000 },
  { username: "kai.cooks", displayName: "Kai Tanaka", bio: "15-minute recipes, zero fuss. Cookbook out now.", hue: 28, followers: 512000 },
  { username: "luna.lens", displayName: "Luna Park", bio: "Film photography diaries from Seoul to Lisbon.", hue: 265, followers: 189000 },
  { username: "marcus.builds", displayName: "Marcus Webb", bio: "Tiny house builds and workshop chaos.", hue: 150, followers: 96700 },
  { username: "sofia.sings", displayName: "Sofia Marino", bio: "Harmonies in stairwells and kitchens.", hue: 315, followers: 431000 },
  { username: "dev.codes", displayName: "Dev Okafor", bio: "60-second coding tricks. Ship it.", hue: 210, followers: 328000 },
  { username: "mia.makes", displayName: "Mia Chen", bio: "Paper crafts, clay, and very patient cats.", hue: 45, followers: 76400 },
  { username: "leo.loops", displayName: "Leo Fischer", bio: "Looping beats from household objects.", hue: 190, followers: 145000 },
  { username: "aria.art", displayName: "Aria Novak", bio: "Painting strangers in 60 seconds.", hue: 285, followers: 203000 },
  { username: "sam.skates", displayName: "Sam Ortiz", bio: "Skate progress, day by day. Fall count: many.", hue: 95, followers: 58900 },
  { username: "ivy.reads", displayName: "Ivy Laurent", bio: "Books that rearrange your brain.", hue: 170, followers: 112000 },
  { username: "noah.nature", displayName: "Noah Berg", bio: "Macro worlds hiding in plain sight.", hue: 130, followers: 87600 },
  { username: "zoe.zumba", displayName: "Zoe Adeyemi", bio: "5-minute energy resets. Join in!", hue: 355, followers: 264000 },
  { username: "eli.eats", displayName: "Eli Navarro", bio: "Street food maps, city by city.", hue: 15, followers: 398000 },
  { username: "ruby.runs", displayName: "Ruby Kim", bio: "Sunrise runs and route stories.", hue: 230, followers: 67100 },
  { username: "omar.origami", displayName: "Omar Haddad", bio: "One sheet of paper, endless creatures.", hue: 60, followers: 93400 },
  { username: "tara.tunes", displayName: "Tara Singh", bio: "Piano covers of songs you forgot you loved.", hue: 300, followers: 176000 },
  { username: "finn.films", displayName: "Finn Doyle", bio: "One-take wonders. No cuts, no excuses.", hue: 200, followers: 221000, private: true },
];

const SOUNDS = [
  { title: "Midnight Drive (sped up)", artist: "Neon Coast", durationSec: 32, hue: 265 },
  { title: "Kitchen Percussion Loop", artist: "Leo Fischer", durationSec: 18, hue: 28 },
  { title: "Golden Hour Piano", artist: "Tara Singh", durationSec: 45, hue: 45 },
  { title: "Stairwell Harmonies", artist: "Sofia Marino", durationSec: 28, hue: 315 },
  { title: "Paper & Glue Ambience", artist: "Mia Chen", durationSec: 22, hue: 150 },
  { title: "City Rain Lofi", artist: "Mono Garden", durationSec: 60, hue: 210 },
  { title: "Sunrise Sprint Beat", artist: "Pulse Originals", durationSec: 25, hue: 355 },
  { title: "Macro World Drone", artist: "Noah Berg", durationSec: 40, hue: 130 },
  { title: "One-Take Wonder Theme", artist: "Finn Doyle", durationSec: 35, hue: 200 },
  { title: "Origami Waltz", artist: "Omar Haddad", durationSec: 30, hue: 60 },
];

const CAPTIONS: Array<{ caption: string; pattern: string; glyph: string }> = [
  { caption: "POV: the 6am light hits exactly right #goldenhour #photography", pattern: "waves", glyph: "☀" },
  { caption: "15-minute miso noodles that taste like a hug #easyrecipes #cooking", pattern: "pulse", glyph: "🍜" },
  { caption: "Day 47 of learning this transition — finally clean #dance #transition", pattern: "diagonal", glyph: "✦" },
  { caption: "Built a bookshelf from one sheet of plywood #woodwork #diy", pattern: "grid", glyph: "▲" },
  { caption: "Harmonizing with the stairwell echo again #singing #harmony", pattern: "rings", glyph: "♪" },
  { caption: "This CSS trick saves me hours every week #coding #webdev", pattern: "grid", glyph: "</>" },
  { caption: "Paper crane, but make it a dragon #origami #papercraft", pattern: "waves", glyph: "✿" },
  { caption: "Turning a spoon and a mug into a full beat #beatmaking #loops", pattern: "pulse", glyph: "♫" },
  { caption: "Painting a stranger in 60 seconds — she cried happy tears #art #portrait", pattern: "rings", glyph: "♥" },
  { caption: "Landed the kickflip on try 112. Progress is progress #skateboarding", pattern: "diagonal", glyph: "☾" },
  { caption: "The book that rewired how I think about attention #books #reading", pattern: "waves", glyph: "❦" },
  { caption: "A whole universe lives on this leaf #macro #nature", pattern: "rings", glyph: "✦" },
  { caption: "5-minute energy reset — day 12 crew, check in! #fitness #morningroutine", pattern: "pulse", glyph: "▲" },
  { caption: "Rating street tacos until I find a perfect 10 #streetfood #foodie", pattern: "diagonal", glyph: "♥" },
  { caption: "Sunrise route along the river — 6:12am, nobody else awake #running", pattern: "waves", glyph: "☀" },
  { caption: "One sheet, one fold at a time: the fox #origami #tutorial", pattern: "grid", glyph: "✿" },
  { caption: "Piano cover of that song from 2009 you forgot #piano #covers", pattern: "rings", glyph: "♪" },
  { caption: "One take, no cuts: the whole market in 45 seconds #onetake #filmmaking", pattern: "diagonal", glyph: "✦" },
  { caption: "Rating my followers' desk setups — the cable management!! #desksetup", pattern: "grid", glyph: "▲" },
  { caption: "What 30 days of 10-minute practice actually looks like #progress #practice", pattern: "pulse", glyph: "☾" },
  { caption: "The sourdough starter finally behaved #baking #sourdough", pattern: "waves", glyph: "♥" },
  { caption: "Sunset timelapse from the rooftop garden #timelapse #sunset", pattern: "rings", glyph: "☀" },
  { caption: "Debugging live: the bug was in MY code the whole time #coding #devlife", pattern: "grid", glyph: "</>" },
  { caption: "Clay pot, but it wobbles on purpose #pottery #handmade", pattern: "pulse", glyph: "✿" },
  { caption: "Skate park etiquette nobody teaches you #skateboarding #tips", pattern: "diagonal", glyph: "▲" },
  { caption: "Three books for people who 'don't have time to read' #books #booktok", pattern: "waves", glyph: "❦" },
  { caption: "Dew drops at 100x magnification are alien #macro #science", pattern: "rings", glyph: "✦" },
  { caption: "Kitchen dance party while the pasta boils #dance #cooking", pattern: "pulse", glyph: "♪" },
  { caption: "The perfect breakfast sandwich, ranked #foodie #breakfast", pattern: "diagonal", glyph: "♥" },
  { caption: "Trail run above the clouds — worth the 4am alarm #running #trailrunning", pattern: "waves", glyph: "☀" },
  { caption: "Folding a jumping frog that actually jumps #origami #kidsactivities", pattern: "grid", glyph: "✿" },
  { caption: "Sight-reading a film score cold #piano #sightreading", pattern: "rings", glyph: "♫" },
  { caption: "One-take coffee shop rush hour #onetake #filmmaking", pattern: "diagonal", glyph: "✦" },
  { caption: "Morning light through the studio window #photography #goldenhour", pattern: "waves", glyph: "☀" },
  { caption: "Crispy rice hack that broke my group chat #easyrecipes #cooking", pattern: "pulse", glyph: "🍜" },
  { caption: "New choreography to the trending sound — your turn #dance #fyp", pattern: "diagonal", glyph: "✦" },
  { caption: "Tiny house loft ladder: the fold-out trick #woodwork #tinyhouse", pattern: "grid", glyph: "▲" },
  { caption: "Duetting my own harmonies from last week #singing #duet", pattern: "rings", glyph: "♪" },
  { caption: "Keyboard shortcuts I actually use every day #coding #productivity", pattern: "grid", glyph: "</>" },
  { caption: "Watercolor galaxy in a teacup #art #watercolor", pattern: "pulse", glyph: "☾" },
  { caption: "First ollie over a cone — the crowd went mild #skateboarding", pattern: "diagonal", glyph: "▲" },
  { caption: "Annotating my favorite chapter ever #books #reading", pattern: "waves", glyph: "❦" },
  { caption: "Moss forest floor, up close #macro #naturephotography", pattern: "rings", glyph: "✦" },
  { caption: "Stretch routine for desk workers — 4 minutes #fitness #stretching", pattern: "pulse", glyph: "♥" },
  { caption: "Night market noodles, stall number 7 #streetfood #noodles", pattern: "diagonal", glyph: "🍜" },
  { caption: "Tempo run Tuesday: chasing a new 5k PB #running", pattern: "waves", glyph: "☀" },
];

const COMMENT_BODIES = [
  "The colors in this are unreal, instant save.",
  "Watched this three times already. The loop is perfect.",
  "How is this not at a million views yet?",
  "That transition at the halfway point!!",
  "Showing this to everyone I know.",
  "The algorithm finally did something right.",
  "Instant follow. More of this please.",
  "I keep coming back to this one.",
  "The ending caught me completely off guard.",
  "This deserves way more love.",
  "Saving for when I need motivation.",
  "The sound choice is perfect here.",
  "Tutorial please!! I need to learn this.",
  "This popped up at exactly the right moment.",
  "Genuinely the best thing on my feed today.",
];

type Upsertable = {
  updateOne: (
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => Promise<unknown>;
};

async function upsertBySeedKey(model: Upsertable, seedKey: string, doc: Record<string, unknown>) {
  await model.updateOne({ seedKey }, { $setOnInsert: doc }, { upsert: true });
}

async function main() {
  const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/tiktok_ref";
  const dbName = new URL(uri).pathname.replace("/", "");
  if (!dbName.endsWith("_ref") || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to seed unexpected database: ${dbName}`);
  }
  await connectDB();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const now = Date.now();

  // Users
  const userIds = new Map<string, mongoose.Types.ObjectId>();
  for (const c of CREATORS) {
    const seedKey = `user:${c.username}`;
    await upsertBySeedKey(User as never, seedKey, {
      seedKey,
      username: c.username,
      email: `${c.username.split(".")[0]}@example.test`,
      password: passwordHash,
      displayName: c.displayName,
      bio: c.bio,
      avatarHue: c.hue,
      isPrivate: Boolean(c.private),
      followerCount: c.followers,
      followingCount: int(40, 400),
      likeCount: c.followers * int(6, 14),
    });
  }
  const users = await User.find({ seedKey: { $exists: true } }).select("_id username").lean();
  for (const u of users) userIds.set(u.username, u._id as mongoose.Types.ObjectId);

  // Sounds
  const soundIds: mongoose.Types.ObjectId[] = [];
  for (let i = 0; i < SOUNDS.length; i++) {
    const s = SOUNDS[i];
    const seedKey = `sound:${i}`;
    await upsertBySeedKey(Sound as never, seedKey, { seedKey, ...s, usageCount: 0 });
  }
  const sounds = await Sound.find({ seedKey: { $exists: true } }).sort({ seedKey: 1 }).lean();
  for (const s of sounds) soundIds.push(s._id as mongoose.Types.ObjectId);

  // Videos (46) + 3 duets + 4 live
  const videoIds: mongoose.Types.ObjectId[] = [];
  const videoDocs: Array<Record<string, unknown>> = [];
  for (let i = 0; i < CAPTIONS.length; i++) {
    const c = CAPTIONS[i];
    const creator = CREATORS[i % CREATORS.length];
    const authorId = userIds.get(creator.username)!;
    const soundId = soundIds[i % soundIds.length];
    const views = int(800, 2_400_000);
    const likes = Math.round(views * (0.04 + rand() * 0.14));
    const comments = Math.round(likes * (0.02 + rand() * 0.08));
    const shares = Math.round(likes * (0.01 + rand() * 0.05));
    const saves = Math.round(likes * (0.02 + rand() * 0.09));
    const createdAt = new Date(now - int(1, 60) * 86_400_000 - int(0, 86_399) * 1000);
    const doc = {
      seedKey: `video:${i}`,
      authorId,
      caption: c.caption,
      hashtags: extractHashtags(c.caption),
      soundId,
      durationSec: int(8, 58),
      hueA: creator.hue,
      hueB: (creator.hue + int(90, 220)) % 360,
      pattern: c.pattern,
      glyph: c.glyph,
      isDuet: false,
      duetWithId: null,
      isLive: false,
      liveViewers: 0,
      viewCount: views,
      likeCount: likes,
      commentCount: comments,
      shareCount: shares,
      saveCount: saves,
      engagementScore: 0,
      createdAt,
    };
    doc.engagementScore = engagementScore(
      {
        id: "",
        authorId: String(authorId),
        hashtags: doc.hashtags,
        soundId: String(soundId),
        viewCount: views,
        likeCount: likes,
        commentCount: comments,
        shareCount: shares,
        saveCount: saves,
        createdAt,
      },
      new Date(),
    );
    videoDocs.push(doc);
    await upsertBySeedKey(Video as never, doc.seedKey as string, doc);
  }
  const seededVideos = await Video.find({ seedKey: { $exists: true } }).select("_id seedKey").lean();
  const videoBySeed = new Map(seededVideos.map((v) => [v.seedKey as string, v._id as mongoose.Types.ObjectId]));
  for (const d of videoDocs) videoIds.push(videoBySeed.get(d.seedKey as string)!);

  // Duets (3): creators dueting earlier videos
  const duetSpecs = [
    { idx: 0, source: 2, creator: 4 },
    { idx: 1, source: 5, creator: 7 },
    { idx: 2, source: 13, creator: 1 },
  ];
  for (const d of duetSpecs) {
    const creator = CREATORS[d.creator];
    const sourceId = videoBySeed.get(`video:${d.source}`)!;
    const seedKey = `video:duet:${d.idx}`;
    await upsertBySeedKey(Video as never, seedKey, {
      seedKey,
      authorId: userIds.get(creator.username)!,
      caption: `Duetting this masterpiece #duet ${CAPTIONS[d.source].caption.slice(0, 60)}`,
      hashtags: ["duet"],
      soundId: soundIds[d.idx % soundIds.length],
      durationSec: 20,
      hueA: creator.hue,
      hueB: (creator.hue + 140) % 360,
      pattern: "pulse",
      glyph: "✦",
      isDuet: true,
      duetWithId: sourceId,
      isLive: false,
      liveViewers: 0,
      viewCount: int(5000, 90000),
      likeCount: int(400, 9000),
      commentCount: int(10, 300),
      shareCount: int(5, 400),
      saveCount: int(20, 800),
      engagementScore: 12.5,
      createdAt: new Date(now - int(1, 5) * 86_400_000),
    });
  }

  // Stitches (2): creators continuing earlier videos sequentially
  const stitchSpecs = [
    { idx: 0, source: 0, creator: 1, start: 2, end: 9 },
    { idx: 1, source: 7, creator: 4, start: 0, end: 6 },
  ];
  for (const s of stitchSpecs) {
    const creator = CREATORS[s.creator];
    const sourceId = videoBySeed.get(`video:${s.source}`)!;
    const seedKey = `video:stitch:${s.idx}`;
    await upsertBySeedKey(Video as never, seedKey, {
      seedKey,
      authorId: userIds.get(creator.username)!,
      caption: `Continuing this story — my turn #stitch ${CAPTIONS[s.source].caption.slice(0, 50)}`,
      hashtags: ["stitch"],
      soundId: soundIds[s.idx % soundIds.length],
      durationSec: 18,
      hueA: creator.hue,
      hueB: (creator.hue + 120) % 360,
      pattern: "waves",
      glyph: "✦",
      isDuet: false,
      duetWithId: null,
      isStitch: true,
      stitchWithId: sourceId,
      stitchStartSec: s.start,
      stitchEndSec: s.end,
      isLive: false,
      liveViewers: 0,
      viewCount: int(8000, 120000),
      likeCount: int(600, 12000),
      commentCount: int(15, 400),
      shareCount: int(8, 500),
      saveCount: int(30, 900),
      engagementScore: 11.5,
      createdAt: new Date(now - int(1, 4) * 86_400_000),
    });
  }

  // Live rooms (4)
  const liveCreators = [0, 4, 12, 13];
  for (let i = 0; i < liveCreators.length; i++) {
    const creator = CREATORS[liveCreators[i]];
    const seedKey = `video:live:${i}`;
    await upsertBySeedKey(Video as never, seedKey, {
      seedKey,
      authorId: userIds.get(creator.username)!,
      caption: i === 0 ? "Morning dance party — requests open!" : i === 1 ? "Stairwell sessions, live requests" : i === 2 ? "Energy reset live — join in!" : "Street food night market walk",
      hashtags: ["live"],
      soundId: soundIds[i % soundIds.length],
      durationSec: 3600,
      hueA: creator.hue,
      hueB: (creator.hue + 160) % 360,
      pattern: "pulse",
      glyph: "LIVE",
      isDuet: false,
      duetWithId: null,
      isLive: true,
      liveViewers: int(1200, 48000),
      viewCount: int(20000, 300000),
      likeCount: int(1000, 40000),
      commentCount: int(100, 5000),
      shareCount: int(50, 2000),
      saveCount: 0,
      engagementScore: 20,
      createdAt: new Date(now - 3600_000),
    });
  }

  // Sound usage counts from actual videos
  const usage = await Video.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
    { $group: { _id: "$soundId", count: { $sum: 1 } } },
  ]);
  for (const u of usage) {
    await Sound.updateOne({ _id: u._id }, { $set: { usageCount: u.count * int(37, 420) } });
  }

  // Follows: nova follows a few; everyone follows 2-5 others (deterministic)
  for (let i = 0; i < CREATORS.length; i++) {
    const follower = userIds.get(CREATORS[i].username)!;
    const targets = new Set<number>();
    while (targets.size < 4) targets.add(int(0, CREATORS.length - 1));
    for (const t of targets) {
      if (t === i) continue;
      await Follow.updateOne(
        { followerId: follower, followeeId: userIds.get(CREATORS[t].username)! },
        { $setOnInsert: { followerId: follower, followeeId: userIds.get(CREATORS[t].username)! } },
        { upsert: true },
      );
    }
  }

  // Likes + saves + watch history for nova (demo viewer)
  const nova = userIds.get("nova.moves")!;
  for (let i = 0; i < 18; i++) {
    const vid = videoIds[i % videoIds.length];
    await Like.updateOne({ userId: nova, videoId: vid }, { $setOnInsert: { userId: nova, videoId: vid } }, { upsert: true });
  }
  for (let i = 3; i < 12; i++) {
    const vid = videoIds[i % videoIds.length];
    await Save.updateOne({ userId: nova, videoId: vid }, { $setOnInsert: { userId: nova, videoId: vid } }, { upsert: true });
  }
  for (let i = 0; i < 10; i++) {
    const vid = videoIds[(i * 4) % videoIds.length];
    await Watch.updateOne(
      { userId: nova, videoId: vid },
      { $setOnInsert: { userId: nova, videoId: vid, progressSec: int(3, 40), completed: i % 3 === 0 } },
      { upsert: true },
    );
  }

  // Comments: 3-5 per video on the first 30 videos, some replies, one mention
  let commentSeq = 0;
  for (let vi = 0; vi < Math.min(30, videoIds.length); vi++) {
    const vid = videoIds[vi];
    const n = int(3, 5);
    for (let ci = 0; ci < n; ci++) {
      const author = CREATORS[int(0, CREATORS.length - 1)];
      const seedKey = `comment:${commentSeq++}`;
      const body =
        vi === 0 && ci === 0
          ? "This is the one. @kai.cooks you have to see this technique!"
          : pick(COMMENT_BODIES);
      await upsertBySeedKey(Comment as never, seedKey, {
        seedKey,
        videoId: vid,
        authorId: userIds.get(author.username)!,
        parentId: null,
        body,
        likeCount: int(0, 900),
        createdAt: new Date(now - int(1, 40) * 86_400_000),
      });
      if (ci === 0) {
        const replyKey = `comment:${commentSeq++}`;
        const replier = CREATORS[int(0, CREATORS.length - 1)];
        const parent = await Comment.findOne({ seedKey }).select("_id").lean();
        if (parent) {
          await upsertBySeedKey(Comment as never, replyKey, {
            seedKey: replyKey,
            videoId: vid,
            authorId: userIds.get(replier.username)!,
            parentId: parent._id,
            body: "Came here from the For You page and stayed for the comments.",
            likeCount: int(0, 120),
            createdAt: new Date(now - int(1, 20) * 86_400_000),
          });
        }
      }
    }
  }

  // Pin the first seeded comment on video 0 (creator-curated demo)
  const firstComment = await Comment.findOne({ seedKey: "comment:0" }).select("_id videoId").lean();
  if (firstComment) {
    await Comment.updateOne({ _id: firstComment._id }, { $set: { isPinned: true, status: "visible" } });
  }

  // Notifications for nova (like/comment/follow/mention/duet)
  const notifSpecs = [
    { type: "like", actor: "kai.cooks", video: 0, message: "Kai Tanaka liked your video." },
    { type: "comment", actor: "sofia.sings", video: 1, message: "Sofia Marino commented: “Instant save.”" },
    { type: "follow", actor: "leo.loops", video: null, message: "Leo Fischer followed you." },
    { type: "mention", actor: "mia.makes", video: 2, message: "Mia Chen mentioned you." },
    { type: "duet", actor: "aria.art", video: 3, message: "Aria Novak dueted your video." },
    { type: "stitch", actor: "kai.cooks", video: 0, message: "Kai Tanaka stitched your video." },
    { type: "share", actor: "sam.skates", video: 4, message: "Sam Ortiz shared your video." },
  ];
  for (let i = 0; i < notifSpecs.length; i++) {
    const s = notifSpecs[i];
    const seedKey = `notif:nova:${i}`;
    await upsertBySeedKey(Notification as never, seedKey, {
      seedKey,
      userId: nova,
      actorId: userIds.get(s.actor)!,
      type: s.type,
      videoId: s.video === null ? null : videoIds[s.video],
      commentId: null,
      message: s.message,
      isRead: i >= 4,
      createdAt: new Date(now - int(1, 30) * 3600_000),
    });
  }

  // Counts table
  const [u, snd, v, c, f, l, sv, n, w] = await Promise.all([
    User.countDocuments({ seedKey: { $exists: true } }),
    Sound.countDocuments({ seedKey: { $exists: true } }),
    Video.countDocuments({ seedKey: { $exists: true } }),
    Comment.countDocuments({ seedKey: { $exists: true } }),
    Follow.countDocuments({}),
    Like.countDocuments({}),
    Save.countDocuments({}),
    Notification.countDocuments({ seedKey: { $exists: true } }),
    Watch.countDocuments({}),
  ]);
  console.log("Pulse seed complete (idempotent):");
  console.log(`  users:         ${u}`);
  console.log(`  sounds:        ${snd}`);
  console.log(`  videos:        ${v} (incl. duets + live)`);
  console.log(`  comments:      ${c}`);
  console.log(`  follows:       ${f}`);
  console.log(`  likes:         ${l}`);
  console.log(`  saves:         ${sv}`);
  console.log(`  notifications: ${n}`);
  console.log(`  watch history: ${w}`);
  console.log(`Demo login: nova@example.test / ${DEMO_PASSWORD} (also kai@example.test)`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
