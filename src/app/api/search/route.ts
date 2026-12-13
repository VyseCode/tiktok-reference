import { getSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { searchQuerySchema } from "@/lib/domain/schemas";
import { searchAll } from "@/lib/domain/discover-service";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const q = searchQuerySchema.parse({
      q: url.searchParams.get("q") ?? undefined,
      type: url.searchParams.get("type") ?? "all",
    });
    const session = await getSession();
    const results = await searchAll(q.q ?? null, q.type, session?.userId ?? null);
    return ok(results);
  } catch (error) {
    return handleError(error);
  }
}
