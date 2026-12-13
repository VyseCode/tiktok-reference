import { requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { listNotifications } from "@/lib/domain/discover-service";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const { notifications, unreadCount, nextCursor } = await listNotifications(session.userId, url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok({ notifications, unreadCount }, 200, { nextCursor });
  } catch (error) {
    return handleError(error);
  }
}
