import { requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { approveComment } from "@/lib/domain/videos-service";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await requireUser();
    const comment = await approveComment(session.userId, id);
    return ok({ comment });
  } catch (error) {
    return handleError(error);
  }
}
