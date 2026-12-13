import { getSession, requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { deleteVideo, getVideoById } from "@/lib/domain/videos-service";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await getSession();
    const video = await getVideoById(id, session?.userId ?? null);
    return ok({ video });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await requireUser();
    await deleteVideo(session.userId, id);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
