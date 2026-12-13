import { requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { toggleCommentLike } from "@/lib/domain/videos-service";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await requireUser();
    const result = await toggleCommentLike(session.userId, id);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
