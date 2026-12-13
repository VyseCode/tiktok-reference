import { requireUser } from "@/lib/auth";
import { handleError, notFound, ok } from "@/lib/errors";
import { getUserByUsername, toggleFollow } from "@/lib/domain/users-service";

export async function POST(_request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const { username } = await ctx.params;
    const session = await requireUser();
    const target = await getUserByUsername(username);
    if (!target) throw notFound("User not found.");
    const result = await toggleFollow(session.userId, String(target._id));
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
