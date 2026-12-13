import { requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { listMyCollection } from "@/lib/domain/videos-service";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const result = await listMyCollection(session.userId, "liked", url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok({ videos: result.videos }, 200, result.meta);
  } catch (error) {
    return handleError(error);
  }
}
