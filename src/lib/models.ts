import { models, model, Schema, type InferSchemaType, type Model } from "mongoose";

const oid = { type: Schema.Types.ObjectId, ref: "User" } as const;

const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, lowercase: true, minlength: 2, maxlength: 24 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true, select: false },
    displayName: { type: String, required: true, trim: true, maxlength: 50 },
    bio: { type: String, default: "", trim: true, maxlength: 160 },
    avatarHue: { type: Number, default: 340, min: 0, max: 359 },
    isPrivate: { type: Boolean, default: false },
    allowComments: { type: Boolean, default: true },
    allowDuet: { type: Boolean, default: true },
    allowStitch: { type: Boolean, default: true },
    commentFilterKeywords: { type: [String], default: [] },
    notifyLikes: { type: Boolean, default: true },
    notifyComments: { type: Boolean, default: true },
    notifyFollows: { type: Boolean, default: true },
    followerCount: { type: Number, default: 0, min: 0 },
    followingCount: { type: Number, default: 0, min: 0 },
    likeCount: { type: Number, default: 0, min: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

const soundSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    artist: { type: String, required: true, trim: true, maxlength: 80 },
    durationSec: { type: Number, required: true, min: 1, max: 600 },
    hue: { type: Number, default: 200, min: 0, max: 359 },
    usageCount: { type: Number, default: 0, min: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
soundSchema.index({ usageCount: -1, _id: -1 });

const videoSchema = new Schema(
  {
    authorId: { ...oid, required: true, index: true },
    caption: { type: String, required: true, trim: true, maxlength: 2200 },
    hashtags: { type: [String], default: [] },
    soundId: { type: Schema.Types.ObjectId, ref: "Sound", required: true, index: true },
    durationSec: { type: Number, required: true, min: 3, max: 600 },
    hueA: { type: Number, default: 340, min: 0, max: 359 },
    hueB: { type: Number, default: 200, min: 0, max: 359 },
    pattern: { type: String, enum: ["waves", "grid", "rings", "diagonal", "pulse"], default: "waves" },
    glyph: { type: String, default: "♪", maxlength: 4 },
    isDuet: { type: Boolean, default: false },
    duetWithId: { type: Schema.Types.ObjectId, ref: "Video", default: null },
    isStitch: { type: Boolean, default: false },
    stitchWithId: { type: Schema.Types.ObjectId, ref: "Video", default: null },
    stitchStartSec: { type: Number, default: null, min: 0 },
    stitchEndSec: { type: Number, default: null, min: 0 },
    isLive: { type: Boolean, default: false },
    liveViewers: { type: Number, default: 0, min: 0 },
    viewCount: { type: Number, default: 0, min: 0 },
    likeCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },
    shareCount: { type: Number, default: 0, min: 0 },
    saveCount: { type: Number, default: 0, min: 0 },
    engagementScore: { type: Number, default: 0, index: true },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
videoSchema.index({ authorId: 1, createdAt: -1, _id: -1 });
videoSchema.index({ engagementScore: -1, createdAt: -1, _id: -1 });
videoSchema.index({ soundId: 1, createdAt: -1, _id: -1 });
videoSchema.index({ isLive: 1, liveViewers: -1 });
videoSchema.index({ hashtags: 1, createdAt: -1 });
videoSchema.index({ soundId: 1, engagementScore: -1, createdAt: -1 });
videoSchema.index({ isLive: 1, engagementScore: -1, createdAt: -1 });

const likeSchema = new Schema(
  {
    userId: { ...oid, required: true },
    videoId: { type: Schema.Types.ObjectId, ref: "Video", required: true },
  },
  { timestamps: true, strict: true },
);
likeSchema.index({ userId: 1, videoId: 1 }, { unique: true });
likeSchema.index({ userId: 1, createdAt: -1, _id: -1 });
likeSchema.index({ videoId: 1 });

const saveSchema = new Schema(
  {
    userId: { ...oid, required: true },
    videoId: { type: Schema.Types.ObjectId, ref: "Video", required: true },
  },
  { timestamps: true, strict: true },
);
saveSchema.index({ userId: 1, videoId: 1 }, { unique: true });
saveSchema.index({ userId: 1, createdAt: -1, _id: -1 });

const followSchema = new Schema(
  {
    followerId: { ...oid, required: true },
    followeeId: { ...oid, required: true },
  },
  { timestamps: true, strict: true },
);
followSchema.index({ followerId: 1, followeeId: 1 }, { unique: true });
followSchema.index({ followerId: 1, createdAt: -1, _id: -1 });
followSchema.index({ followeeId: 1, createdAt: -1, _id: -1 });

const commentSchema = new Schema(
  {
    videoId: { type: Schema.Types.ObjectId, ref: "Video", required: true, index: true },
    authorId: { ...oid, required: true },
    parentId: { type: Schema.Types.ObjectId, ref: "Comment", default: null, index: true },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    likeCount: { type: Number, default: 0, min: 0 },
    isPinned: { type: Boolean, default: false, index: true },
    status: { type: String, enum: ["visible", "held"], default: "visible", index: true },
    heldReason: { type: String, default: null, maxlength: 120 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
commentSchema.index({ videoId: 1, parentId: 1, createdAt: 1, _id: 1 });

const commentLikeSchema = new Schema(
  {
    userId: { ...oid, required: true },
    commentId: { type: Schema.Types.ObjectId, ref: "Comment", required: true },
  },
  { timestamps: true, strict: true },
);
commentLikeSchema.index({ userId: 1, commentId: 1 }, { unique: true });

const notificationSchema = new Schema(
  {
    userId: { ...oid, required: true, index: true },
    actorId: { ...oid, required: true },
    type: {
      type: String,
      enum: ["like", "comment", "follow", "share", "mention", "duet", "stitch"],
      required: true,
    },
    videoId: { type: Schema.Types.ObjectId, ref: "Video", default: null },
    commentId: { type: Schema.Types.ObjectId, ref: "Comment", default: null },
    message: { type: String, required: true, trim: true, maxlength: 200 },
    isRead: { type: Boolean, default: false },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ userId: 1, createdAt: -1, _id: -1 });

const watchSchema = new Schema(
  {
    userId: { ...oid, required: true },
    videoId: { type: Schema.Types.ObjectId, ref: "Video", required: true },
    progressSec: { type: Number, default: 0, min: 0 },
    completed: { type: Boolean, default: false },
  },
  { timestamps: true, strict: true },
);
watchSchema.index({ userId: 1, videoId: 1 }, { unique: true });
watchSchema.index({ userId: 1, updatedAt: -1, _id: -1 });

export type UserDoc = InferSchemaType<typeof userSchema>;
export type SoundDoc = InferSchemaType<typeof soundSchema>;
export type VideoDoc = InferSchemaType<typeof videoSchema>;
export type LikeDoc = InferSchemaType<typeof likeSchema>;
export type SaveDoc = InferSchemaType<typeof saveSchema>;
export type FollowDoc = InferSchemaType<typeof followSchema>;
export type CommentDoc = InferSchemaType<typeof commentSchema>;
export type CommentLikeDoc = InferSchemaType<typeof commentLikeSchema>;
export type NotificationDoc = InferSchemaType<typeof notificationSchema>;
export type WatchDoc = InferSchemaType<typeof watchSchema>;

function reg<T>(name: string, schema: Schema): Model<T> {
  // NOTE: do not pass the generic to model<T>() — with T = InferSchemaType<...>
  // Mongoose 9's Model<T> conditional types recurse without bound and tsc OOMs.
  // Infer from the schema instead, then cast to the declared Model<T>.
  return ((models[name] as Model<T> | undefined) ?? model(name, schema)) as Model<T>;
}

export const User = reg<UserDoc>("User", userSchema);
export const Sound = reg<SoundDoc>("Sound", soundSchema);
export const Video = reg<VideoDoc>("Video", videoSchema);
export const Like = reg<LikeDoc>("Like", likeSchema);
export const Save = reg<SaveDoc>("Save", saveSchema);
export const Follow = reg<FollowDoc>("Follow", followSchema);
export const Comment = reg<CommentDoc>("Comment", commentSchema);
export const CommentLike = reg<CommentLikeDoc>("CommentLike", commentLikeSchema);
export const Notification = reg<NotificationDoc>("Notification", notificationSchema);
export const Watch = reg<WatchDoc>("Watch", watchSchema);
