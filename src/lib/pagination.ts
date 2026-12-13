import { badRequest } from "@/lib/errors";

export function clampLimit(raw: string | null | undefined, fallback = 20, max = 100): number {
  if (raw === null || raw === undefined || raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, 1), max);
}

export function clampPage(raw: string | null | undefined): number {
  if (!raw) return 1;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return 1;
  return Math.min(Math.max(n, 1), 10000);
}

export type CursorPayload = { createdAt: string; id: string };

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeCursor(raw: string | null | undefined): CursorPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as CursorPayload).createdAt === "string" &&
      typeof (parsed as CursorPayload).id === "string" &&
      /^[a-f\d]{24}$/i.test((parsed as CursorPayload).id) &&
      !Number.isNaN(Date.parse((parsed as CursorPayload).createdAt))
    ) {
      return parsed as CursorPayload;
    }
  } catch {
    /* fall through */
  }
  throw badRequest("Invalid cursor.");
}

/** Mongo filter for "older than cursor" under sort {createdAt:-1,_id:-1}. */
export function cursorFilter(cursor: CursorPayload | null): Record<string, unknown> {
  if (!cursor) return {};
  const at = new Date(cursor.createdAt);
  return {
    $or: [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: cursor.id } }],
  };
}

export function nextCursorOf<T extends { createdAt: Date | string; _id: unknown }>(items: T[], limit: number): string | null {
  if (items.length <= limit) return null;
  const last = items[limit - 1];
  const createdAt = last.createdAt instanceof Date ? last.createdAt.toISOString() : String(last.createdAt);
  return encodeCursor({ createdAt, id: String(last._id) });
}
