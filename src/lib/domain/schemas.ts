import { z } from "zod";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id.");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Username must be at least 2 characters.")
  .max(24, "Username must be at most 24 characters.")
  .regex(/^[a-z0-9_.]+$/, "Username may only contain letters, numbers, underscores and dots.");

export const registerSchema = z
  .object({
    username: usernameSchema,
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(120),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password is too long.")
      .regex(/[a-z]/, "Password needs a lowercase letter.")
      .regex(/[A-Z]/, "Password needs an uppercase letter.")
      .regex(/\d/, "Password needs a digit."),
    displayName: z.string().trim().min(1, "Display name is required.").max(50),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password: z.string().min(1, "Password is required.").max(72),
  })
  .strict();

export const createVideoSchema = z
  .object({
    caption: z.string().trim().min(1, "Caption is required.").max(2200),
    soundId: objectId,
    durationSec: z.number().int().min(3).max(600),
    hueA: z.number().int().min(0).max(359),
    hueB: z.number().int().min(0).max(359),
    pattern: z.enum(["waves", "grid", "rings", "diagonal", "pulse"]),
    glyph: z.string().trim().max(4).default("♪"),
    isDuet: z.boolean().default(false),
    duetWithId: objectId.optional(),
    clientMutationId: z.string().max(80).optional(),
  })
  .strict()
  .refine((v) => !v.isDuet || Boolean(v.duetWithId), { message: "Duet needs a source video.", path: ["duetWithId"] });

export const createCommentSchema = z
  .object({
    body: z.string().trim().min(1, "Comment cannot be empty.").max(500),
    parentId: objectId.nullable().optional(),
    clientMutationId: z.string().max(80).optional(),
  })
  .strict();

export const profilePatchSchema = z
  .object({
    displayName: z.string().trim().min(1).max(50).optional(),
    bio: z.string().trim().max(160).optional(),
    avatarHue: z.number().int().min(0).max(359).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const settingsPatchSchema = z
  .object({
    isPrivate: z.boolean().optional(),
    allowComments: z.boolean().optional(),
    allowDuet: z.boolean().optional(),
    notifyLikes: z.boolean().optional(),
    notifyComments: z.boolean().optional(),
    notifyFollows: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const markReadSchema = z
  .object({
    ids: z.array(objectId).max(100).optional(),
    all: z.boolean().optional(),
  })
  .strict()
  .refine((v) => v.all === true || (v.ids && v.ids.length > 0), { message: "Provide ids or all:true." });

export const watchSchema = z
  .object({
    progressSec: z.number().min(0).max(3600),
    completed: z.boolean().default(false),
  })
  .strict();

export const feedQuerySchema = z.object({
  tab: z.enum(["foryou", "following"]).default("foryou"),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().max(200).optional(),
  type: z.enum(["all", "users", "videos", "hashtags"]).default("all"),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).optional(),
});

/** Extract hashtags from a caption: #tag tokens, lowercased, deduped, max 10. */
export function extractHashtags(caption: string): string[] {
  const found = caption.match(/#([\p{L}\p{N}_]+)/gu) ?? [];
  const tags = found.map((t) => t.slice(1).toLowerCase()).filter((t) => t.length >= 1 && t.length <= 40);
  return [...new Set(tags)].slice(0, 10);
}
