import { requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { deleteComment } from "@/lib/domain/videos-service";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await requireUser();
    await deleteComment(session.userId, id);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
