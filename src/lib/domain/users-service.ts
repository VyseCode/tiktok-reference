import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Follow, Notification, User, type FollowDoc, type UserDoc } from "@/lib/models";
import { badRequest, conflict, notFound, unauthorized } from "@/lib/errors";
import { publish } from "@/lib/events";
import { clampLimit, cursorFilter, decodeCursor, nextCursorOf } from "@/lib/pagination";
import { publicUser } from "./serialize";
import type { PublicUser } from "./types";
import { normalizeKeywords, type profilePatchSchema, type settingsPatchSchema } from "./schemas";
import { z } from "zod";

type LeanUser = UserDoc & { _id: unknown };
type LeanFollow = FollowDoc & { _id: unknown };

export async function registerUser(input: {
  username: string;
  email: string;
  password: string;
  displayName: string;
}): Promise<PublicUser> {
  await connectDB();
  const existing = await User.findOne({ $or: [{ email: input.email }, { username: input.username }] })
    .select("_id")
    .lean();
  if (existing) throw conflict("An account with that email or username already exists.");
  const password = await bcrypt.hash(input.password, 12);
  const hue = (input.username.split("").reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360;
  const created = await User.create({
    username: input.username,
    email: input.email,
    password,
    displayName: input.displayName,
    avatarHue: hue,
  });
  publish({ type: "user.registered", entity: { id: String(created._id), username: created.username }, version: 1 });
  return publicUser(created.toObject() as LeanUser);
}

export async function loginUser(email: string, password: string): Promise<{ user: LeanUser }> {
  await connectDB();
  const user = await User.findOne({ email }).select("+password").lean<LeanUser | null>();
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw unauthorized("Invalid email or password.");
  }
  return { user };
}

export async function getUserById(id: string): Promise<LeanUser | null> {
  await connectDB();
  if (!Types.ObjectId.isValid(id)) return null;
  return User.findById(id).lean<LeanUser | null>();
}

export async function getUserByUsername(username: string): Promise<LeanUser | null> {
  await connectDB();
  return User.findOne({ username: username.toLowerCase() }).lean<LeanUser | null>();
}

export async function followingSet(userId: string | null): Promise<Set<string>> {
  if (!userId) return new Set();
  await connectDB();
  const rows = await Follow.find({ followerId: userId }).select("followeeId").lean<LeanFollow[]>();
  return new Set(rows.map((r) => String(r.followeeId)));
}

export async function toggleFollow(
  meId: string,
  targetId: string,
): Promise<{ following: boolean; followerCount: number }> {
  await connectDB();
  if (meId === targetId) throw badRequest("You cannot follow yourself.");
  const target = await User.findById(targetId).select("_id username followerCount").lean();
  if (!target) throw notFound("User not found.");
  const existing = await Follow.findOne({ followerId: meId, followeeId: targetId }).select("_id").lean();
  let following: boolean;
  if (existing) {
    await Follow.deleteOne({ _id: existing._id });
    await User.updateOne({ _id: targetId }, { $inc: { followerCount: -1 } });
    await User.updateOne({ _id: meId }, { $inc: { followingCount: -1 } });
    following = false;
  } else {
    await Follow.create({ followerId: meId, followeeId: targetId });
    await User.updateOne({ _id: targetId }, { $inc: { followerCount: 1 } });
    await User.updateOne({ _id: meId }, { $inc: { followingCount: 1 } });
    following = true;
    const me = await User.findById(meId).select("username displayName").lean();
    const targetPrefs = await User.findById(targetId).select("notifyFollows").lean();
    if (targetPrefs?.notifyFollows !== false) {
      await Notification.create({
        userId: targetId,
        actorId: meId,
        type: "follow",
        message: `${me?.displayName ?? "Someone"} followed you.`,
      });
    }
    publish({ type: "user.followed", entity: { followerId: meId, followeeId: targetId }, version: 1 });
  }
  const updated = await User.findById(targetId).select("followerCount").lean();
  return { following, followerCount: updated?.followerCount ?? 0 };
}

export async function updateProfile(
  meId: string,
  patch: z.infer<typeof profilePatchSchema>,
): Promise<PublicUser> {
  await connectDB();
  const updated = await User.findByIdAndUpdate(meId, { $set: patch }, { new: true }).lean<LeanUser | null>();
  if (!updated) throw notFound("User not found.");
  return publicUser(updated, { selfId: meId });
}

export async function updateSettings(
  meId: string,
  patch: z.infer<typeof settingsPatchSchema>,
): Promise<Record<string, unknown>> {
  await connectDB();
  const toSet: Record<string, unknown> = { ...patch };
  if (patch.commentFilterKeywords !== undefined) {
    toSet.commentFilterKeywords = normalizeKeywords(patch.commentFilterKeywords);
  }
  const updated = await User.findByIdAndUpdate(meId, { $set: toSet }, { new: true })
    .select("isPrivate allowComments allowDuet allowStitch commentFilterKeywords notifyLikes notifyComments notifyFollows")
    .lean();
  if (!updated) throw notFound("User not found.");
  return {
    isPrivate: updated.isPrivate,
    allowComments: updated.allowComments,
    allowDuet: updated.allowDuet,
    allowStitch: updated.allowStitch ?? true,
    commentFilterKeywords: updated.commentFilterKeywords ?? [],
    notifyLikes: updated.notifyLikes,
    notifyComments: updated.notifyComments,
    notifyFollows: updated.notifyFollows,
  };
}

export async function listFollowRelations(
  username: string,
  kind: "followers" | "following",
  viewerId: string | null,
  cursorRaw: string | null,
  limitRaw: string | null,
): Promise<{ users: PublicUser[]; nextCursor: string | null }> {
  await connectDB();
  const owner = await getUserByUsername(username);
  if (!owner) throw notFound("User not found.");
  if (owner.isPrivate && viewerId !== String(owner._id) && kind === "following") {
    throw notFound("User not found.");
  }
  const limit = clampLimit(limitRaw, 20, 50);
  const cursor = decodeCursor(cursorRaw);
  const filter =
    kind === "followers"
      ? { followeeId: owner._id as Types.ObjectId, ...cursorFilter(cursor) }
      : { followerId: owner._id as Types.ObjectId, ...cursorFilter(cursor) };
  const rows = await Follow.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean<LeanFollow[]>();
  const nextCursor = nextCursorOf(rows, limit);
  const page = rows.slice(0, limit);
  const ids = page.map((r) => String(kind === "followers" ? r.followerId : r.followeeId));
  const users = ids.length
    ? await User.find({ _id: { $in: ids } }).lean<LeanUser[]>()
    : [];
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const following = await followingSet(viewerId);
  return {
    users: ids
      .map((id) => byId.get(id))
      .filter((u): u is LeanUser => Boolean(u))
      .map((u) => publicUser(u, { followingIds: following, selfId: viewerId })),
    nextCursor,
  };
}

export async function suggestedCreators(viewerId: string | null, limit = 6): Promise<PublicUser[]> {
  await connectDB();
  const following = await followingSet(viewerId);
  const exclude: string[] = [...following];
  if (viewerId) exclude.push(viewerId);
  const rows = await User.find(exclude.length ? { _id: { $nin: exclude } } : {})
    .sort({ followerCount: -1, _id: 1 })
    .limit(limit)
    .lean<LeanUser[]>();
  return rows.map((u) => publicUser(u, { followingIds: following, selfId: viewerId }));
}
