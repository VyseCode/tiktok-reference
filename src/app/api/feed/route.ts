import { getSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { feedQuerySchema } from "@/lib/domain/schemas";
import { getFeed } from "@/lib/domain/videos-service";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const q = feedQuerySchema.parse({
      tab: url.searchParams.get("tab") ?? "foryou",
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    const session = await getSession();
    const { videos, meta } = await getFeed(session?.userId ?? null, q.tab, q.cursor ?? null, url.searchParams.get("limit"));
    return ok({ videos }, 200, meta);
  } catch (error) {
    return handleError(error);
  }
}
