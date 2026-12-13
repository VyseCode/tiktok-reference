import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/tiktok_ref"),
  JWT_SECRET: z.string().min(32).default("pulse-dev-secret-change-me-32chars-minimum-1234567890"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4006),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
  }
  cached = parsed.data;
  return cached;
}

export function mongodbUri(): string {
  return getEnv().MONGODB_URI;
}

export function jwtSecret(): Uint8Array {
  return new TextEncoder().encode(getEnv().JWT_SECRET);
}
