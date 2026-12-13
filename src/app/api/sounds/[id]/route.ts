import { handleError, ok } from "@/lib/errors";
import { getSoundDetail } from "@/lib/domain/discover-service";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const detail = await getSoundDetail(id);
    return ok(detail);
  } catch (error) {
    return handleError(error);
  }
}
