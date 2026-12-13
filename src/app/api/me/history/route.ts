import { requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { clearHistory, listHistory } from "@/lib/domain/videos-service";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const result = await listHistory(session.userId, url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok({ videos: result.videos }, 200, result.meta);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE() {
  try {
    const session = await requireUser();
    const result = await clearHistory(session.userId);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
