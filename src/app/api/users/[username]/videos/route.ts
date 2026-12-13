import { getSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { listUserVideos } from "@/lib/domain/videos-service";

export async function GET(request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const { username } = await ctx.params;
    const url = new URL(request.url);
    const session = await getSession();
    const { videos, meta } = await listUserVideos(username, session?.userId ?? null, url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok({ videos }, 200, meta);
  } catch (error) {
    return handleError(error);
  }
}
