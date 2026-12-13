import { requireUser } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/errors";
import { watchSchema } from "@/lib/domain/schemas";
import { recordWatch } from "@/lib/domain/videos-service";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const session = await requireUser();
    const body = watchSchema.parse(await readJson(request));
    const result = await recordWatch(session.userId, id, body.progressSec, body.completed);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
