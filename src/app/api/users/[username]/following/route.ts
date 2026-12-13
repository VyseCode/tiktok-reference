import { getSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { listFollowRelations } from "@/lib/domain/users-service";

export async function GET(request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const { username } = await ctx.params;
    const url = new URL(request.url);
    const session = await getSession();
    const { users, nextCursor } = await listFollowRelations(username, "following", session?.userId ?? null, url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok({ users }, 200, { nextCursor });
  } catch (error) {
    return handleError(error);
  }
}
