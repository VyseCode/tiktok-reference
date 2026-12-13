import { getSession, requireUser } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/errors";
import { createCommentSchema } from "@/lib/domain/schemas";
import { createComment, listComments } from "@/lib/domain/videos-service";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const url = new URL(request.url);
    const session = await getSession();
    const { comments, meta } = await listComments(id, session?.userId ?? null, url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok({ comments }, 200, meta);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await requireUser();
    const body = createCommentSchema.parse(await readJson(request));
    const comment = await createComment(session.userId, id, body.body, body.parentId ?? null);
    return ok({ comment }, 201);
  } catch (error) {
    return handleError(error);
  }
}
