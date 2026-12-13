import { badRequest } from "@/lib/errors";

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Validate + normalize a search query. Min 2 chars, max 100 (clamped). */
export function sanitizeQuery(raw: string | null | undefined): string {
  const q = (raw ?? "").trim().slice(0, 100);
  if (q.length < 2) throw badRequest("Search needs at least 2 characters.");
  return q;
}

export function searchRegex(q: string): RegExp {
  return new RegExp(escapeRegex(q), "i");
}
